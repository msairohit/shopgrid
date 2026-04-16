import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { navigateToProduct } from '@/utils/navigation';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '@/store/authStore';
import { useCartStore, CartItem } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';

export default function CartScreen() {
    const router = useRouter();
    const { user } = useAuthStore();
    const { items, total, totalSavings, loading, fetchCart, updateQty, removeItem, clearCart } = useCartStore();
    const { toggleWishlist, isInWishlist } = useWishlistStore();
    const [promoCode, setPromoCode] = useState('');
    const [isApplyingPromo, setIsApplyingPromo] = useState(false);

    useEffect(() => {
        if (user?.id) {
            fetchCart(user.id);
        }
    }, [user?.id]);

    const handleUpdateQty = (item: CartItem, newQty: number) => {
        if (newQty < 1) {
            confirmRemove(item);
        } else {
            updateQty(item.product_id, newQty, item.variant, user?.id);
        }
    };

    const confirmRemove = (item: CartItem) => {
        const isAlreadyInWishlist = isInWishlist(item.product_id);

        Alert.alert(
            'Remove Item',
            'Are you sure you want to remove this item from your cart?',
            [
                { text: 'Cancel', style: 'cancel' },
                { 
                    text: 'Remove', 
                    style: 'destructive', 
                    onPress: () => removeItem(item.product_id, item.variant, user?.id) 
                },
                !isAlreadyInWishlist ? {
                    text: 'Move to Wishlist',
                    onPress: async () => {
                        // Create a proxy product object for toggleWishlist
                        const productProxy = {
                            id: item.product_id,
                            name: item.name,
                            price: item.price,
                            images: item.image_url ? [item.image_url] : [],
                            discount_pct: item.discount_pct,
                            brand: item.brand,
                        };
                        await toggleWishlist(productProxy, user?.id);
                        await removeItem(item.product_id, item.variant, user?.id);
                    }
                } : null,
            ].filter(Boolean) as any
        );
    };

    const handleApplyPromo = () => {
        if (!promoCode.trim()) return;
        setIsApplyingPromo(true);
        // Simulate promo code validation
        setTimeout(() => {
            setIsApplyingPromo(false);
            Alert.alert('Promo Code', 'This promo code is not valid or has expired.');
        }, 1000);
    };

    const renderCartItem = ({ item }: { item: CartItem }) => {
        const hasDiscount = item.discount_pct && item.discount_pct > 0;
        const originalPrice = hasDiscount ? (item.mrp || (item.price / (1 - item.discount_pct! / 100))) : item.price;
        const itemSavings = (originalPrice - item.price) * item.quantity;

        return (
            <TouchableOpacity 
                style={styles.card} 
                activeOpacity={0.8}
                onPress={() => navigateToProduct(item.product_id, item.template_type)}
            >
                {item.image_url ? (
                    <Image source={{ uri: item.image_url }} style={styles.itemImage} />
                ) : (
                    <View style={[styles.itemImage, styles.imagePlaceholder]}>
                        <MaterialCommunityIcons name="image-off" size={24} color="#ccc" />
                    </View>
                )}
                
                <View style={styles.itemInfo}>
                    <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
                    {item.variant && (
                        <Text style={styles.itemVariant}>
                            {Object.entries(item.variant).map(([key, val]) => `${key}: ${val}`).join(', ')}
                        </Text>
                    )}
                    
                    <View style={styles.priceRow}>
                        <Text style={styles.itemPrice}>₹{item.price.toFixed(2)}</Text>
                        {hasDiscount && (
                            <Text style={styles.originalPrice}>₹{originalPrice.toFixed(2)}</Text>
                        )}
                    </View>
                    
                    {hasDiscount && (
                        <View style={styles.discountBadgeCart}>
                            <Text style={styles.discountTextCart}>{item.discount_pct}% OFF</Text>
                        </View>
                    )}
                </View>

                <View style={styles.rightContent}>
                    <View style={styles.qtyContainer}>
                        <TouchableOpacity 
                            onPress={(e) => {
                                e.stopPropagation();
                                handleUpdateQty(item, item.quantity - 1);
                            }}
                            style={styles.qtyBtn}
                        >
                            <Ionicons name="remove" size={18} color="#6b7280" />
                        </TouchableOpacity>
                        <Text style={styles.qtyText}>{item.quantity}</Text>
                        <TouchableOpacity 
                            onPress={(e) => {
                                e.stopPropagation();
                                handleUpdateQty(item, item.quantity + 1);
                            }}
                            style={styles.qtyBtn}
                        >
                            <Ionicons name="add" size={18} color="#6b7280" />
                        </TouchableOpacity>
                    </View>
                    
                    <TouchableOpacity 
                        onPress={(e) => {
                            e.stopPropagation();
                            confirmRemove(item);
                        }}
                        style={styles.removeBtn}
                    >
                        <Ionicons name="trash-outline" size={18} color="#ef4444" />
                    </TouchableOpacity>
                </View>
            </TouchableOpacity>
        );
    };

    const renderEmptyState = () => (
        <View style={styles.emptyContainer}>
            <View style={styles.emptyIconContainer}>
                <Ionicons name="cart-outline" size={80} color="#e5e7eb" />
                <View style={styles.emptyIconBadge}>
                    <Ionicons name="search" size={20} color="#9ca3af" />
                </View>
            </View>
            <Text style={styles.emptyTitle}>Your cart is empty</Text>
            <Text style={styles.emptySubtitle}>Looks like you haven't added anything to your cart yet.</Text>
            <TouchableOpacity 
                style={styles.shopNowBtn} 
                onPress={() => router.replace('/(customer)/home')}
            >
                <Text style={styles.shopNowText}>Start Shopping</Text>
            </TouchableOpacity>
        </View>
    );

    if (loading && items.length === 0) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#3b82f6" />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
                    <Ionicons name="chevron-back" size={24} color="#1f2937" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>My Cart</Text>
                <TouchableOpacity 
                    style={styles.clearBtn} 
                    onPress={() => {
                        Alert.alert('Clear Cart', 'Remove all items from your cart?', [
                            { text: 'Cancel' },
                            { text: 'Clear All', style: 'destructive', onPress: () => clearCart(user?.id) }
                        ]);
                    }}
                    disabled={items.length === 0}
                >
                    <Text style={[styles.clearBtnText, items.length === 0 && { color: '#d1d5db' }]}>Clear</Text>
                </TouchableOpacity>
            </View>

            {items.length > 0 ? (
                <>
                    <FlatList
                        data={items}
                        renderItem={renderCartItem}
                        keyExtractor={(item) => item.id || item.product_id}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                    />

                    {/* Footer / Summary */}
                    <View style={styles.footer}>
                        {/* Promo Code */}
                        <View style={styles.promoSection}>
                            <View style={styles.promoInputContainer}>
                                <Ionicons name="pricetag-outline" size={18} color="#9ca3af" style={{ marginLeft: 12 }} />
                                <TextInput
                                    style={styles.promoInput}
                                    placeholder="Promo Code"
                                    value={promoCode}
                                    onChangeText={setPromoCode}
                                    autoCapitalize="characters"
                                />
                                <TouchableOpacity 
                                    style={styles.applyBtn} 
                                    onPress={handleApplyPromo}
                                    disabled={isApplyingPromo || !promoCode.trim()}
                                >
                                    {isApplyingPromo ? (
                                        <ActivityIndicator size="small" color="#3b82f6" />
                                    ) : (
                                        <Text style={[styles.applyBtnText, !promoCode.trim() && { color: '#9ca3af' }]}>Apply</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>

                        {/* Price Breakdown */}
                        <View style={styles.summaryContainer}>
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Subtotal</Text>
                                <Text style={styles.summaryValue}>₹{(total + totalSavings).toFixed(2)}</Text>
                            </View>
                            {totalSavings > 0 && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.summaryLabel}>Total Discount</Text>
                                    <Text style={[styles.summaryValue, { color: '#059669' }]}>-₹{totalSavings.toFixed(2)}</Text>
                                </View>
                            )}
                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Delivery</Text>
                                <Text style={styles.summaryValueFree}>FREE</Text>
                            </View>
                            <View style={[styles.summaryRow, { marginTop: 12, borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 12 }]}>
                                <Text style={styles.totalLabel}>Total Amount</Text>
                                <Text style={styles.totalValue}>₹{total.toFixed(2)}</Text>
                            </View>
                        </View>

                        <TouchableOpacity 
                            style={styles.checkoutBtn}
                            onPress={() => router.push('/(customer)/checkout')}
                        >
                            <Text style={styles.checkoutBtnText}>Proceed to Checkout</Text>
                            <Ionicons name="arrow-forward" size={20} color="#fff" />
                        </TouchableOpacity>
                    </View>
                </>
            ) : (
                renderEmptyState()
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fafafa',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    header: {
        height: 60,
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
    clearBtn: {
        height: 40,
        justifyContent: 'center',
    },
    clearBtnText: {
        color: '#ef4444',
        fontSize: 14,
        fontWeight: '600',
    },
    listContent: {
        padding: 16,
        paddingBottom: 24,
    },
    card: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
        elevation: 1,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
    },
    itemImage: {
        width: 70,
        height: 70,
        borderRadius: 10,
        backgroundColor: '#f9fafb',
    },
    imagePlaceholder: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    itemInfo: {
        flex: 1,
        marginLeft: 12,
        justifyContent: 'center',
    },
    itemName: {
        fontSize: 15,
        fontWeight: '600',
        color: '#1f2937',
        marginBottom: 2,
    },
    itemVariant: {
        fontSize: 12,
        color: '#6b7280',
        marginBottom: 4,
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 4,
    },
    itemPrice: {
        fontSize: 16,
        fontWeight: '700',
        color: '#059669',
    },
    originalPrice: {
        fontSize: 12,
        color: '#9ca3af',
        textDecorationLine: 'line-through',
    },
    discountBadgeCart: {
        backgroundColor: '#fee2e2',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        alignSelf: 'flex-start',
        marginTop: 6,
    },
    discountTextCart: {
        color: '#ef4444',
        fontSize: 10,
        fontWeight: '700',
    },
    rightContent: {
        alignItems: 'flex-end',
        gap: 12,
    },
    qtyContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f3f4f6',
        borderRadius: 8,
        paddingHorizontal: 2,
        paddingVertical: 2,
    },
    qtyBtn: {
        width: 28,
        height: 28,
        justifyContent: 'center',
        alignItems: 'center',
    },
    qtyText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1f2937',
        minWidth: 24,
        textAlign: 'center',
    },
    removeBtn: {
        padding: 8,
    },
    footer: {
        backgroundColor: '#fff',
        padding: 20,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        elevation: 10,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: -5 },
    },
    promoSection: {
        marginBottom: 16,
    },
    promoInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f9fafb',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#f3f4f6',
    },
    promoInput: {
        flex: 1,
        paddingVertical: 12,
        paddingHorizontal: 12,
        fontSize: 14,
        color: '#1f2937',
        fontWeight: '600',
    },
    applyBtn: {
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    applyBtnText: {
        color: '#3b82f6',
        fontWeight: '700',
        fontSize: 14,
    },
    summaryContainer: {
        marginBottom: 20,
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    summaryLabel: {
        fontSize: 14,
        color: '#6b7280',
    },
    summaryValue: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1f2937',
    },
    summaryValueFree: {
        fontSize: 14,
        fontWeight: '700',
        color: '#059669',
    },
    totalLabel: {
        fontSize: 18,
        fontWeight: '800',
        color: '#111827',
    },
    totalValue: {
        fontSize: 22,
        fontWeight: '900',
        color: '#111827',
    },
    checkoutBtn: {
        backgroundColor: '#3b82f6',
        borderRadius: 12,
        height: 56,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    checkoutBtnText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '700',
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 40,
    },
    emptyIconContainer: {
        position: 'relative',
        marginBottom: 24,
    },
    emptyIconBadge: {
        position: 'absolute',
        bottom: 0,
        right: -4,
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 4,
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 2,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: '#1f2937',
        marginBottom: 8,
    },
    emptySubtitle: {
        fontSize: 15,
        color: '#6b7280',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 32,
    },
    shopNowBtn: {
        backgroundColor: '#3b82f6',
        paddingHorizontal: 32,
        paddingVertical: 14,
        borderRadius: 12,
    },
    shopNowText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '700',
    },
});

