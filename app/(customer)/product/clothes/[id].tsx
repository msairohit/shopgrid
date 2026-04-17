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
    ScrollView,
    Share,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    Alert,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, { 
    FadeInDown, 
    useSharedValue, 
    useAnimatedScrollHandler,
    useAnimatedStyle,
    interpolate,
    Extrapolate
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');
const IMAGE_HEIGHT = width * 1.1;

export default function ClothesDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { fetchProductById, products, loading: storeLoading } = useProductStore();
    const { items, addItem, updateQty, removeItem } = useCartStore();
    const { toggleWishlist, isInWishlist } = useWishlistStore();

    const isWishlisted = isInWishlist(id as string);

    const [product, setProduct] = useState<any>(() => products.find(p => p.id === id));
    const [localLoading, setLocalLoading] = useState(true);
    const [quantity, setQuantity] = useState(1);
    const [activeImageIndex, setActiveImageIndex] = useState(0);
    const [selectedSize, setSelectedSize] = useState<string | null>(null);
    const [selectedColor, setSelectedColor] = useState<string | null>(null);

    const scrollX = useSharedValue(0);

    const onScroll = useAnimatedScrollHandler({
        onScroll: (event) => {
            scrollX.value = event.contentOffset.x;
        },
    });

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
        setLocalLoading(true);
        const data = await fetchProductById(id as string);
        if (data) {
            setProduct(data);
        }
        setLocalLoading(false);
    };

    const { user } = useAuthStore();

    const handleAddToCart = () => {
        if (!product) return;

        if (!selectedSize || !selectedColor) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            Alert.alert('Selection Required', 'Please select a size and color before adding to cart.');
            return;
        }
        
        const variantStock = parseInt(product.details?.stock_matrix?.[selectedSize]?.[selectedColor] || '0');
        if (variantStock <= 0) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            Alert.alert('Out of Stock', 'The selected size and color combination is currently unavailable.');
            return;
        }
        
        const variant = { size: selectedSize, color: selectedColor };
        
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            const newQty = quantity + 1;
            setQuantity(newQty);
            if (isInCart) {
                updateQty(product.id, newQty, null, user?.id);
            }
        }
    };

    const decrementQty = () => {
        if (quantity > 1) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            const newQty = quantity - 1;
            setQuantity(newQty);
            if (isInCart) {
                updateQty(product.id, newQty, null, user?.id);
            }
        } else if (isInCart) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            Alert.alert('Remove Item', 'Remove this item from your cart?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => removeItem(product.id, null, user?.id) }
            ]);
        }
    };

    // Show loader only if we have NO product data at all and are loading
    if (localLoading && !product) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#3b82f6" />
                <Text style={{ marginTop: 12, color: '#64748b' }}>Loading lifestyle collection...</Text>
            </View>
        );
    }

    // Only show "Not found" IF we are not loading AND have no product
    if (!product && !localLoading) {
        return (
            <View style={styles.centerContainer}>
                <MaterialCommunityIcons name="tshirt-crew-outline" size={64} color="#64748b" />
                <Text style={{ fontSize: 18, fontWeight: '700', marginTop: 16 }}>Product Not Found</Text>
                <Text style={{ color: '#64748b', marginTop: 8, textAlign: 'center', paddingHorizontal: 40 }}>
                    We couldn't find the product you're looking for. It might be out of season or removed.
                </Text>
                <TouchableOpacity 
                    style={{ backgroundColor: '#0f172a', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 24 }}
                    onPress={() => router.back()}
                >
                    <Text style={{ color: '#fff', fontWeight: '800' }}>Go Back</Text>
                </TouchableOpacity>
            </View>
        );
    }

    // Safety check - if product is still null here for some reason, show loader
    if (!product) return <View style={styles.centerContainer}><ActivityIndicator color="#3b82f6" /></View>;

    const handleShare = async () => {
        if (!product) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        try {
            await Share.share({
                message: `Check out this product on ShopGrid: ${product.name} at ₹${product.price.toLocaleString()}`,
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
                <View style={styles.imageWrapper}>
                    {product.images && product.images.length > 0 ? (
                        <Animated.ScrollView 
                            horizontal 
                            pagingEnabled 
                            showsHorizontalScrollIndicator={false}
                            onScroll={onScroll}
                            scrollEventThrottle={16}
                            onMomentumScrollEnd={(e) => {
                                setActiveImageIndex(Math.round(e.nativeEvent.contentOffset.x / width));
                            }}
                        >
                            {product.images.map((img: string, idx: number) => (
                                <Image 
                                    key={idx} 
                                    source={{ uri: img }} 
                                    style={styles.mainImage} 
                                    contentFit="cover"
                                    transition={300}
                                />
                            ))}
                        </Animated.ScrollView>
                    ) : (
                        <View style={styles.imagePlaceholder}>
                            <MaterialCommunityIcons name="image-off" size={64} color="#d1d5db" />
                        </View>
                    )}
                    
                    <TouchableOpacity 
                        style={styles.imageWishlistBtn} 
                        onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                            toggleWishlist(product, user?.id);
                        }}
                        activeOpacity={0.8}
                    >
                        <Ionicons 
                            name={isWishlisted ? "heart" : "heart-outline"} 
                            size={26} 
                            color={isWishlisted ? "#ef4444" : "#1f2937"} 
                        />
                    </TouchableOpacity>

                    {product.images && product.images.length > 1 && (
                        <View style={styles.pagination}>
                            {product.images.map((_: any, index: number) => (
                                <PaginationDot 
                                    key={index} 
                                    index={index} 
                                    scrollX={scrollX} 
                                />
                            ))}
                        </View>
                    )}

                    {discountPct > 0 && (
                        <View style={styles.floatingDiscountBadge}>
                            <Text style={styles.discountText}>{discountPct}% OFF</Text>
                        </View>
                    )}
                </View>

                <Animated.View entering={FadeInDown.delay(200).duration(600)} style={styles.contentCard}>
                    <View style={styles.basicInfoSection}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.brandName}>{product.brand || 'ShopGrid Collection'}</Text>
                            <Text style={styles.productTitle}>{product.name}</Text>
                        </View>
                        <View style={[
                            styles.stockBadge, 
                            !inStock ? styles.badgeOos : (isLowStock ? styles.badgeLow : styles.badgeIn)
                        ]}>
                            <Text style={[
                                styles.badgeText, 
                                !inStock ? styles.textOos : (isLowStock ? styles.textLow : styles.textIn)
                            ]}>
                                {inStock ? (isLowStock ? 'LOW STOCK' : 'IN STOCK') : 'SOLD OUT'}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.priceContainer}>
                        <View style={styles.pricePrimaryRow}>
                            <Text style={styles.priceLabel}>Price:</Text>
                            <Text style={styles.mainPrice}>₹{product.price.toLocaleString()}</Text>
                            {originalPrice && (
                                <Text style={styles.originalPrice}>₹{Math.round(originalPrice).toLocaleString()}</Text>
                            )}
                        </View>
                        {originalPrice && (
                            <View style={styles.savingsBanner}>
                                <MaterialCommunityIcons name="tag-outline" size={14} color="#16a34a" />
                                <Text style={styles.savingsText}>You save ₹{(originalPrice - product.price).toLocaleString()} ({discountPct}%)</Text>
                            </View>
                        )}
                    </View>

                    <View style={styles.divider} />

                    {/* Size Selection */}
                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionTitle}>Selected Size</Text>
                        <TouchableOpacity onPress={() => Alert.alert('Size Guide', 'Size guide placeholder')}>
                            <Text style={styles.sizeGuideLink}>Size Guide</Text>
                        </TouchableOpacity>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.choiceList}>
                        {(product.details?.sizes || []).map((size: string) => {
                            const isAvailable = selectedColor 
                                    ? parseInt(product.details?.stock_matrix?.[size]?.[selectedColor] || '0') > 0
                                    : Object.values(product.details?.stock_matrix?.[size] || {}).some(v => parseInt(v as string) > 0);
                            
                            return (
                                <TouchableOpacity 
                                    key={size} 
                                    style={[
                                        styles.choiceChip, 
                                        selectedSize === size && styles.choiceChipActive,
                                        !isAvailable && styles.choiceChipDimmed
                                    ]}
                                    onPress={() => {
                                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                        setSelectedSize(size);
                                    }}
                                >
                                    <Text style={[
                                        styles.choiceText, 
                                        selectedSize === size && styles.choiceTextActive,
                                        !isAvailable && styles.choiceTextDimmed
                                    ]}>{size}</Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    {/* Color Selection */}
                    <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Select Color</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.choiceList}>
                        {(product.details?.colors || []).map((colorStr: string) => {
                            const [name, hex] = colorStr.includes('|') ? colorStr.split('|') : [colorStr, '#CCCCCC'];
                            const isAvailable = selectedSize
                                ? parseInt(product.details?.stock_matrix?.[selectedSize]?.[name] || '0') > 0
                                : Object.values(product.details?.stock_matrix || {}).some(row => parseInt((row as any)[name] || '0') > 0);

                            return (
                                <TouchableOpacity 
                                    key={name} 
                                    style={[
                                        styles.choiceChip, 
                                        selectedColor === name && styles.choiceChipActive,
                                        !isAvailable && styles.choiceChipDimmed
                                    ]}
                                    onPress={() => {
                                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                        setSelectedColor(name);
                                    }}
                                >
                                    <View style={[styles.colorDot, { backgroundColor: hex }]} />
                                    <Text style={[
                                        styles.choiceText, 
                                        selectedColor === name && styles.choiceTextActive,
                                        !isAvailable && styles.choiceTextDimmed
                                    ]}>{name}</Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    <Animated.View entering={FadeInDown.delay(400)}>
                        <View style={styles.divider} />
                        
                        <Text style={styles.sectionTitle}>Why you'll love it</Text>
                        <View style={styles.bentoGrid}>
                            <View style={[styles.bentoItem, { backgroundColor: '#f0f9ff' }]}>
                                <MaterialCommunityIcons name="feather" size={24} color="#0284c7" />
                                <Text style={styles.bentoTitle}>Premium Fabric</Text>
                                <Text style={styles.bentoDesc}>{product.details?.fabric || 'High quality material'}</Text>
                            </View>
                            <View style={[styles.bentoItem, { backgroundColor: '#fdf2f8' }]}>
                                <MaterialCommunityIcons name="check-decagram-outline" size={24} color="#be185d" />
                                <Text style={styles.bentoTitle}>Superior Fit</Text>
                                <Text style={styles.bentoDesc}>Tailored for comfort & style</Text>
                            </View>
                        </View>

                        <View style={styles.specSection}>
                            <Text style={styles.sectionTitle}>Product Details</Text>
                            <View style={styles.detailsTable}>
                                <DetailRow label="Fabric" value={product.details?.fabric} />
                                <DetailRow label="Length" value="Regular" />
                                <DetailRow label="Occasion" value="Lifestyle / Streetwear" />
                                <DetailRow label="Care" value={product.details?.care_instructions || 'Gentle wash'} />
                                <DetailRow label="Country of Origin" value={product.details?.country_of_origin || 'India'} />
                            </View>
                        </View>

                        <View style={styles.offerCard}>
                            <Ionicons name="sparkles" size={20} color="#fbbf24" />
                            <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={styles.offerTitle}>Limited Time Offer</Text>
                                <Text style={styles.offerDesc}>Get an extra 5% off on orders above ₹2000</Text>
                            </View>
                        </View>
                    </Animated.View>
                </Animated.View>
            </ScrollView>

            <View style={styles.bottomNav}>
                <View style={styles.qtyBox}>
                    <TouchableOpacity style={styles.qtyControl} onPress={decrementQty}>
                        <Feather name="minus" size={18} color="#475569" />
                    </TouchableOpacity>
                    <Text style={styles.qtyVal}>{quantity}</Text>
                    <TouchableOpacity style={styles.qtyControl} onPress={incrementQty}>
                        <Feather name="plus" size={18} color="#475569" />
                    </TouchableOpacity>
                </View>
                <TouchableOpacity 
                    style={[styles.buyBtn, !inStock && styles.btnDisabled, isInCart && styles.btnSecondary]} 
                    onPress={isInCart ? () => router.push('/(customer)/cart') : handleAddToCart}
                    disabled={!inStock}
                >
                    <Ionicons name={isInCart ? "bag-check" : "bag-add"} size={20} color="#ffffff" />
                    <Text style={styles.buyBtnText}>{isInCart ? "View in Cart" : "Add to Cart"}</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

function PaginationDot({ index, scrollX }: { index: number; scrollX: Animated.SharedValue<number> }) {
    const dotStyle = useAnimatedStyle(() => {
        const dotWidth = interpolate(
            scrollX.value,
            [(index - 1) * width, index * width, (index + 1) * width],
            [8, 20, 8],
            Extrapolate.CLAMP
        );
        const opacity = interpolate(
            scrollX.value,
            [(index - 1) * width, index * width, (index + 1) * width],
            [0.4, 1, 0.4],
            Extrapolate.CLAMP
        );
        return { width: dotWidth, opacity };
    });

    return <Animated.View style={[styles.dot, dotStyle]} />;
}

function DetailRow({ label, value }: { label: string; value: any }) {
    if (!value) return null;
    return (
        <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{label}</Text>
            <Text style={styles.detailValue}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#ffffff' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
    },
    backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f8fafc', justifyContent: 'center', alignItems: 'center' },
    headerTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#0f172a', marginHorizontal: 12, textAlign: 'center' },
    headerActions: { flexDirection: 'row', alignItems: 'center' },
    actionButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f8fafc', justifyContent: 'center', alignItems: 'center' },
    scrollContent: { paddingBottom: 110 },
    imageWrapper: { width: width, height: IMAGE_HEIGHT, backgroundColor: '#f1f5f9', position: 'relative' },
    mainImage: { width: width, height: IMAGE_HEIGHT },
    imagePlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    imageWishlistBtn: {
        position: 'absolute', top: 16, right: 16, backgroundColor: '#ffffff', width: 48, height: 48,
        borderRadius: 24, justifyContent: 'center', alignItems: 'center', 
        shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 4,
    },
    pagination: {
        position: 'absolute', bottom: 20, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6,
    },
    dot: { height: 8, borderRadius: 4, backgroundColor: '#ffffff' },
    floatingDiscountBadge: {
        position: 'absolute', top: 16, left: 16, backgroundColor: '#ef4444', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
    },
    discountText: { color: '#ffffff', fontSize: 12, fontWeight: '800' },
    contentCard: { 
        backgroundColor: '#ffffff', borderTopLeftRadius: 32, borderTopRightRadius: 32, 
        marginTop: -32, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: -10 }, 
        shadowOpacity: 0.05, shadowRadius: 20, elevation: 10 
    },
    basicInfoSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    brandName: { fontSize: 13, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
    productTitle: { fontSize: 24, fontWeight: '900', color: '#0f172a' },
    stockBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
    badgeIn: { backgroundColor: '#f0fdf4' },
    badgeLow: { backgroundColor: '#fffbeb' },
    badgeOos: { backgroundColor: '#fef2f2' },
    badgeText: { fontSize: 10, fontWeight: '900' },
    textIn: { color: '#16a34a' },
    textLow: { color: '#d97706' },
    textOos: { color: '#ef4444' },
    priceContainer: { marginTop: 16 },
    pricePrimaryRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    priceLabel: { fontSize: 16, fontWeight: '600', color: '#64748b' },
    mainPrice: { fontSize: 32, fontWeight: '900', color: '#0f172a' },
    originalPrice: { fontSize: 20, color: '#94a3b8', textDecorationLine: 'line-through', fontWeight: '500' },
    savingsBanner: { 
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#f0fdf4', 
        paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, marginTop: 10, alignSelf: 'flex-start' 
    },
    savingsText: { color: '#16a34a', fontSize: 13, fontWeight: '700', marginLeft: 6 },
    divider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 24 },
    sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    sectionTitle: { fontSize: 18, fontWeight: '900', color: '#0f172a' },
    sizeGuideLink: { fontSize: 14, color: '#3b82f6', fontWeight: '800' },
    choiceList: { flexDirection: 'row' },
    choiceChip: { 
        flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, 
        borderRadius: 14, borderColor: '#e2e8f0', borderWidth: 1.5, marginRight: 12, backgroundColor: '#fff' 
    },
    choiceChipActive: { borderColor: '#3b82f6', backgroundColor: '#eff6ff' },
    choiceChipDimmed: { opacity: 0.3 },
    choiceText: { fontSize: 15, fontWeight: '800', color: '#475569' },
    choiceTextActive: { color: '#1d4ed8' },
    choiceTextDimmed: { textDecorationLine: 'line-through' },
    colorDot: { width: 14, height: 14, borderRadius: 7, marginRight: 8, borderWidth: 1, borderColor: '#00000010' },
    bentoGrid: { flexDirection: 'row', gap: 12, marginTop: 16 },
    bentoItem: { flex: 1, padding: 16, borderRadius: 20, gap: 8 },
    bentoTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
    bentoDesc: { fontSize: 12, color: '#64748b', fontWeight: '600' },
    specSection: { marginTop: 32 },
    detailsTable: { backgroundColor: '#f8fafc', borderRadius: 20, padding: 16, marginTop: 12 },
    detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
    detailLabel: { fontSize: 14, color: '#64748b', fontWeight: '600' },
    detailValue: { fontSize: 14, color: '#0f172a', fontWeight: '800' },
    offerCard: { 
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#fffbeb', 
        padding: 16, borderRadius: 20, marginTop: 32, borderWidth: 1, borderColor: '#fef3c7' 
    },
    offerTitle: { fontSize: 15, fontWeight: '800', color: '#92400e' },
    offerDesc: { fontSize: 13, color: '#d97706', fontWeight: '600', marginTop: 2 },
    bottomNav: {
        position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#ffffff', 
        paddingHorizontal: 20, paddingVertical: 20, paddingBottom: 36,
        flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderTopColor: '#f1f5f9',
    },
    qtyBox: { 
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f5f9', 
        borderRadius: 16, padding: 6, height: 56 
    },
    qtyControl: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, backgroundColor: '#fff' },
    qtyVal: { fontSize: 18, fontWeight: '900', color: '#0f172a', marginHorizontal: 16 },
    buyBtn: { 
        flex: 1, height: 56, backgroundColor: '#0f172a', borderRadius: 16, 
        flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 
    },
    btnDisabled: { backgroundColor: '#cbd5e1' },
    btnSecondary: { backgroundColor: '#3b82f6' },
    buyBtnText: { color: '#ffffff', fontSize: 16, fontWeight: '900' },
});
