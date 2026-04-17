import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { Product } from '@/store/productStore';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
    Dimensions,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown } from 'react-native-reanimated';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2; // Increased padding between columns

interface ProductCardProps {
    product: Product;
    onPress?: () => void;
    onAddToCart?: () => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
    product,
    onPress,
    onAddToCart,
}) => {
    const { user } = useAuthStore();
    const { items, updateQty, removeItem } = useCartStore();
    const { toggleWishlist, isInWishlist } = useWishlistStore();

    const isWishlisted = isInWishlist(product.id);
    const cartItem = items.find(item => item.product_id === product.id);
    const quantityInCart = cartItem?.quantity || 0;
    const discountPct = product.discount_pct || 0;
    const inStock = product.stock > 0;

    const handleIncrement = (e: any) => {
        e.stopPropagation();
        if (quantityInCart < product.stock) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            updateQty(product.id, quantityInCart + 1, null, user?.id);
        }
    };

    const handleDecrement = (e: any) => {
        e.stopPropagation();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (quantityInCart > 1) {
            updateQty(product.id, quantityInCart - 1, null, user?.id);
        } else {
            removeItem(product.id, null, user?.id);
        }
    };

    const handleToggleWishlist = (e: any) => {
        e.stopPropagation();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        toggleWishlist(product, user?.id);
    };

    const handleAddToCart = (e: any) => {
        e.stopPropagation();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onAddToCart?.();
    };

    return (
        <Animated.View entering={FadeInDown.duration(600)} style={styles.cardContainer}>
            <TouchableOpacity 
                style={styles.card} 
                onPress={onPress} 
                activeOpacity={0.8}
            >
                {/* Image & Wishlist/Badges */}
                <View style={styles.imageWrapper}>
                    {product.images?.[0] ? (
                        <Image
                            source={{ uri: product.images[0] }}
                            style={styles.image}
                            contentFit="cover"
                            transition={300}
                        />
                    ) : (
                        <View style={styles.imagePlaceholder}>
                            <Ionicons name="image-outline" size={40} color="#e2e8f0" />
                        </View>
                    )}

                    <TouchableOpacity 
                        style={[styles.floatingWishlist, isWishlisted && styles.wishlistActive]} 
                        onPress={handleToggleWishlist}
                    >
                        <Ionicons 
                            name={isWishlisted ? "heart" : "heart-outline"} 
                            size={18} 
                            color={isWishlisted ? "#ffffff" : "#64748b"} 
                        />
                    </TouchableOpacity>

                    {discountPct > 0 && (
                        <View style={styles.tagDiscount}>
                            <Text style={styles.tagText}>-{discountPct}%</Text>
                        </View>
                    )}

                    {!inStock && (
                        <View style={styles.outOfStockMask}>
                            <Text style={styles.oosText}>Sold Out</Text>
                        </View>
                    )}
                </View>

                {/* Product Info */}
                <View style={styles.details}>
                    <Text style={styles.categoryName} numberOfLines={1}>
                        {product.category || 'Lifestyle'}
                    </Text>
                    <Text style={styles.title} numberOfLines={1}>
                        {product.name}
                    </Text>

                    <View style={styles.pricingRow}>
                        <Text style={styles.price}>₹{product.price.toLocaleString()}</Text>
                        {discountPct > 0 && (
                            <Text style={styles.oldPrice}>
                                ₹{Math.round(product.mrp || (product.price / (1 - discountPct / 100))).toLocaleString()}
                            </Text>
                        )}
                    </View>

                    {/* Footer Actions */}
                    <View style={styles.cardFooter}>
                        {quantityInCart > 0 ? (
                            <View style={styles.qtyStepper}>
                                <TouchableOpacity style={styles.qtyBtn} onPress={handleDecrement}>
                                    <Ionicons name="remove" size={16} color="#3b82f6" />
                                </TouchableOpacity>
                                <Text style={styles.qtyLabel}>{quantityInCart}</Text>
                                <TouchableOpacity style={styles.qtyBtn} onPress={handleIncrement}>
                                    <Ionicons name="add" size={16} color="#3b82f6" />
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <TouchableOpacity
                                style={[styles.buyNowBtn, !inStock && styles.btnDisabled]}
                                onPress={handleAddToCart}
                                disabled={!inStock}
                                activeOpacity={0.7}
                            >
                                <Ionicons
                                    name="cart-outline"
                                    size={18}
                                    color={inStock ? '#ffffff' : '#94a3b8'}
                                />
                                <Text style={[styles.buyNowText, !inStock && styles.textDisabled]}>Add</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </TouchableOpacity>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    cardContainer: {
        width: CARD_WIDTH,
        marginBottom: 16,
    },
    card: {
        backgroundColor: '#ffffff',
        borderRadius: 20,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#f1f5f9',
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
    },
    imageWrapper: {
        width: '100%',
        height: CARD_WIDTH * 1.1,
        backgroundColor: '#f8fafc',
        position: 'relative',
    },
    image: {
        width: '100%',
        height: '100%',
    },
    imagePlaceholder: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    floatingWishlist: {
        position: 'absolute',
        top: 10,
        left: 10,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        width: 34,
        height: 34,
        borderRadius: 17,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
        zIndex: 10,
    },
    wishlistActive: {
        backgroundColor: '#ef4444',
    },
    tagDiscount: {
        position: 'absolute',
        top: 10,
        right: 10,
        backgroundColor: '#0f172a',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    tagText: {
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '900',
    },
    outOfStockMask: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(255, 255, 255, 0.7)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    oosText: {
        color: '#64748b',
        fontSize: 12,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    details: {
        padding: 12,
    },
    categoryName: {
        fontSize: 10,
        fontWeight: '800',
        color: '#3b82f6',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    title: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1e293b',
        marginBottom: 6,
    },
    pricingRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 6,
        marginBottom: 12,
    },
    price: {
        fontSize: 16,
        fontWeight: '900',
        color: '#0f172a',
    },
    oldPrice: {
        fontSize: 11,
        color: '#94a3b8',
        textDecorationLine: 'line-through',
        fontWeight: '600',
    },
    cardFooter: {
        marginTop: 4,
    },
    buyNowBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#0f172a',
        height: 40,
        borderRadius: 12,
        gap: 6,
    },
    btnDisabled: {
        backgroundColor: '#f1f5f9',
    },
    buyNowText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '800',
    },
    textDisabled: {
        color: '#94a3b8',
    },
    qtyStepper: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#eff6ff',
        borderRadius: 12,
        height: 40,
        paddingHorizontal: 6,
        borderWidth: 1,
        borderColor: '#dbeafe',
    },
    qtyBtn: {
        width: 32,
        height: 32,
        borderRadius: 10,
        backgroundColor: '#ffffff',
        justifyContent: 'center',
        alignItems: 'center',
    },
    qtyLabel: {
        fontSize: 14,
        fontWeight: '900',
        color: '#1e40af',
    },
});
