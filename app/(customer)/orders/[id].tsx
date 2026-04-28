import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { navigateToProduct } from '@/utils/navigation';
import React, { useEffect, useState } from 'react';
import { 
    StyleSheet, 
    Text, 
    View, 
    ScrollView, 
    ActivityIndicator, 
    TouchableOpacity,
    Image
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';

type OrderStatus = 'Placed' | 'Packed' | 'Shipped' | 'Out for Delivery' | 'Delivered' | 'Cancelled';

interface OrderItem {
    id: string;
    product_id: string;
    quantity: number;
    price_at_purchase: number;
    discount_pct: number;
    status: string;
    delivery_agent_id: string;
    delivery_agent?: {
        name: string;
        phone: string;
    };
    products: {
        name: string;
        images: string[];
        template_type: string;
        seller: {
            full_name: string;
        };
    };
}

interface Order {
    id: string;
    created_at: string;
    status: OrderStatus;
    total: number;
    subtotal: number;
    discount_amount: number;
    delivery_address: any;
    order_items: OrderItem[];
}

interface TrackingInfo {
    status: string;
    updated_at: string;
    notes?: string;
    agent?: {
        name: string;
        phone: string;
    };
}

const STEPS: OrderStatus[] = ['Placed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'];

export default function OrderTrackingScreen() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const [order, setOrder] = useState<Order | null>(null);
    const [tracking, setTracking] = useState<TrackingInfo[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchOrderDetails = async () => {
        try {
            const { data, error } = await supabase
                .from('orders')
                .select(`
                    *,
                    order_items (
                        id,
                        product_id,
                        quantity,
                        price_at_purchase,
                        discount_pct,
                        status,
                        delivery_agent_id,
                        delivery_agent:delivery_agent_id (name, phone),
                        products (
                            name, 
                            images, 
                            template_type,
                            seller:users!products_seller_id_fkey(full_name)
                        )
                    )
                `)
                .eq('id', id)
                .single();

            if (error) throw error;
            setOrder(data);

            const { data: trackingData, error: trackingError } = await supabase
                .from('delivery_tracking')
                .select(`
                    status,
                    updated_at,
                    notes,
                    agent:agent_id (name, phone)
                `)
                .eq('order_id', id)
                .order('updated_at', { ascending: false });

            if (trackingError) console.error('Tracking fetch error:', trackingError);
            setTracking(trackingData || []);

        } catch (error) {
            console.error('Error fetching order details:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchOrderDetails();

        // Realtime subscription for status updates
        const orderSub = supabase
            .channel(`order-${id}`)
            .on('postgres_changes', { 
                event: 'UPDATE', 
                schema: 'public', 
                table: 'orders',
                filter: `id=eq.${id}`
            }, (payload) => {
                setOrder(prev => prev ? { ...prev, status: payload.new.status } : null);
                // Also fetch to get latest tracking
                fetchOrderDetails();
            })
            .subscribe();

        const itemsSub = supabase
            .channel(`order-items-${id}`)
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'order_items',
                filter: `order_id=eq.${id}`
            }, () => {
                // Re-fetch everything when any item changes
                fetchOrderDetails();
            })
            .subscribe();

        return () => {
            orderSub.unsubscribe();
            itemsSub.unsubscribe();
        };
    }, [id]);

    if (loading) {
        return (
            <SafeAreaView style={styles.centered}>
                <ActivityIndicator size="large" color="#4F46E5" />
                <Text style={styles.loadingText}>Fetching order details...</Text>
            </SafeAreaView>
        );
    }

    if (!order) {
        return (
            <SafeAreaView style={styles.centered}>
                <Ionicons name="alert-circle-outline" size={64} color="#EF4444" />
                <Text style={styles.errorText}>Order not found</Text>
                <TouchableOpacity 
                    style={styles.backBtnLarge} 
                    onPress={() => router.back()}
                >
                    <Text style={styles.backBtnLargeText}>Go Back</Text>
                </TouchableOpacity>
            </SafeAreaView>
        );
    }

    const currentStepIndex = STEPS.indexOf(order.status);
    const agentInfo = tracking.find(t => t.agent)?.agent;

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Ionicons name="chevron-back" size={24} color="#111827" />
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={styles.headerTitle}>Order Tracking</Text>
                    <Text style={styles.headerSubtitle}>#{order.id.slice(0, 8).toUpperCase()}</Text>
                </View>
                <View style={styles.headerSpacer} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent}>
                {/* Status Stepper */}
                <View style={styles.section}>
                    <View style={styles.stepperContainer}>
                        {STEPS.map((step, index) => {
                            const isCompleted = index < currentStepIndex;
                            const isActive = index === currentStepIndex;
                            const isLast = index === STEPS.length - 1;

                            return (
                                <View key={step} style={styles.stepWrapper}>
                                    <View style={styles.stepIconContainer}>
                                        <View style={[
                                            styles.stepCircle,
                                            (isCompleted || isActive) && styles.activeStepCircle,
                                            isActive && styles.currentStepCircle
                                        ]}>
                                            {isCompleted ? (
                                                <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                                            ) : (
                                                <Text style={[
                                                    styles.stepNumber,
                                                    (isActive || isCompleted) && styles.activeStepNumber
                                                ]}>{index + 1}</Text>
                                            )}
                                        </View>
                                        {!isLast && (
                                            <View style={[
                                                styles.stepLine,
                                                isCompleted && styles.activeStepLine
                                            ]} />
                                        )}
                                    </View>
                                    <Text style={[
                                        styles.stepLabel,
                                        isActive && styles.activeStepLabel
                                    ]}>{step}</Text>
                                </View>
                            );
                        })}
                    </View>
                </View>

                {/* Agent Info */}
                {agentInfo && (
                    <View style={[styles.section, styles.agentCard]}>
                        <View style={styles.agentAvatar}>
                            <Ionicons name="person" size={24} color="#4F46E5" />
                        </View>
                        <View style={styles.agentInfo}>
                            <Text style={styles.agentLabel}>Delivery Partner</Text>
                            <Text style={styles.agentName}>{agentInfo.name}</Text>
                        </View>
                        <TouchableOpacity 
                            style={styles.callBtn}
                            onPress={() => {/* In a real app, use Linking.openURL(`tel:${agentInfo.phone}`) */}}
                        >
                            <Ionicons name="call" size={20} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>
                )}

                {/* Order Summary */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Order Summary</Text>
                    {order.order_items.map((item) => (
                        <View key={item.id} style={styles.itemContainer}>
                            <TouchableOpacity 
                                style={styles.orderItem}
                                onPress={() => navigateToProduct(item.product_id, item.products.template_type)}
                                activeOpacity={0.7}
                            >
                                <Image 
                                    source={{ uri: item.products.images?.[0] || 'https://via.placeholder.com/60' }} 
                                    style={styles.itemImage}
                                />
                                <View style={styles.itemDetails}>
                                    <View style={styles.itemHeader}>
                                        <Text style={styles.itemName} numberOfLines={1}>{item.products.name}</Text>
                                        <View style={[styles.itemStatusBadge, { backgroundColor: item.status === 'Delivered' ? '#D1FAE5' : '#FEF3C7' }]}>
                                            <Text style={[styles.itemStatusText, { color: item.status === 'Delivered' ? '#059669' : '#D97706' }]}>
                                                {item.status || 'Placed'}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.itemSeller}>Seller: {item.products.seller.full_name}</Text>
                                    <Text style={styles.itemQty}>Qty: {item.quantity} • ₹{(item.price_at_purchase * item.quantity).toLocaleString('en-IN')}</Text>
                                </View>
                            </TouchableOpacity>

                            {/* Item Delivery Partner info */}
                            {item.delivery_agent && (
                                <View style={styles.itemAgentInfo}>
                                    <MaterialCommunityIcons name="truck-delivery-outline" size={14} color="#4F46E5" />
                                    <Text style={styles.agentTinyText}>
                                        Delivery Partner: <Text style={{ fontWeight: '700' }}>{item.delivery_agent.name}</Text> ({item.delivery_agent.phone})
                                    </Text>
                                </View>
                            )}
                        </View>
                    ))}

                    <View style={styles.timelinesNotice}>
                        <Ionicons name="time-outline" size={14} color="#6B7280" />
                        <Text style={styles.timelinesText}>Fulfillment timelines vary with each merchant.</Text>
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.priceRow}>
                        <Text style={styles.priceLabel}>Subtotal</Text>
                        <Text style={styles.priceValue}>₹{order.subtotal?.toLocaleString('en-IN')}</Text>
                    </View>
                    {order.discount_amount > 0 && (
                        <View style={styles.priceRow}>
                            <Text style={styles.priceLabel}>Discount</Text>
                            <Text style={[styles.priceValue, styles.discountText]}>-₹{order.discount_amount?.toLocaleString('en-IN')}</Text>
                        </View>
                    )}
                    <View style={styles.priceRow}>
                        <Text style={styles.totalLabel}>Grand Total</Text>
                        <Text style={styles.totalValue}>₹{order.total.toLocaleString('en-IN')}</Text>
                    </View>
                </View>

                {/* Delivery Address */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Ionicons name="location-outline" size={20} color="#4F46E5" />
                        <Text style={styles.sectionTitleNoMargin}>Delivery Address</Text>
                    </View>
                    <View style={styles.addressCard}>
                        <Text style={styles.addressName}>{order.delivery_address?.name}</Text>
                        <Text style={styles.addressText}>
                            {order.delivery_address?.address_line1}, {order.delivery_address?.address_line2 ? `${order.delivery_address.address_line2}, ` : ''}
                            {order.delivery_address?.city}, {order.delivery_address?.state} - {order.delivery_address?.pincode}
                        </Text>
                        <Text style={styles.addressPhone}>Phone: {order.delivery_address?.phone}</Text>
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F9FAFB',
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F9FAFB',
    },
    header: {
        height: 64,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    backBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitleContainer: {
        flex: 1,
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#111827',
    },
    headerSubtitle: {
        fontSize: 12,
        color: '#6B7280',
        marginTop: 2,
    },
    headerSpacer: {
        width: 40,
    },
    scrollContent: {
        padding: 16,
    },
    section: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    stepperContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
    },
    stepWrapper: {
        alignItems: 'center',
        flex: 1,
    },
    stepIconContainer: {
        alignItems: 'center',
        width: '100%',
        height: 30,
        position: 'relative',
    },
    stepCircle: {
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: '#D1D5DB',
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 2,
    },
    activeStepCircle: {
        borderColor: '#4F46E5',
    },
    currentStepCircle: {
        backgroundColor: '#4F46E5',
        shadowColor: '#4F46E5',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 4,
    },
    stepNumber: {
        fontSize: 12,
        fontWeight: '700',
        color: '#9CA3AF',
    },
    activeStepNumber: {
        color: '#4F46E5',
    },
    stepLine: {
        position: 'absolute',
        top: 11,
        left: '50%',
        width: '100%',
        height: 2,
        backgroundColor: '#D1D5DB',
        zIndex: 1,
    },
    activeStepLine: {
        backgroundColor: '#4F46E5',
    },
    stepLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#9CA3AF',
        marginTop: 8,
    },
    activeStepLabel: {
        color: '#4F46E5',
        fontWeight: '700',
    },
    agentCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EEF2FF',
        borderColor: '#C7D2FE',
        borderWidth: 1,
    },
    agentAvatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    agentInfo: {
        flex: 1,
    },
    agentLabel: {
        fontSize: 12,
        color: '#4F46E5',
        fontWeight: '600',
        marginBottom: 2,
    },
    agentName: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
    },
    callBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#4F46E5',
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 16,
    },
    sectionTitleNoMargin: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
        marginLeft: 8,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    orderItem: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    itemImage: {
        width: 48,
        height: 48,
        borderRadius: 8,
        backgroundColor: '#F3F4F6',
        marginRight: 12,
    },
    itemDetails: {
        flex: 1,
    },
    itemName: {
        fontSize: 14,
        fontWeight: '600',
        color: '#111827',
    },
    itemQty: {
        fontSize: 12,
        color: '#6B7280',
        marginTop: 2,
    },
    itemPrice: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
    },
    divider: {
        height: 1,
        backgroundColor: '#F3F4F6',
        marginVertical: 12,
    },
    priceRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    priceLabel: {
        fontSize: 14,
        color: '#6B7280',
    },
    priceValue: {
        fontSize: 14,
        fontWeight: '600',
        color: '#111827',
    },
    discountText: {
        color: '#10B981',
    },
    totalLabel: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
    },
    totalValue: {
        fontSize: 18,
        fontWeight: '800',
        color: '#4F46E5',
    },
    addressCard: {
        paddingTop: 4,
    },
    addressName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 4,
    },
    addressText: {
        fontSize: 13,
        color: '#4B5563',
        lineHeight: 18,
        marginBottom: 4,
    },
    addressPhone: {
        fontSize: 13,
        color: '#6B7280',
    },
    loadingText: {
        fontSize: 14,
        color: '#6B7280',
        marginTop: 12,
        fontWeight: '500',
    },
    errorText: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
        marginTop: 16,
    },
    backBtnLarge: {
        marginTop: 24,
        backgroundColor: '#4F46E5',
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 12,
    },
    backBtnLargeText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    itemPriceAction: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    itemPrice: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
        marginRight: 8,
    },
    itemContainer: {
        marginBottom: 16,
    },
    itemHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 2,
    },
    itemStatusBadge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    itemStatusText: {
        fontSize: 10,
        fontWeight: '700',
    },
    itemSeller: {
        fontSize: 12,
        color: '#6B7280',
        marginBottom: 2,
    },
    itemAgentInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#F5F3FF',
        padding: 8,
        borderRadius: 8,
        marginTop: 4,
    },
    agentTinyText: {
        fontSize: 11,
        color: '#4F46E5',
    },
    timelinesNotice: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#F9FAFB',
        padding: 10,
        borderRadius: 8,
        marginTop: 8,
    },
    timelinesText: {
        fontSize: 11,
        color: '#6B7280',
        fontStyle: 'italic',
    },
});
