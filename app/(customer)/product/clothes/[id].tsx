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

export default function ClothesDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { fetchProductById, loading } = useProductStore();
    const { items, addItem, updateQty, removeItem } = useCartStore();
    const { toggleWishlist, isInWishlist } = useWishlistStore();

    const isWishlisted = isInWishlist(id as string);

    const [product, setProduct] = useState<any>(null);
    const [quantity, setQuantity] = useState(1);
    const [activeImageIndex, setActiveImageIndex] = useState(0);
    const [selectedSize, setSelectedSize] = useState<string | null>(null);
    const [selectedColor, setSelectedColor] = useState<string | null>(null);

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

        if (!selectedSize || !selectedColor) {
            Alert.alert('Selection Required', 'Please select a size and color before adding to cart.');
            return;
        }
        
        const variantStock = parseInt(product.details?.stock_matrix?.[selectedSize]?.[selectedColor] || '0');
        if (variantStock <= 0) {
            Alert.alert('Out of Stock', 'The selected size and color combination is currently unavailable.');
            return;
        }
        
        const variant = { size: selectedSize, color: selectedColor };
        
        addItem({
            id: '',
            product_id: product.id,
            name: product.name,
            price: product.price,
            quantity: quantity,
            image_url: product.images?.[0],
            variant: variant,
            discount_pct: product.discount_pct,
        }, user?.id);
        
        Alert.alert('Success', 'Item added to cart.');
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
            Alert.alert('Remove Item', 'Remove this item from your cart?', [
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
                <Text>Product not found</Text>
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
                message: `Check out this product on ShopGrid: ${product.name} at ₹${product.price.toFixed(2)}`,
                title: product.name,
            });
        } catch (error: any) {
            console.error('Error sharing product:', error.message);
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
                        <ScrollView 
                            horizontal 
                            pagingEnabled 
                            showsHorizontalScrollIndicator={false}
                            onScroll={(e) => {
                                const x = e.nativeEvent.contentOffset.x;
                                setActiveImageIndex(Math.round(x / width));
                            }}
                            scrollEventThrottle={16}
                        >
                            {product.images.map((img: string, idx: number) => (
                                <Image 
                                    key={idx} 
                                    source={{ uri: img }} 
                                    style={[styles.mainImage, { width: width }]} 
                                    resizeMode="cover"
                                />
                            ))}
                        </ScrollView>
                    ) : (
                        <View style={styles.imagePlaceholder}>
                            <MaterialCommunityIcons name="image-off" size={64} color="#d1d5db" />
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

                <View style={styles.mainInfoCard}>
                    <View style={styles.nameSection}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.productName}>{product.name}</Text>
                            {product.brand && <Text style={styles.brandSubtitle}>{product.brand}</Text>}
                        </View>
                        <View style={[
                            styles.stockStatusBadge, 
                            !inStock ? styles.oosBg : (isLowStock ? styles.lowStockBg : styles.inStockBg)
                        ]}>
                            <Text style={[
                                styles.stockStatusText, 
                                !inStock ? styles.oosText : (isLowStock ? styles.lowStockText : styles.inStockText)
                            ]}>
                                {inStock ? (isLowStock ? 'Low Stock' : 'In Stock') : 'Out of Stock'}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.pricingCard}>
                        <View style={styles.priceRowMain}>
                            <Text style={styles.currentPrice}>₹{product.price.toLocaleString()}</Text>
                            {discountPct > 0 && (
                                <View style={styles.discountBadgeTag}>
                                    <Text style={styles.discountBadgeText}>{discountPct}% OFF</Text>
                                </View>
                            )}
                        </View>
                        
                        {originalPrice && (
                            <View style={styles.mrpRow}>
                                <Text style={styles.mrpText}>MRP: <Text style={styles.strikeText}>₹{Math.round(originalPrice).toLocaleString()}</Text></Text>
                                <Text style={styles.savingsSub}>Save ₹{(originalPrice - product.price).toLocaleString()}</Text>
                            </View>
                        )}
                        <Text style={styles.taxInfo}>Price inclusive of all taxes</Text>
                    </View>

                    <View style={styles.selectionCard}>
                        <View style={styles.selectionTitleRow}>
                            <Text style={styles.selectionHeading}>Select Size</Text>
                            {selectedSize && <Text style={styles.selectionValText}>{selectedSize}</Text>}
                        </View>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectionList}>
                            {(product.details?.sizes || []).map((size: string) => {
                                const isAvailable = selectedColor 
                                    ? parseInt(product.details?.stock_matrix?.[size]?.[selectedColor] || '0') > 0
                                    : Object.values(product.details?.stock_matrix?.[size] || {}).some(v => parseInt(v as string) > 0);
                                
                                return (
                                    <TouchableOpacity 
                                        key={size} 
                                        style={[
                                            styles.selectionChip, 
                                            selectedSize === size && styles.selectionChipActive,
                                            !isAvailable && styles.selectionChipDimmed
                                        ]}
                                        onPress={() => setSelectedSize(size)}
                                    >
                                        <Text style={[
                                            styles.selectionChipLabel, 
                                            selectedSize === size && styles.selectionChipLabelActive,
                                            !isAvailable && styles.selectionLabelStrike
                                        ]}>{size}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>

                        <View style={[styles.selectionTitleRow, { marginTop: 16 }]}>
                            <Text style={styles.selectionHeading}>Select Color</Text>
                            {selectedColor && <Text style={styles.selectionValText}>{selectedColor}</Text>}
                        </View>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectionList}>
                            {(product.details?.colors || []).map((colorStr: string) => {
                                const [name, hex] = colorStr.includes('|') ? colorStr.split('|') : [colorStr, '#CCCCCC'];
                                const isAvailable = selectedSize
                                    ? parseInt(product.details?.stock_matrix?.[selectedSize]?.[name] || '0') > 0
                                    : Object.values(product.details?.stock_matrix || {}).some(row => parseInt((row as any)[name] || '0') > 0);

                                return (
                                    <TouchableOpacity 
                                        key={name} 
                                        style={[
                                            styles.selectionChip, 
                                            selectedColor === name && styles.selectionChipActive,
                                            !isAvailable && styles.selectionChipDimmed
                                        ]}
                                        onPress={() => setSelectedColor(name)}
                                    >
                                        <View style={[styles.swatch, { backgroundColor: hex }, !isAvailable && { opacity: 0.3 }]} />
                                        <Text style={[
                                            styles.selectionChipLabel, 
                                            selectedColor === name && styles.selectionChipLabelActive,
                                            !isAvailable && styles.selectionLabelStrike
                                        ]}>{name}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>

                        {selectedSize && selectedColor && (
                            <View style={[styles.variantFeedback, parseInt(product.details?.stock_matrix?.[selectedSize]?.[selectedColor] || '0') === 0 && styles.variantFeedbackOOS]}>
                                <View style={[styles.variantDot, parseInt(product.details?.stock_matrix?.[selectedSize]?.[selectedColor] || '0') === 0 && { backgroundColor: '#ef4444' }]} />
                                <Text style={[styles.variantFeedbackText, parseInt(product.details?.stock_matrix?.[selectedSize]?.[selectedColor] || '0') === 0 && { color: '#dc2626' }]}>
                                    {parseInt(product.details?.stock_matrix?.[selectedSize]?.[selectedColor] || '0') > 0 
                                        ? `Available: ${product.details.stock_matrix[selectedSize][selectedColor]} units in stock`
                                        : 'This size & color combination is currenty unavailable'}
                                </Text>
                            </View>
                        )}
                    </View>

                    <View style={styles.dividerLine} />

                    <Text style={styles.sectionHeader}>Product Specifications</Text>
                    <View style={styles.specGrid}>
                        <SpecItem label="Fabric" value={product.details?.fabric} icon="texture" />
                        <SpecItem label="Gender" value={product.details?.gender} icon="account-group-outline" />
                        <SpecItem label="Category" value={product.details?.category} icon="tshirt-crew-outline" />
                        <SpecItem label="Origin" value={product.details?.country_of_origin || 'India'} icon="earth" />
                    </View>

                    <View style={styles.dividerLine} />

                    <View style={styles.infoBlock}>
                        <Text style={styles.sectionHeader}>Description & Care</Text>
                        <Text style={styles.bodyText}>
                            {product.details?.description || 'Quality product from our premium collection.'}
                        </Text>
                        {product.details?.care_instructions && (
                            <View style={styles.instructionCard}>
                                <Feather name="info" size={16} color="#3b82f6" />
                                <Text style={styles.instructionText}>{product.details.care_instructions}</Text>
                            </View>
                        )}
                    </View>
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

function SpecItem({ label, value, icon }: { label: string; value: string; icon: string }) {
    if (!value) return null;
    return (
        <View style={styles.specBox}>
            <MaterialCommunityIcons name={icon as any} size={20} color="#64748b" />
            <Text style={styles.specLabel}>{label}</Text>
            <Text style={styles.specValue} numberOfLines={1}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#ffffff' },
    scrollContent: { paddingBottom: 120 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f3f4f6',
    },
    backButton: { padding: 4 },
    headerTitle: {
        flex: 1,
        fontSize: 16,
        fontWeight: 'bold',
        color: '#1f2937',
        marginHorizontal: 12,
        textAlign: 'center',
    },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    actionButton: { padding: 4 },
    imageContainer: {
        width: width,
        height: width,
        backgroundColor: '#f9fafb',
        position: 'relative',
    },
    mainImage: { height: '100%' },
    imageWishlistBtn: {
        position: 'absolute', top: 20, right: 20, backgroundColor: '#ffffff', width: 44, height: 44,
        borderRadius: 22, justifyContent: 'center', alignItems: 'center', elevation: 4,
    },
    imagePlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    pagination: {
        position: 'absolute', bottom: 16, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6,
    },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(0, 0, 0, 0.2)' },
    activeDot: { backgroundColor: '#3b82f6', width: 20 },
    discountBadge: {
        position: 'absolute', top: 16, left: 16, backgroundColor: '#ef4444', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6,
    },
    discountText: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },
    mainInfoCard: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, marginTop: -30, padding: 24 },
    nameSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 20 },
    productName: { fontSize: 24, fontWeight: '900', color: '#1e293b' },
    brandSubtitle: { fontSize: 16, color: '#64748b', fontWeight: '600', marginTop: 2 },
    stockStatusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
    inStockBg: { backgroundColor: '#f0fdf4' },
    oosBg: { backgroundColor: '#fef2f2' },
    lowStockBg: { backgroundColor: '#fff7ed' },
    stockStatusText: { fontSize: 12, fontWeight: '800' },
    inStockText: { color: '#16a34a' },
    oosText: { color: '#dc2626' },
    lowStockText: { color: '#ea580c' },
    pricingCard: { backgroundColor: '#f8fafc', borderRadius: 20, padding: 20, marginBottom: 24 },
    priceRowMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    currentPrice: { fontSize: 32, fontWeight: '900', color: '#1e293b' },
    discountBadgeTag: { backgroundColor: '#fbbf24', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    discountBadgeText: { fontSize: 13, fontWeight: '900', color: '#000' },
    mrpRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    mrpText: { fontSize: 14, color: '#94a3b8' },
    strikeText: { textDecorationLine: 'line-through' },
    savingsSub: { fontSize: 14, color: '#16a34a', fontWeight: '700' },
    taxInfo: { fontSize: 11, color: '#94a3b8', marginTop: 8, fontStyle: 'italic' },
    selectionCard: { marginBottom: 24 },
    selectionTitleRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
    selectionHeading: { fontSize: 16, fontWeight: '800', color: '#334155' },
    selectionValText: { fontSize: 14, color: '#3b82f6', fontWeight: '700' },
    selectionList: { flexDirection: 'row' },
    selectionChip: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, marginRight: 10,
    },
    selectionChipActive: { borderColor: '#3b82f6', backgroundColor: '#eff6ff' },
    selectionChipDimmed: { opacity: 0.4 },
    selectionChipLabel: { fontSize: 14, fontWeight: '700', color: '#475569' },
    selectionChipLabelActive: { color: '#1d4ed8' },
    selectionLabelStrike: { textDecorationLine: 'line-through' },
    swatch: { width: 14, height: 14, borderRadius: 7, marginRight: 8, borderWidth: 1, borderColor: '#00000010' },
    variantFeedback: { flexDirection: 'row', alignItems: 'center', marginTop: 16, padding: 12, backgroundColor: '#f1f5f9', borderRadius: 12 },
    variantFeedbackOOS: { backgroundColor: '#fef2f2' },
    variantDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#10b981', marginRight: 10 },
    variantFeedbackText: { fontSize: 13, fontWeight: '600', color: '#475569' },
    dividerLine: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 24 },
    sectionHeader: { fontSize: 18, fontWeight: '900', color: '#1e293b', marginBottom: 16 },
    specGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    specBox: { width: '47%', backgroundColor: '#f8fafc', borderRadius: 16, padding: 16 },
    specLabel: { fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', marginTop: 8, fontWeight: '700' },
    specValue: { fontSize: 14, color: '#334155', fontWeight: '700', marginTop: 2 },
    infoBlock: { marginBottom: 20 },
    bodyText: { fontSize: 15, color: '#64748b', lineHeight: 24 },
    instructionCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#eff6ff', padding: 14, borderRadius: 12, marginTop: 16, gap: 10 },
    instructionText: { fontSize: 13, color: '#1e40af', fontWeight: '600', flex: 1 },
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
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
});
