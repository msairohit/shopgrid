import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState, useEffect } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    KeyboardAvoidingView,
    Platform,
    Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { supabase } from '@/lib/supabase';

interface Address {
    id: string;
    name: string;
    phone: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    pincode: string;
    isDefault?: boolean;
}

export default function CheckoutScreen() {
    const router = useRouter();
    const { user, tenant } = useAuthStore();
    const { items, total, totalSavings, clearCart } = useCartStore();

    const [loading, setLoading] = useState(false);
    const [addresses, setAddresses] = useState<Address[]>([]);
    const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
    const [isAddingAddress, setIsAddingAddress] = useState(false);
    const [saveAddress, setSaveAddress] = useState(true);

    // Form state for new address
    const [newAddress, setNewAddress] = useState<Partial<Address>>({
        name: user?.full_name || '',
        phone: '',
        addressLine1: '',
        addressLine2: '',
        city: '',
        state: '',
        pincode: '',
    });

    useEffect(() => {
        // Fetch addresses from dedicated user_addresses table
        const fetchUserAddresses = async () => {
            if (!user?.id) return;
            
            try {
                const { data, error } = await supabase
                    .from('user_addresses')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('is_default', { ascending: false })
                    .order('created_at', { ascending: false });
                
                if (error) {
                    // Fallback to history extraction if table doesn't exist yet but user wants to try anyway
                    // This handles the transition period before they run the SQL
                    if (error.code === '42P01') { 
                        console.warn('user_addresses table not found. Please run the SQL script.');
                    }
                    throw error;
                }

                if (data && data.length > 0) {
                    const formattedAddresses: Address[] = data.map(item => ({
                        id: item.id,
                        name: item.name,
                        phone: item.phone,
                        addressLine1: item.address_line1,
                        addressLine2: item.address_line2,
                        city: item.city,
                        state: item.state,
                        pincode: item.pincode,
                        isDefault: item.is_default,
                    }));

                    setAddresses(formattedAddresses);
                    setSelectedAddressId(formattedAddresses[0].id);
                    setIsAddingAddress(false);
                } else {
                    setIsAddingAddress(true);
                }
            } catch (err) {
                console.error('Error fetching addresses:', err);
                setIsAddingAddress(true);
            }
        };

        fetchUserAddresses();
    }, [user?.id]);

    const handlePlaceOrder = async () => {
        if (!user?.id || !tenant?.id) {
            Alert.alert('Error', 'User or tenant information missing.');
            return;
        }

        let deliveryAddress: any = null;

        if (isAddingAddress) {
            // Validate form
            const { name, phone, addressLine1, city, state, pincode } = newAddress;
            if (!name || !phone || !addressLine1 || !city || !state || !pincode) {
                Alert.alert('Missing Info', 'Please fill in all required address fields.');
                return;
            }
            deliveryAddress = {
                name,
                phone,
                address_line1: addressLine1,
                address_line2: newAddress.addressLine2,
                city,
                state,
                pincode
            };
        } else {
            const selected = addresses.find(a => a.id === selectedAddressId);
            if (!selected) {
                Alert.alert('Error', 'Please select a delivery address.');
                return;
            }
            deliveryAddress = {
                name: selected.name,
                phone: selected.phone,
                address_line1: selected.addressLine1,
                address_line2: selected.addressLine2,
                city: selected.city,
                state: selected.state,
                pincode: selected.pincode
            };
        }

        setLoading(true);
        try {
            // 0. Save new address to user_addresses table if requested
            if (isAddingAddress && saveAddress) {
                const { error: addrError } = await supabase
                    .from('user_addresses')
                    .insert({
                        user_id: user.id,
                        name: deliveryAddress.name,
                        phone: deliveryAddress.phone,
                        address_line1: deliveryAddress.address_line1,
                        address_line2: deliveryAddress.address_line2,
                        city: deliveryAddress.city,
                        state: deliveryAddress.state,
                        pincode: deliveryAddress.pincode,
                        is_default: addresses.length === 0 // Make default if it's their first address
                    });
                
                if (addrError) {
                    console.error('Error saving address to profile:', addrError);
                    // We don't throw here as we still want to place the order even if profile save fails
                }
            }

            const totalItemDiscountAmount = items.reduce((sum, item) => sum + (item.price / (1 - (item.discount_pct || 0) / 100)) - item.price, 0);
            
            // 1. Create Order
            const { data: order, error: orderError } = await supabase
                .from('orders')
                .insert({
                    tenant_id: tenant.id,
                    customer_id: user.id,
                    status: 'Placed',
                    subtotal: total, // Net subtotal (after item discounts, before global if any)
                    discount_amount: 0, // Customer checkout currently doesn't have a global discount field, so it's 0
                    discount_pct: 0,
                    total: total,
                    order_type: 'customer',
                    delivery_address: deliveryAddress,
                })
                .select()
                .single();

            if (orderError) throw orderError;

            // 2. Create Order Items
            const orderItems = items.map(item => ({
                order_id: order.id,
                product_id: item.product_id,
                quantity: item.quantity,
                original_price: item.price / (1 - (item.discount_pct || 0) / 100),
                discount_pct: item.discount_pct || 0,
                price_at_purchase: item.price,
                variant: item.variant
            }));

            const { error: itemsError } = await supabase
                .from('order_items')
                .insert(orderItems);

            if (itemsError) throw itemsError;

            // 3. Update stocks
            for (const item of items) {
                const { error: rpcError } = await supabase.rpc('decrement_stock', {
                    p_product_id: item.product_id,
                    p_qty: item.quantity,
                });

                if (rpcError) {
                    console.warn('RPC decrement_stock failed for checkout, using fallback:', rpcError);
                    // Fallback: Manual update if RPC fails
                    try {
                        const { data: pData } = await supabase
                            .from('products')
                            .select('stock')
                            .eq('id', item.product_id)
                            .single();
                        
                        if (pData) {
                            await supabase
                                .from('products')
                                .update({ stock: Math.max(0, pData.stock - item.quantity) })
                                .eq('id', item.product_id);
                        }
                    } catch (err) {
                        console.error('Fallback stock update failed:', err);
                    }
                }
            }

            // 4. Clear Cart
            await clearCart(user.id);

            // 4. Navigate to success
            router.replace({
                pathname: '/(customer)/orders/confirmation',
                params: { orderId: order.id }
            });

        } catch (error: any) {
            console.error('Order Placement Error:', error);
            Alert.alert('Order Failed', error.message || 'An error occurred while placing your order.');
        } finally {
            setLoading(false);
        }
    };

    const renderAddressItem = ({ item }: { item: Address }) => (
        <TouchableOpacity 
            style={[
                styles.addressCard, 
                selectedAddressId === item.id && styles.selectedAddressCard
            ]}
            onPress={() => {
                setSelectedAddressId(item.id);
                setIsAddingAddress(false);
            }}
        >
            <View style={styles.addressRadio}>
                <View style={[styles.radioOuter, selectedAddressId === item.id && styles.radioOuterSelected]}>
                    {selectedAddressId === item.id && <View style={styles.radioInner} />}
                </View>
            </View>
            <View style={styles.addressInfo}>
                <Text style={styles.addressName}>{item.name}</Text>
                <Text style={styles.addressText}>{item.addressLine1}, {item.addressLine2 ? item.addressLine2 + ', ' : ''}{item.city}, {item.state} - {item.pincode}</Text>
                <Text style={styles.addressPhone}>Phone: {item.phone}</Text>
            </View>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
                    <Ionicons name="chevron-back" size={24} color="#111827" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Checkout</Text>
                <View style={{ width: 40 }} />
            </View>

            <KeyboardAvoidingView 
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1 }}
            >
                <ScrollView 
                    style={styles.content}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Delivery Address Section */}
                    <View style={styles.section}>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Delivery Address</Text>
                            {!isAddingAddress && addresses.length > 0 && (
                                <TouchableOpacity onPress={() => setIsAddingAddress(true)}>
                                    <Text style={styles.addText}>+ Add New</Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        {!isAddingAddress && addresses.length > 0 ? (
                            <FlatList
                                data={addresses}
                                renderItem={renderAddressItem}
                                keyExtractor={item => item.id}
                                scrollEnabled={false}
                            />
                        ) : (
                            <View style={styles.addressForm}>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Full Name *"
                                    value={newAddress.name}
                                    onChangeText={(text) => setNewAddress({...newAddress, name: text})}
                                />
                                <TextInput
                                    style={styles.input}
                                    placeholder="Mobile Number *"
                                    keyboardType="phone-pad"
                                    value={newAddress.phone}
                                    onChangeText={(text) => setNewAddress({...newAddress, phone: text})}
                                />
                                <TextInput
                                    style={styles.input}
                                    placeholder="Address Line 1 *"
                                    value={newAddress.addressLine1}
                                    onChangeText={(text) => setNewAddress({...newAddress, addressLine1: text})}
                                />
                                <TextInput
                                    style={styles.input}
                                    placeholder="Address Line 2 (Optional)"
                                    value={newAddress.addressLine2}
                                    onChangeText={(text) => setNewAddress({...newAddress, addressLine2: text})}
                                />
                                <View style={styles.row}>
                                    <TextInput
                                        style={[styles.input, { flex: 1, marginRight: 8 }]}
                                        placeholder="City *"
                                        value={newAddress.city}
                                        onChangeText={(text) => setNewAddress({...newAddress, city: text})}
                                    />
                                    <TextInput
                                        style={[styles.input, { flex: 1 }]}
                                        placeholder="Pincode *"
                                        keyboardType="number-pad"
                                        value={newAddress.pincode}
                                        onChangeText={(text) => setNewAddress({...newAddress, pincode: text})}
                                    />
                                </View>
                                <TextInput
                                    style={styles.input}
                                    placeholder="State *"
                                    value={newAddress.state}
                                    onChangeText={(text) => setNewAddress({...newAddress, state: text})}
                                />
                                
                                <View style={styles.saveContainer}>
                                    <Text style={styles.saveText}>Save this address for future</Text>
                                    <Switch 
                                        value={saveAddress}
                                        onValueChange={setSaveAddress}
                                        trackColor={{ false: '#d1d5db', true: '#93c5fd' }}
                                        thumbColor={saveAddress ? '#3b82f6' : '#f3f4f6'}
                                    />
                                </View>

                                {addresses.length > 0 && (
                                    <TouchableOpacity 
                                        style={styles.cancelBtn}
                                        onPress={() => {
                                            setIsAddingAddress(false);
                                            setSelectedAddressId(addresses[0].id);
                                        }}
                                    >
                                        <Text style={styles.cancelBtnText}>Cancel</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}
                    </View>

                    {/* Order Summary Section */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Order Summary</Text>
                        <View style={styles.summaryCard}>
                            {Object.entries(
                                items.reduce((acc: any, item) => {
                                    const seller = item.seller_name || 'Seller';
                                    if (!acc[seller]) acc[seller] = [];
                                    acc[seller].push(item);
                                    return acc;
                                }, {})
                            ).map(([seller, sellerItems]: [string, any], sIndex) => (
                                <View key={sIndex} style={styles.sellerGroup}>
                                    <View style={styles.sellerHeader}>
                                        <Ionicons name="storefront-outline" size={14} color="#6b7280" />
                                        <Text style={styles.sellerNameText}>{seller}</Text>
                                    </View>
                                    {sellerItems.map((item: any, iIndex: number) => (
                                        <View key={iIndex} style={styles.itemRow}>
                                            <Text style={styles.itemName} numberOfLines={1}>
                                                {item.quantity}x {item.name}
                                            </Text>
                                            <Text style={styles.itemPrice}>₹{(item.price * item.quantity).toFixed(2)}</Text>
                                        </View>
                                    ))}
                                    <View style={styles.fulfillmentNotice}>
                                        <Text style={styles.fulfillmentText}>Fulfillment by {seller}. Tracking and delivery handled independently.</Text>
                                    </View>
                                </View>
                            ))}
                            
                            <View style={styles.divider} />
                            
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Subtotal</Text>
                                <Text style={styles.summaryValue}>₹{(total + totalSavings).toFixed(2)}</Text>
                            </View>
                            {totalSavings > 0 && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.summaryLabel}>Discount</Text>
                                    <Text style={[styles.summaryValue, { color: '#059669' }]}>-₹{totalSavings.toFixed(2)}</Text>
                                </View>
                            )}
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Delivery</Text>
                                <Text style={[styles.summaryValue, { color: '#059669', fontWeight: 'bold' }]}>FREE</Text>
                            </View>
                            <View style={[styles.summaryRow, { marginTop: 8 }]}>
                                <Text style={styles.totalLabel}>Total Amount</Text>
                                <Text style={styles.totalValue}>₹{total.toFixed(2)}</Text>
                            </View>
                        </View>
                    </View>

                    {/* Payment Method Section */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Payment Method</Text>
                        <View style={styles.paymentCard}>
                            <MaterialCommunityIcons name="cash-multiple" size={24} color="#3b82f6" />
                            <View style={styles.paymentInfo}>
                                <Text style={styles.paymentTitle}>Cash on Delivery</Text>
                                <Text style={styles.paymentSub}>Pay when you receive the order</Text>
                            </View>
                            <Ionicons name="checkmark-circle" size={24} color="#3b82f6" />
                        </View>
                    </View>

                    <View style={styles.disclaimer}>
                        <Ionicons name="information-circle-outline" size={16} color="#6b7280" />
                        <Text style={styles.disclaimerText}>
                            By placing the order, you agree to ShopGrid's Terms and Conditions.
                        </Text>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>

            {/* Footer / Place Order Button */}
            <View style={styles.footer}>
                <View style={styles.footerInfo}>
                    <Text style={styles.footerTotalLabel}>Total</Text>
                    <Text style={styles.footerTotalValue}>₹{total.toFixed(2)}</Text>
                </View>
                <TouchableOpacity 
                    style={[styles.placeOrderBtn, loading && styles.disabledBtn]}
                    onPress={handlePlaceOrder}
                    disabled={loading}
                >
                    {loading ? (
                        <ActivityIndicator color="#fff" />
                    ) : (
                        <>
                            <Text style={styles.placeOrderText}>Place Order</Text>
                            <Ionicons name="arrow-forward" size={20} color="#fff" />
                        </>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f9fafb',
    },
    header: {
        height: 56,
        backgroundColor: '#fff',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#f3f4f6',
    },
    backBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
    },
    content: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40,
    },
    section: {
        marginBottom: 24,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
    },
    addText: {
        color: '#3b82f6',
        fontWeight: '600',
        fontSize: 14,
    },
    addressCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        flexDirection: 'row',
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    selectedAddressCard: {
        borderColor: '#3b82f6',
        backgroundColor: '#eff6ff',
    },
    addressRadio: {
        marginRight: 12,
        paddingTop: 2,
    },
    radioOuter: {
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 2,
        borderColor: '#d1d5db',
        justifyContent: 'center',
        alignItems: 'center',
    },
    radioOuterSelected: {
        borderColor: '#3b82f6',
    },
    radioInner: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#3b82f6',
    },
    addressInfo: {
        flex: 1,
    },
    addressName: {
        fontSize: 15,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 4,
    },
    addressText: {
        fontSize: 14,
        color: '#4b5563',
        lineHeight: 20,
        marginBottom: 4,
    },
    addressPhone: {
        fontSize: 13,
        color: '#6b7280',
    },
    addressForm: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    input: {
        backgroundColor: '#f9fafb',
        borderWidth: 1,
        borderColor: '#e5e7eb',
        borderRadius: 8,
        padding: 12,
        fontSize: 14,
        marginBottom: 12,
        color: '#111827',
    },
    row: {
        flexDirection: 'row',
    },
    saveContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 4,
        marginBottom: 16,
    },
    saveText: {
        fontSize: 14,
        color: '#4b5563',
    },
    cancelBtn: {
        paddingVertical: 12,
        alignItems: 'center',
    },
    cancelBtnText: {
        color: '#ef4444',
        fontWeight: '600',
    },
    summaryCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    itemRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    itemName: {
        flex: 1,
        fontSize: 14,
        color: '#4b5563',
        marginRight: 16,
    },
    itemPrice: {
        fontSize: 14,
        fontWeight: '600',
        color: '#111827',
    },
    sellerGroup: {
        marginBottom: 16,
        padding: 12,
        backgroundColor: '#f9fafb',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#f3f4f6',
    },
    sellerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
        paddingBottom: 4,
        borderBottomWidth: 1,
        borderBottomColor: '#e5e7eb',
    },
    sellerNameText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#6b7280',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    fulfillmentNotice: {
        marginTop: 8,
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: '#e5e7eb',
        borderStyle: 'dashed',
    },
    fulfillmentText: {
        fontSize: 10,
        color: '#9ca3af',
        fontStyle: 'italic',
    },
    divider: {
        height: 1,
        backgroundColor: '#f3f4f6',
        marginVertical: 12,
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    summaryLabel: {
        fontSize: 14,
        color: '#6b7280',
    },
    summaryValue: {
        fontSize: 14,
        color: '#111827',
    },
    totalLabel: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
    },
    totalValue: {
        fontSize: 18,
        fontWeight: '800',
        color: '#3b82f6',
    },
    paymentCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#3b82f6',
        backgroundColor: '#eff6ff',
    },
    paymentInfo: {
        flex: 1,
        marginLeft: 12,
    },
    paymentTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#111827',
    },
    paymentSub: {
        fontSize: 12,
        color: '#6b7280',
    },
    disclaimer: {
        flexDirection: 'row',
        paddingHorizontal: 8,
        gap: 8,
        alignItems: 'flex-start',
    },
    disclaimerText: {
        fontSize: 12,
        color: '#6b7280',
        flex: 1,
        lineHeight: 18,
    },
    footer: {
        backgroundColor: '#fff',
        padding: 16,
        paddingBottom: Platform.OS === 'ios' ? 32 : 16,
        flexDirection: 'row',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#f3f4f6',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
    },
    footerInfo: {
        flex: 1,
    },
    footerTotalLabel: {
        fontSize: 12,
        color: '#6b7280',
    },
    footerTotalValue: {
        fontSize: 20,
        fontWeight: '800',
        color: '#111827',
    },
    placeOrderBtn: {
        backgroundColor: '#3b82f6',
        paddingHorizontal: 24,
        paddingVertical: 14,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minWidth: 160,
        justifyContent: 'center',
    },
    disabledBtn: {
        backgroundColor: '#93c5fd',
    },
    placeOrderText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '700',
    },
});

