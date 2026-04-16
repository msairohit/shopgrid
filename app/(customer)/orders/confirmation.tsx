import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';

export default function OrderConfirmationScreen() {
    const router = useRouter();
    const { orderId } = useLocalSearchParams();
    const [order, setOrder] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchOrderDetails = async () => {
            if (!orderId) return;
            
            try {
                const { data, error } = await supabase
                    .from('orders')
                    .select(`
                        id,
                        total,
                        delivery_address,
                        status,
                        created_at,
                        order_items (
                            quantity,
                            price_at_purchase,
                            products (name)
                        )
                    `)
                    .eq('id', orderId)
                    .single();

                if (error) throw error;
                setOrder(data);
            } catch (error) {
                console.error('Error fetching order for confirmation:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchOrderDetails();
    }, [orderId]);

    if (loading) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#3b82f6" />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <ScrollView 
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* Success Animation Placeholder / Icon */}
                <View style={styles.successContainer}>
                    <View style={styles.iconCircle}>
                        <Ionicons name="checkmark" size={60} color="#fff" />
                    </View>
                    <Text style={styles.successTitle}>Order Placed!</Text>
                    <Text style={styles.successSubtitle}>
                        Your order has been successfully placed and is being processed.
                    </Text>
                    <View style={styles.orderIdBadge}>
                        <Text style={styles.orderIdLabel}>Order ID: </Text>
                        <Text style={styles.orderIdValue}>#{orderId?.slice(0, 8).toUpperCase()}</Text>
                    </View>
                </View>

                {/* Delivery Note */}
                <View style={styles.infoCard}>
                    <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="truck-delivery-outline" size={24} color="#3b82f6" />
                        <View style={styles.infoTextContainer}>
                            <Text style={styles.infoTitle}>Estimated Delivery</Text>
                            <Text style={styles.infoValue}>Usually delivered in 2-3 business days</Text>
                        </View>
                    </View>
                </View>

                {/* Order Summary */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Order Details</Text>
                    <View style={styles.detailsCard}>
                        {order?.order_items?.map((item: any, index: number) => (
                            <View key={index} style={styles.itemRow}>
                                <Text style={styles.itemText} numberOfLines={1}>
                                    {item.quantity}x {item.products?.name}
                                </Text>
                                <Text style={styles.itemPrice}>₹{(item.price_at_purchase * item.quantity).toFixed(2)}</Text>
                            </View>
                        ))}
                        <View style={styles.divider} />
                        <View style={styles.totalRow}>
                            <Text style={styles.totalLabel}>Total Paid</Text>
                            <Text style={styles.totalValue}>₹{order?.total?.toFixed(2)}</Text>
                        </View>
                    </View>
                </View>

                {/* Delivery Address */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Delivery Address</Text>
                    <View style={styles.addressCard}>
                        <Text style={styles.addressName}>{order?.delivery_address?.name}</Text>
                        <Text style={styles.addressText}>
                            {order?.delivery_address?.address_line1}, 
                            {order?.delivery_address?.address_line2 ? ' ' + order?.delivery_address?.address_line2 + ',' : ''}
                            {'\n'}{order?.delivery_address?.city}, {order?.delivery_address?.state} - {order?.delivery_address?.pincode}
                        </Text>
                        <Text style={styles.addressPhone}>Phone: {order?.delivery_address?.phone}</Text>
                    </View>
                </View>

                {/* Action Buttons */}
                <View style={styles.buttonContainer}>
                    <TouchableOpacity 
                        style={styles.primaryBtn}
                        onPress={() => router.replace(`/(customer)/orders/${orderId}`)}
                    >
                        <Text style={styles.primaryBtnText}>Track Order</Text>
                        <Ionicons name="location-outline" size={20} color="#fff" />
                    </TouchableOpacity>

                    <TouchableOpacity 
                        style={styles.secondaryBtn}
                        onPress={() => router.replace('/(customer)/home')}
                    >
                        <Text style={styles.secondaryBtnText}>Continue Shopping</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f9fafb',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scrollContent: {
        padding: 24,
        alignItems: 'center',
    },
    successContainer: {
        alignItems: 'center',
        marginBottom: 32,
        marginTop: 20,
    },
    iconCircle: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: '#059669',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
        elevation: 4,
        shadowColor: '#059669',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    successTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: '#111827',
        marginBottom: 8,
    },
    successSubtitle: {
        fontSize: 15,
        color: '#6b7280',
        textAlign: 'center',
        lineHeight: 22,
        paddingHorizontal: 20,
        marginBottom: 20,
    },
    orderIdBadge: {
        flexDirection: 'row',
        backgroundColor: '#f3f4f6',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    orderIdLabel: {
        fontSize: 14,
        color: '#6b7280',
    },
    orderIdValue: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
    },
    infoCard: {
        width: '100%',
        backgroundColor: '#eff6ff',
        borderRadius: 16,
        padding: 16,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#dbeafe',
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    infoTextContainer: {
        marginLeft: 12,
    },
    infoTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1e40af',
    },
    infoValue: {
        fontSize: 13,
        color: '#3b82f6',
        marginTop: 2,
    },
    section: {
        width: '100%',
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 12,
    },
    detailsCard: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#f3f4f6',
    },
    itemRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    itemText: {
        flex: 1,
        fontSize: 14,
        color: '#4b5563',
        marginRight: 10,
    },
    itemPrice: {
        fontSize: 14,
        fontWeight: '600',
        color: '#111827',
    },
    divider: {
        height: 1,
        backgroundColor: '#f3f4f6',
        marginVertical: 12,
    },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    totalLabel: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
    },
    totalValue: {
        fontSize: 18,
        fontWeight: '800',
        color: '#059669',
    },
    addressCard: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#f3f4f6',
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
        marginBottom: 8,
    },
    addressPhone: {
        fontSize: 13,
        color: '#6b7280',
    },
    buttonContainer: {
        width: '100%',
        gap: 12,
        marginTop: 12,
    },
    primaryBtn: {
        backgroundColor: '#3b82f6',
        width: '100%',
        borderRadius: 12,
        height: 56,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
    },
    primaryBtnText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '700',
    },
    secondaryBtn: {
        width: '100%',
        borderRadius: 12,
        height: 56,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    secondaryBtnText: {
        color: '#4b5563',
        fontSize: 16,
        fontWeight: '600',
    },
});

