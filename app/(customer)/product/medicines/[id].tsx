import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useProductStore } from '@/store/productStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    Image,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

export default function MedicineDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { fetchProductById, loading } = useProductStore();
    const { items, addItem, updateQty, removeItem } = useCartStore();
    const { toggleWishlist, isInWishlist } = useWishlistStore();

    const isWishlisted = isInWishlist(id as string);

    const [product, setProduct] = useState<any>(null);
    const [quantity, setQuantity] = useState(1);
    const [activeImageIndex, setActiveImageIndex] = useState(0);

    // Sync with cart quantity if item exists
    const cartItem = items.find(item => item.product_id === id);
    const isInCart = !!cartItem;

    useEffect(() => {
        if (isInCart && cartItem) {
            setQuantity(cartItem.quantity);
        }
    }, [isInCart]);

    useEffect(() => {
        if (id) {
            loadProduct();
        }
    }, [id]);

    const loadProduct = async () => {
        const data = await fetchProductById(id as string);
        if (data) {
            setProduct(data);
        }
    };

    const { user } = useAuthStore();

    const handleAddToCart = () => {
        if (!product) return;
        
        addItem({
            id: '', 
            product_id: product.id,
            name: product.name,
            price: product.price,
            quantity: quantity,
            image_url: product.images?.[0],
            variant: null,
            discount_pct: product.discount_pct,
        }, user?.id);
        
        Alert.alert('Success', 'Medicine added to cart.');
    };

    const incrementQty = () => {
        if (quantity < (product?.stock || 99)) {
            const newQty = quantity + 1;
            setQuantity(newQty);
            if (isInCart) {
                updateQty(product.id, newQty, null, user?.id);
            }
        }
    };

    const decrementQty = () => {
        if (quantity > 1) {
            const newQty = quantity - 1;
            setQuantity(newQty);
            if (isInCart) {
                updateQty(product.id, newQty, null, user?.id);
            }
        } else if (isInCart) {
            Alert.alert('Remove Item', 'Remove this from your cart?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => removeItem(product.id, null, user?.id) }
            ]);
        }
    };

    if (loading && !product) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#3b82f6" />
            </View>
        );
    }

    if (!product) {
        return (
            <View style={styles.centerContainer}>
                <Text>Medicine not found</Text>
                <TouchableOpacity onPress={() => router.back()}>
                    <Text style={{ color: '#3b82f6', marginTop: 10 }}>Go Back</Text>
                </TouchableOpacity>
            </View>
        );
    }

    const handleShare = async () => {
        if (!product) return;
        try {
            await Share.share({
                message: `ShopGrid Pharmacy: ${product.name} at ₹${product.price.toFixed(2)}`,
                title: product.name,
            });
        } catch (error: any) {
            console.error('Error sharing medicine:', error.message);
        }
    };

    const inStock = product.stock > 0;
    const isLowStock = inStock && product.stock <= 10;
    const discountPct = product.discount_pct || 0;
    const originalPrice = discountPct > 0 ? (product.mrp || (product.price / (1 - discountPct / 100))) : null;

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <Ionicons name="chevron-back" size={24} color="#1f2937" />
                </TouchableOpacity>
                <Text style={styles.headerTitle} numberOfLines={1}>{product.name}</Text>
                <View style={styles.headerActions}>
                    <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
                        <Ionicons name="share-outline" size={22} color="#1f2937" />
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                <View style={styles.imageContainer}>
                    {product.images && product.images.length > 0 ? (
                        <Image source={{ uri: product.images[activeImageIndex] }} style={styles.mainImage} />
                    ) : (
                        <View style={styles.imagePlaceholder}>
                            <MaterialCommunityIcons name="pill" size={64} color="#d1d5db" />
                        </View>
                    )}
                    
                    <TouchableOpacity 
                        style={styles.imageWishlistBtn} 
                        onPress={() => toggleWishlist(product, user?.id)}
                        activeOpacity={0.8}
                    >
                        <Ionicons 
                            name={isWishlisted ? "heart" : "heart-outline"} 
                            size={28} 
                            color={isWishlisted ? "#ef4444" : "#1f2937"} 
                        />
                    </TouchableOpacity>

                    {product.images && product.images.length > 1 && (
                        <View style={styles.pagination}>
                            {product.images.map((_: any, index: number) => (
                                <View 
                                    key={index} 
                                    style={[styles.dot, activeImageIndex === index && styles.activeDot]} 
                                />
                            ))}
                        </View>
                    )}

                    {discountPct > 0 && (
                        <View style={styles.discountBadge}>
                            <Text style={styles.discountText}>{discountPct}% OFF</Text>
                        </View>
                    )}
                </View>

                <View style={styles.infoSection}>
                    <View style={styles.nameRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.productName}>{product.name}</Text>
                            {product.brand && (
                                <Text style={styles.brand}>Company: {product.brand}</Text>
                            )}
                        </View>
                        <View style={[
                            styles.stockBadge, 
                            !inStock ? styles.stockBadgeOut : (isLowStock ? styles.stockBadgeLow : styles.stockBadgeIn)
                        ]}>
                            <Text style={[
                                styles.stockText, 
                                !inStock ? styles.stockTextOut : (isLowStock ? styles.stockTextLow : styles.stockTextIn)
                            ]}>
                                {!inStock ? 'Out of Stock' : (isLowStock ? `Only ${product.stock} left` : 'In Stock')}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.priceContainer}>
                        <View style={styles.priceRow}>
                            <Text style={styles.price}>₹{product.price.toFixed(2)}</Text>
                            {discountPct > 0 && (
                                <View style={styles.inlineDiscountBadge}>
                                    <Text style={styles.inlineDiscountText}>{discountPct}% OFF</Text>
                                </View>
                            )}
                        </View>
                        
                        {originalPrice && (
                            <View style={styles.savingsRow}>
                                <Text style={styles.originalPrice}>
                                    MRP: <Text style={styles.strike}>{`₹${originalPrice.toFixed(2)}`}</Text>
                                </Text>
                                <Text style={styles.savingsAmount}>
                                    (Save ₹{(originalPrice - product.price).toFixed(2)})
                                </Text>
                            </View>
                        )}
                        <Text style={styles.inclusiveText}>Inclusive of all taxes</Text>
                    </View>

                    <View style={styles.divider} />

                    <Text style={styles.sectionTitle}>Medical Information</Text>
                    <View style={styles.detailsGrid}>
                        <DetailItem label="Dosage" value={product.details?.dosage || 'N/A'} icon="pill" />
                        <DetailItem label="Pack Size" value={product.details?.pack_size || '1 Unit'} icon="package-variant" />
                        <DetailItem label="Category" value={product.details?.category || 'General Medicine'} icon="folder-outline" />
                        <DetailItem label="Rx Required" value={product.details?.prescription_required ? 'Yes' : 'No'} icon="file-document-outline" />
                    </View>

                    <View style={styles.descriptionSection}>
                        <Text style={styles.sectionTitle}>Composition & Usage</Text>
                        <Text style={styles.descriptionText}>
                            {product.details?.description || 'Consult with a healthcare professional before use.'}
                        </Text>
                    </View>

                    {product.details?.side_effects && (
                        <View style={styles.descriptionSection}>
                            <Text style={[styles.sectionTitle, { color: '#ef4444' }]}>Side Effects & Warnings</Text>
                            <Text style={styles.descriptionText}>{product.details.side_effects}</Text>
                        </View>
                    )}
                </View>
            </ScrollView>

            <View style={styles.footer}>
                <View style={styles.qtyContainer}>
                    <TouchableOpacity style={[styles.qtyBtn, !inStock && styles.qtyBtnDisabled]} onPress={decrementQty} disabled={!inStock}>
                        <Feather name="minus" size={20} color={inStock ? "#1f2937" : "#d1d5db"} />
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{quantity}</Text>
                    <TouchableOpacity style={[styles.qtyBtn, !inStock && styles.qtyBtnDisabled]} onPress={incrementQty} disabled={!inStock}>
                        <Feather name="plus" size={20} color={inStock ? "#1f2937" : "#d1d5db"} />
                    </TouchableOpacity>
                </View>
                <TouchableOpacity 
                    style={[styles.addToCartBtn, !inStock && styles.addToCartBtnDisabled, isInCart && styles.goToCartBtn]} 
                    onPress={isInCart ? () => router.push('/(customer)/cart') : handleAddToCart}
                    disabled={!inStock}
                >
                    <Ionicons name={isInCart ? "checkmark-circle" : "cart"} size={20} color="#ffffff" style={{ marginRight: 8 }} />
                    <Text style={styles.addToCartText}>{isInCart ? "Go to Cart" : "Add to Cart"}</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

function DetailItem({ label, value, icon }: { label: string; value: string; icon: string }) {
    return (
        <View style={styles.detailItem}>
            <MaterialCommunityIcons name={icon as any} size={20} color="#6b7280" />
            <View style={{ marginLeft: 8 }}>
                <Text style={styles.detailLabel}>{label}</Text>
                <Text style={styles.detailValue}>{value}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#ffffff' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
    },
    backButton: { padding: 4 },
    headerTitle: { flex: 1, fontSize: 16, fontWeight: 'bold', color: '#1f2937', marginHorizontal: 12, textAlign: 'center' },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    actionButton: { padding: 4 },
    scrollContent: { paddingBottom: 100 },
    imageContainer: { width: width, height: width, backgroundColor: '#f9fafb', position: 'relative' },
    mainImage: { width: '100%', height: '100%', resizeMode: 'cover' },
    imageWishlistBtn: {
        position: 'absolute', top: 20, right: 20, backgroundColor: '#ffffff', width: 44, height: 44,
        borderRadius: 22, justifyContent: 'center', alignItems: 'center', elevation: 4,
    },
    imagePlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    pagination: { position: 'absolute', bottom: 16, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(0, 0, 0, 0.2)' },
    activeDot: { backgroundColor: '#3b82f6', width: 20 },
    discountBadge: { position: 'absolute', top: 16, left: 16, backgroundColor: '#ef4444', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
    discountText: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },
    infoSection: { padding: 20 },
    nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    productName: { fontSize: 22, fontWeight: 'bold', color: '#1f2937', marginBottom: 4 },
    brand: { fontSize: 15, color: '#6b7280' },
    stockBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
    stockBadgeIn: { backgroundColor: '#d1fae5' },
    stockBadgeLow: { backgroundColor: '#fef3c7' },
    stockBadgeOut: { backgroundColor: '#fee2e2' },
    stockText: { fontSize: 12, fontWeight: '700' },
    stockTextIn: { color: '#059669' },
    stockTextLow: { color: '#d97706' },
    stockTextOut: { color: '#ef4444' },
    priceContainer: { backgroundColor: '#f0fdf4', padding: 16, borderRadius: 12, marginBottom: 20, marginTop: 16, borderWidth: 1, borderColor: '#d1fae5' },
    priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
    price: { fontSize: 28, fontWeight: '900', color: '#059669' },
    inlineDiscountBadge: { backgroundColor: '#ef4444', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
    inlineDiscountText: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },
    savingsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
    originalPrice: { fontSize: 14, color: '#6b7280' },
    strike: { textDecorationLine: 'line-through' },
    savingsAmount: { fontSize: 14, color: '#059669', fontWeight: '600' },
    inclusiveText: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
    divider: { height: 1, backgroundColor: '#f3f4f6', marginVertical: 20 },
    sectionTitle: { fontSize: 16, fontWeight: '700', color: '#374151', marginBottom: 16 },
    detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
    detailItem: { width: '50%', flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    detailLabel: { fontSize: 11, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.5 },
    detailValue: { fontSize: 13, fontWeight: '600', color: '#4b5563', marginTop: 1 },
    descriptionSection: { marginTop: 8 },
    descriptionText: { fontSize: 14, color: '#6b7280', lineHeight: 22 },
    footer: {
        position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#ffffff', paddingHorizontal: 20, paddingVertical: 16,
        flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingBottom: 32,
    },
    qtyContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f3f4f6', borderRadius: 8, padding: 4 },
    qtyBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center', borderRadius: 6, backgroundColor: '#ffffff' },
    qtyBtnDisabled: { backgroundColor: '#f9fafb' },
    qtyText: { fontSize: 16, fontWeight: 'bold', color: '#1f2937', marginHorizontal: 16 },
    addToCartBtn: { flex: 1, height: 48, backgroundColor: '#3b82f6', borderRadius: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
    addToCartBtnDisabled: { backgroundColor: '#d1d5db' },
    goToCartBtn: { backgroundColor: '#059669' },
    addToCartText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
});
