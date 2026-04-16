import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { Product } from '@/store/productStore';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
    Dimensions,
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 32) / 2; // 2 columns with 16px padding on each side + 8px gap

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

    // Check if item is in cart
    const cartItem = items.find(item => item.product_id === product.id);
    const quantityInCart = cartItem?.quantity || 0;

    // Calculate discount percentage if applicable
    let discountPct = 0;
    if (product.discount_pct) {
        discountPct = product.discount_pct;
    }

    const displayPrice = product.price;
    const inStock = product.stock > 0;

    const handleIncrement = () => {
        if (quantityInCart < product.stock) {
            updateQty(product.id, quantityInCart + 1, null, user?.id);
        }
    };

    const handleDecrement = () => {
        if (quantityInCart > 1) {
            updateQty(product.id, quantityInCart - 1, null, user?.id);
        } else {
            removeItem(product.id, null, user?.id);
        }
    };

    const handleToggleWishlist = (e: any) => {
        e.stopPropagation();
        toggleWishlist(product, user?.id);
    };

    return (
        <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.7}>
            {/* Image Container */}
            <View style={styles.imageContainer}>
                {product.images && product.images.length > 0 ? (
                    <Image
                        source={{ uri: product.images[0] }}
                        style={styles.image}
                        cachePolicy="memory-disk"
                    />
                ) : (
                    <View style={[styles.image, styles.imagePlaceholder]}>
                        <MaterialCommunityIcons
                            name="image-off"
                            size={40}
                            color="#cccccc"
                        />
                    </View>
                )}

                {/* Wishlist Button */}
                <TouchableOpacity 
                    style={styles.wishlistBtn} 
                    onPress={handleToggleWishlist}
                    activeOpacity={0.8}
                >
                    <Ionicons 
                        name={isWishlisted ? "heart" : "heart-outline"} 
                        size={20} 
                        color={isWishlisted ? "#ef4444" : "#6b7280"} 
                    />
                </TouchableOpacity>

                {/* Discount Badge */}
                {discountPct > 0 && (
                    <View style={styles.discountBadge}>
                        <Text style={styles.discountText}>{discountPct}% OFF</Text>
                    </View>
                )}

                {/* Stock Indicator */}
                {!inStock && (
                    <View style={styles.outOfStockOverlay}>
                        <Text style={styles.outOfStockText}>Out of Stock</Text>
                    </View>
                )}
            </View>

            {/* Product Info */}
            <View style={styles.infoContainer}>
                <Text style={styles.productName} numberOfLines={2}>
                    {product.name}
                </Text>

                <View style={styles.priceContainer}>
                    <Text style={styles.price}>₹{displayPrice.toFixed(2)}</Text>
                    {discountPct > 0 && (
                        <Text style={styles.originalPrice}>
                            ₹{(product.mrp || (displayPrice / (1 - discountPct / 100))).toFixed(2)}
                        </Text>
                    )}
                </View>

                {/* Cart Control */}
                {quantityInCart > 0 ? (
                    <View style={styles.qtyControls}>
                        <TouchableOpacity style={styles.qtyBtn} onPress={handleDecrement}>
                            <Ionicons name="remove" size={16} color="#3b82f6" />
                        </TouchableOpacity>
                        <Text style={styles.qtyText}>{quantityInCart}</Text>
                        <TouchableOpacity style={styles.qtyBtn} onPress={handleIncrement}>
                            <Ionicons name="add" size={16} color="#3b82f6" />
                        </TouchableOpacity>
                    </View>
                ) : (
                    <TouchableOpacity
                        style={[styles.addButton, !inStock && styles.addButtonDisabled]}
                        onPress={onAddToCart}
                        disabled={!inStock}
                        activeOpacity={0.7}
                    >
                        <MaterialCommunityIcons
                            name="cart-plus"
                            size={18}
                            color={inStock ? '#ffffff' : '#cccccc'}
                        />
                        <Text style={[styles.addButtonText, !inStock && styles.addButtonTextDisabled]}>
                            Add
                        </Text>
                    </TouchableOpacity>
                )}
            </View>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    card: {
        width: CARD_WIDTH,
        backgroundColor: '#ffffff',
        borderRadius: 8,
        overflow: 'hidden',
        marginBottom: 16,
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 2 },
    },
    imageContainer: {
        width: '100%',
        height: CARD_WIDTH * 1.2,
        backgroundColor: '#f5f5f5',
        position: 'relative',
        overflow: 'hidden',
    },
    image: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    imagePlaceholder: {
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#eeeeee',
    },
    wishlistBtn: {
        position: 'absolute',
        top: 8,
        left: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.9)',
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 2,
        shadowOffset: { width: 0, height: 1 },
        zIndex: 10,
    },
    discountBadge: {
        position: 'absolute',
        top: 8,
        right: 8,
        backgroundColor: '#dc2626',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 4,
    },
    discountText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: 'bold',
    },
    outOfStockOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    outOfStockText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: 'bold',
    },
    infoContainer: {
        padding: 12,
    },
    productName: {
        fontSize: 13,
        fontWeight: '600',
        color: '#1f2937',
        marginBottom: 8,
        lineHeight: 18,
    },
    priceContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
    },
    price: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#059669',
    },
    originalPrice: {
        fontSize: 11,
        color: '#9ca3af',
        marginLeft: 6,
        textDecorationLine: 'line-through',
    },
    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#3b82f6',
        paddingVertical: 8,
        borderRadius: 6,
        gap: 6,
    },
    addButtonDisabled: {
        backgroundColor: '#d1d5db',
    },
    addButtonText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '600',
    },
    addButtonTextDisabled: {
        color: '#9ca3af',
    },
    qtyControls: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#eff6ff',
        borderRadius: 6,
        paddingHorizontal: 8,
        height: 36,
        borderWidth: 1,
        borderColor: '#dbeafe',
    },
    qtyBtn: {
        width: 24,
        height: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    qtyText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1e40af',
    },
});
