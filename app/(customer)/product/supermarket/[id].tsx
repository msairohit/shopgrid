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
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';

const { width } = Dimensions.get('window');
const IMAGE_HEIGHT = width * 0.9;

export default function SupermarketDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { fetchProductById, products, loading: storeLoading } = useProductStore();
    const { items, addItem, updateQty, removeItem } = useCartStore();
    const { toggleWishlist, isInWishlist } = useWishlistStore();

    const isWishlisted = isInWishlist(id as string);

    const [product, setProduct] = useState<any>(() => products.find(p => p.id === id));
    const [localLoading, setLocalLoading] = useState(true);
    const [quantity, setQuantity] = useState(1);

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
        
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
        
        Alert.alert('Success', 'Item added to basket.');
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
            Alert.alert('Remove Item', 'Remove from basket?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => removeItem(product.id, null, user?.id) }
            ]);
        }
    };

    // Show loader only if we have NO product data at all and are loading
    if (localLoading && !product) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#10b981" />
                <Text style={{ marginTop: 12, color: '#64748b' }}>Refreshing grocery details...</Text>
            </View>
        );
    }

    // Only show "Not found" IF we are not loading AND have no product
    if (!product && !localLoading) {
        return (
            <View style={styles.centerContainer}>
                <MaterialCommunityIcons name="basket-off-outline" size={64} color="#059669" />
                <Text style={{ fontSize: 18, fontWeight: '700', marginTop: 16 }}>Product Not Found</Text>
                <Text style={{ color: '#64748b', marginTop: 8, textAlign: 'center', paddingHorizontal: 40 }}>
                    We couldn't find this item. It might be out of stock or disconnected from our system.
                </Text>
                <TouchableOpacity 
                    style={{ backgroundColor: '#10b981', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 24 }}
                    onPress={() => router.back()}
                >
                    <Text style={{ color: '#fff', fontWeight: '800' }}>Go Back</Text>
                </TouchableOpacity>
            </View>
        );
    }

    // Safety check - if product is still null here for some reason, show loader
    if (!product) return <View style={styles.centerContainer}><ActivityIndicator color="#10b981" /></View>;

    const handleShare = async () => {
        if (!product) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        try {
            await Share.share({
                message: `ShopGrid Grocery: Fresh ${product.name} at ₹${product.price.toFixed(2)}`,
                title: product.name,
            });
        } catch (error: any) {
            console.error('Error sharing product:', error.message);
        }
    };

    const inStock = product.stock > 0;
    const isLowStock = inStock && product.stock <= 5;
    const discountPct = product.discount_pct || 0;
    const originalPrice = discountPct > 0 ? (product.mrp || (product.price / (1 - discountPct / 100))) : null;

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <Ionicons name="chevron-back" size={24} color="#064e3b" />
                </TouchableOpacity>
                <Text style={styles.headerTitle} numberOfLines={1}>{product.name}</Text>
                <View style={styles.headerActions}>
                    <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
                        <Ionicons name="share-outline" size={22} color="#064e3b" />
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                <View style={styles.imageSection}>
                    {product.images && product.images.length > 0 ? (
                        <Image source={{ uri: product.images[0] }} style={styles.mainImage} contentFit="contain" transition={300} />
                    ) : (
                        <View style={styles.imagePlaceholder}>
                            <MaterialCommunityIcons name="food-apple" size={80} color="#d1fae5" />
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
                            color={isWishlisted ? "#ef4444" : "#064e3b"} 
                        />
                    </TouchableOpacity>

                    {discountPct > 0 && (
                        <View style={styles.discountBadge}>
                            <Text style={styles.discountText}>{discountPct}% OFF</Text>
                        </View>
                    )}
                </View>

                <Animated.View entering={FadeInDown.delay(200).duration(600)} style={styles.detailsCard}>
                    <View style={styles.nameSection}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.brandText}>{product.brand || 'Fresh Produce'}</Text>
                            <Text style={styles.productName}>{product.name}</Text>
                            <Text style={styles.unitText}>{product.details?.weight_volume} {product.details?.unit_type}</Text>
                        </View>
                        <View style={[
                            styles.stockLabel, 
                            !inStock ? styles.stockOos : (isLowStock ? styles.stockLow : styles.stockIn)
                        ]}>
                            <View style={[styles.stockDot, !inStock ? { backgroundColor: '#ef4444' } : (isLowStock ? { backgroundColor: '#f59e0b' } : { backgroundColor: '#10b981' })]} />
                            <Text style={[
                                styles.stockLabelText, 
                                !inStock ? styles.textRed : (isLowStock ? styles.textAmber : styles.textGreen)
                            ]}>
                                {!inStock ? 'Out of Stock' : (isLowStock ? `Only ${product.stock} left` : 'In Stock')}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.priceStrip}>
                        <View style={styles.priceRow}>
                            <Text style={styles.currentPrice}>₹{product.price.toFixed(2)}</Text>
                            {originalPrice && (
                                <Text style={styles.mrpPrice}>₹{originalPrice.toFixed(2)}</Text>
                            )}
                        </View>
                        {originalPrice && (
                            <Text style={styles.savingsTag}>Save ₹{(originalPrice - product.price).toFixed(2)}</Text>
                        )}
                    </View>

                    <View style={styles.divider} />

                    {/* Nutritional Quick View */}
                    <Text style={styles.sectionHeading}>Nutritional Quick View</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.nutriGrid}>
                        <NutriItem label="Energy" value="120 kcal" color="#fee2e2" icon="fire" />
                        <NutriItem label="Protein" value="5g" color="#dcfce7" icon="food-steak" />
                        <NutriItem label="Fat" value="2g" color="#fef9c3" icon="water-percent" />
                        <NutriItem label="Carbs" value="24g" color="#eff6ff" icon="barley" />
                    </ScrollView>

                    <View style={styles.infoBento}>
                        <View style={styles.bentoRow}>
                            <View style={[styles.bentoBox, { backgroundColor: '#f0fdf4' }]}>
                                <MaterialCommunityIcons name="shield-check-outline" size={24} color="#15803d" />
                                <Text style={styles.bentoLabel}>Quality Assured</Text>
                                <Text style={styles.bentoVal}>Strictly Graded</Text>
                            </View>
                            <View style={[styles.bentoBox, { backgroundColor: '#fffbeb' }]}>
                                <MaterialCommunityIcons name="thermometer" size={24} color="#b45309" />
                                <Text style={styles.bentoLabel}>Storage</Text>
                                <Text style={styles.bentoVal}>{product.details?.storage_temp || 'Cool & Dry'}</Text>
                            </View>
                        </View>
                        <View style={styles.bentoRow}>
                            <View style={[styles.bentoBox, { backgroundColor: '#fdf2f8' }]}>
                                <MaterialCommunityIcons name="calendar-clock" size={24} color="#be185d" />
                                <Text style={styles.bentoLabel}>Best Before</Text>
                                <Text style={styles.bentoVal}>{product.details?.expiry_date || 'Check pack'}</Text>
                            </View>
                            <View style={[styles.bentoBox, { backgroundColor: '#f5f3ff' }]}>
                                <MaterialCommunityIcons name="earth" size={24} color="#6d28d9" />
                                <Text style={styles.bentoLabel}>Origin</Text>
                                <Text style={styles.bentoVal}>{product.details?.country_of_origin || 'Local'}</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.divider} />

                    <Text style={styles.sectionHeading}>About this product</Text>
                    <Text style={styles.description}>
                        {product.details?.description || `${product.name} is selected from the finest sources to ensure you get the best quality and taste. Perfect for your daily needs.`}
                    </Text>

                    {product.details?.nutritional_info && (
                        <View style={[styles.detailSection, { marginTop: 24 }]}>
                            <TouchableOpacity style={styles.sectionToggle}>
                                <Text style={styles.sectionToggleTitle}>Detailed Nutritional Info</Text>
                                <Feather name="chevron-down" size={20} color="#6b7280" />
                            </TouchableOpacity>
                            <Text style={styles.sectionContent}>{product.details.nutritional_info}</Text>
                        </View>
                    )}

                    <View style={styles.trustBanner}>
                        <View style={styles.trustItem}>
                            <Ionicons name="refresh-circle" size={24} color="#10b981" />
                            <Text style={styles.trustText}>Easy Returns</Text>
                        </View>
                        <View style={styles.trustItem}>
                            <Ionicons name="leaf" size={24} color="#10b981" />
                            <Text style={styles.trustText}>Fresh & Direct</Text>
                        </View>
                        <View style={styles.trustItem}>
                            <Ionicons name="time" size={24} color="#10b981" />
                            <Text style={styles.trustText}>Fast Delivery</Text>
                        </View>
                    </View>

                    {product.details?.fssai_no && (
                        <View style={styles.fssaiRow}>
                            <Image source={{ uri: 'https://seeklogo.com/images/F/fssai-logo-B7A2B0FBB0-seeklogo.com.png' }} style={styles.fssaiLogo} contentFit="contain" />
                            <Text style={styles.fssaiText}>Lic No. {product.details.fssai_no}</Text>
                        </View>
                    )}
                </Animated.View>
            </ScrollView>

            <View style={styles.footer}>
                <View style={styles.qtyContainer}>
                    <TouchableOpacity style={styles.qtyBtn} onPress={decrementQty}>
                        <Feather name="minus" size={20} color="#064e3b" />
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{quantity}</Text>
                    <TouchableOpacity style={styles.qtyBtn} onPress={incrementQty}>
                        <Feather name="plus" size={20} color="#064e3b" />
                    </TouchableOpacity>
                </View>
                <TouchableOpacity 
                    style={[styles.actionBtn, !inStock && styles.btnDisabled, isInCart && styles.btnSecondary]} 
                    onPress={isInCart ? () => router.push('/(customer)/cart') : handleAddToCart}
                    disabled={!inStock}
                >
                    <Ionicons name={isInCart ? "basket" : "cart-outline"} size={22} color="#ffffff" />
                    <Text style={styles.actionBtnText}>{isInCart ? "View Basket" : "Add to Basket"}</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

function NutriItem({ label, value, color, icon }: { label: string; value: string; color: string; icon: string }) {
    return (
        <View style={[styles.nutriItem, { backgroundColor: color }]}>
            <MaterialCommunityIcons name={icon as any} size={20} color="#374151" />
            <Text style={styles.nutriVal}>{value}</Text>
            <Text style={styles.nutriLabel}>{label}</Text>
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
    backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f0fdf4', justifyContent: 'center', alignItems: 'center' },
    headerTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#064e3b', marginHorizontal: 12, textAlign: 'center' },
    headerActions: { flexDirection: 'row', alignItems: 'center' },
    actionButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f0fdf4', justifyContent: 'center', alignItems: 'center' },
    scrollContent: { paddingBottom: 120 },
    imageSection: { width: width, height: IMAGE_HEIGHT, backgroundColor: '#f9fafb', position: 'relative', justifyContent: 'center', alignItems: 'center' },
    mainImage: { width: '80%', height: '80%' },
    imagePlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    imageWishlistBtn: {
        position: 'absolute', top: 16, right: 16, backgroundColor: '#ffffff', width: 48, height: 48,
        borderRadius: 24, justifyContent: 'center', alignItems: 'center', 
        shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 4,
    },
    discountBadge: { position: 'absolute', top: 16, left: 16, backgroundColor: '#ef4444', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
    discountText: { color: '#ffffff', fontSize: 12, fontWeight: '800' },
    detailsCard: { 
        backgroundColor: '#ffffff', borderTopLeftRadius: 32, borderTopRightRadius: 32, 
        marginTop: -32, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: -10 }, 
        shadowOpacity: 0.05, shadowRadius: 20, elevation: 10 
    },
    nameSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    brandText: { fontSize: 13, fontWeight: '800', color: '#10b981', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
    productName: { fontSize: 24, fontWeight: '900', color: '#064e3b' },
    unitText: { fontSize: 16, color: '#64748b', fontWeight: '600', marginTop: 4 },
    stockLabel: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f8fafc' },
    stockDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    stockLabelText: { fontSize: 11, fontWeight: '800' },
    textGreen: { color: '#10b981' },
    textAmber: { color: '#d97706' },
    textRed: { color: '#ef4444' },
    priceStrip: { marginTop: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    currentPrice: { fontSize: 32, fontWeight: '900', color: '#064e3b' },
    mrpPrice: { fontSize: 18, color: '#94a3b8', textDecorationLine: 'line-through', fontWeight: '500' },
    savingsTag: { backgroundColor: '#d1fae5', color: '#065f46', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, fontSize: 12, fontWeight: '800' },
    divider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 24 },
    sectionHeading: { fontSize: 18, fontWeight: '900', color: '#064e3b', marginBottom: 16 },
    nutriGrid: { gap: 12 },
    nutriItem: { width: 100, padding: 12, borderRadius: 20, alignItems: 'center', gap: 4 },
    nutriVal: { fontSize: 15, fontWeight: '900', color: '#1f2937' },
    nutriLabel: { fontSize: 11, color: '#64748b', fontWeight: '700' },
    infoBento: { marginTop: 24, gap: 12 },
    bentoRow: { flexDirection: 'row', gap: 12 },
    bentoBox: { flex: 1, padding: 16, borderRadius: 20, gap: 8 },
    bentoLabel: { fontSize: 12, color: '#64748b', fontWeight: '700' },
    bentoVal: { fontSize: 14, color: '#1f2937', fontWeight: '900' },
    description: { fontSize: 15, color: '#4b5563', lineHeight: 24 },
    detailSection: { borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 16 },
    sectionToggle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
    sectionToggleTitle: { fontSize: 15, fontWeight: '800', color: '#374151' },
    sectionContent: { fontSize: 14, color: '#6b7280', marginTop: 8, lineHeight: 20 },
    trustBanner: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#f0fdf4', padding: 20, borderRadius: 24, marginTop: 32 },
    trustItem: { alignItems: 'center', gap: 6 },
    trustText: { fontSize: 11, fontWeight: '800', color: '#065f46' },
    fssaiRow: { flexDirection: 'row', alignItems: 'center', marginTop: 32, opacity: 0.6 },
    fssaiLogo: { width: 50, height: 25 },
    fssaiText: { fontSize: 12, color: '#6b7280', marginLeft: 10, fontWeight: '600' },
    footer: {
        position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#ffffff', 
        paddingHorizontal: 20, paddingVertical: 20, paddingBottom: 36,
        flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderTopColor: '#f1f5f9',
    },
    qtyContainer: { 
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f5f9', 
        borderRadius: 16, padding: 6, height: 56 
    },
    qtyBtn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, backgroundColor: '#fff' },
    qtyText: { fontSize: 18, fontWeight: '900', color: '#064e3b', marginHorizontal: 16 },
    actionBtn: { 
        flex: 1, height: 56, backgroundColor: '#10b981', borderRadius: 16, 
        flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 
    },
    btnDisabled: { backgroundColor: '#cbd5e1' },
    btnSecondary: { backgroundColor: '#064e3b' },
    actionBtnText: { color: '#ffffff', fontSize: 16, fontWeight: '900' },
});
