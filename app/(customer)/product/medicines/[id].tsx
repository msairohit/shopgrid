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
import Animated, { FadeInDown } from 'react-native-reanimated';

const { width } = Dimensions.get('window');
const IMAGE_HEIGHT = width * 0.85;

export default function MedicineDetailScreen() {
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
        
        Alert.alert('Success', 'Medicine added to cart.');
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
            Alert.alert('Remove Item', 'Remove this from your cart?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => removeItem(product.id, null, user?.id) }
            ]);
        }
    };

    // Show loader only if we have NO product data at all and are loading
    if (localLoading && !product) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#2563eb" />
                <Text style={{ marginTop: 12, color: '#64748b' }}>Loading medicine details...</Text>
            </View>
        );
    }

    // Only show "Not found" IF we are not loading AND have no product
    if (!product && !localLoading) {
        return (
            <View style={styles.centerContainer}>
                <MaterialCommunityIcons name="pill-off" size={64} color="#e11d48" />
                <Text style={{ fontSize: 18, fontWeight: '700', marginTop: 16 }}>Medicine Not Found</Text>
                <Text style={{ color: '#64748b', marginTop: 8, textAlign: 'center', paddingHorizontal: 40 }}>
                    We couldn't find the medicine you're looking for. It might have been removed or is unavailable.
                </Text>
                <TouchableOpacity 
                    style={{ backgroundColor: '#2563eb', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 24 }}
                    onPress={() => router.back()}
                >
                    <Text style={{ color: '#fff', fontWeight: '800' }}>Go Back</Text>
                </TouchableOpacity>
            </View>
        );
    }

    // Safety check - if product is still null here for some reason, show loader
    if (!product) return <View style={styles.centerContainer}><ActivityIndicator color="#2563eb" /></View>;

    const handleShare = async () => {
        if (!product) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
    const rxRequired = product.details?.prescription_required;

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <Ionicons name="chevron-back" size={24} color="#1e3a8a" />
                </TouchableOpacity>
                <Text style={styles.headerTitle} numberOfLines={1}>{product.name}</Text>
                <View style={styles.headerActions}>
                    <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
                        <Ionicons name="share-outline" size={22} color="#1e3a8a" />
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                <View style={styles.imageGallery}>
                    {product.images && product.images.length > 0 ? (
                        <Image source={{ uri: product.images[activeImageIndex] }} style={styles.mainImage} contentFit="contain" />
                    ) : (
                        <View style={styles.imagePlaceholder}>
                            <MaterialCommunityIcons name="pill" size={80} color="#dbeafe" />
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
                            color={isWishlisted ? "#ef4444" : "#1e3a8a"} 
                        />
                    </TouchableOpacity>

                    {discountPct > 0 && (
                        <View style={styles.discountBadge}>
                            <Text style={styles.discountText}>{discountPct}% OFF</Text>
                        </View>
                    )}
                </View>

                <Animated.View entering={FadeInDown.delay(200).duration(600)} style={styles.infoWrapper}>
                    {rxRequired && (
                        <View style={styles.rxBadge}>
                            <MaterialCommunityIcons name="file-document-edit-outline" size={16} color="#dc2626" />
                            <Text style={styles.rxText}>Prescription Required</Text>
                        </View>
                    )}

                    <View style={styles.titleSection}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.companyName}>{product.brand || 'Generic Pharmacy'}</Text>
                            <Text style={styles.medicineName}>{product.name}</Text>
                            <Text style={styles.dosageText}>{product.details?.dosage || 'Consult Doctor'}</Text>
                        </View>
                        <View style={[
                            styles.statusLabel, 
                            !inStock ? styles.statusOos : (isLowStock ? styles.statusLow : styles.statusIn)
                        ]}>
                            <Text style={[
                                styles.statusText, 
                                !inStock ? styles.textRed : (isLowStock ? styles.textOrange : styles.textBlue)
                            ]}>
                                {!inStock ? 'Out of Stock' : (isLowStock ? `Limited Stock` : 'In Stock')}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.paymentCard}>
                        <View style={styles.priceLine}>
                            <Text style={styles.currentPrice}>₹{product.price.toFixed(2)}</Text>
                            {originalPrice && (
                                <Text style={styles.oldPrice}>₹{originalPrice.toFixed(2)}</Text>
                            )}
                            {discountPct > 0 && (
                                <View style={styles.savingsLabel}>
                                    <Text style={styles.savingsLabelText}>-{discountPct}%</Text>
                                </View>
                            )}
                        </View>
                        <Text style={styles.taxInfo}>Price inclusive of all govt taxes</Text>
                    </View>

                    <View style={styles.divider} />

                    <Text style={styles.sectionTitle}>Product Specifications</Text>
                    <View style={styles.bentoGrid}>
                        <View style={styles.bentoCell}>
                            <MaterialCommunityIcons name="package-variant" size={24} color="#3b82f6" />
                            <Text style={styles.bentoLabel}>Pack Size</Text>
                            <Text style={styles.bentoValue}>{product.details?.pack_size || '1 Unit'}</Text>
                        </View>
                        <View style={styles.bentoCell}>
                            <MaterialCommunityIcons name="calendar-clock" size={24} color="#3b82f6" />
                            <Text style={styles.bentoLabel}>Expires In</Text>
                            <Text style={styles.bentoValue}>{product.details?.expiry_date || 'Check pack'}</Text>
                        </View>
                        <View style={styles.bentoCell}>
                            <MaterialCommunityIcons name="flask-outline" size={24} color="#3b82f6" />
                            <Text style={styles.bentoLabel}>Category</Text>
                            <Text style={styles.bentoValue}>{product.details?.category || 'General'}</Text>
                        </View>
                        <View style={styles.bentoCell}>
                            <MaterialCommunityIcons name="shield-check-outline" size={24} color="#3b82f6" />
                            <Text style={styles.bentoLabel}>Quality</Text>
                            <Text style={styles.bentoValue}>Certified</Text>
                        </View>
                    </View>

                    <View style={styles.divider} />

                    <Text style={styles.sectionTitle}>Composition & Indication</Text>
                    <Text style={styles.longDesc}>
                        {product.details?.description || 'Ensure correct dosage as per physician instructions. Keep out of reach of children.'}
                    </Text>

                    {product.details?.side_effects && (
                        <View style={styles.warningBox}>
                            <View style={styles.warningHeader}>
                                <Ionicons name="warning-outline" size={20} color="#991b1b" />
                                <Text style={styles.warningTitle}>Important Safety Info</Text>
                            </View>
                            <Text style={styles.warningText}>{product.details.side_effects}</Text>
                        </View>
                    )}

                    <View style={styles.deliveryPromise}>
                        <View style={styles.promiseItem}>
                            <MaterialCommunityIcons name="truck-delivery-outline" size={28} color="#2563eb" />
                            <Text style={styles.promiseTitle}>Fast Home Delivery</Text>
                            <Text style={styles.promiseDesc}>Standard express shipping</Text>
                        </View>
                        <View style={styles.promiseItem}>
                            <MaterialCommunityIcons name="shield-lock-outline" size={28} color="#2563eb" />
                            <Text style={styles.promiseTitle}>Secure Packaging</Text>
                            <Text style={styles.promiseDesc}>Discrete & safe handling</Text>
                        </View>
                    </View>
                </Animated.View>
            </ScrollView>

            <View style={styles.footer}>
                <View style={styles.qtyContainer}>
                    <TouchableOpacity style={styles.qtyControl} onPress={decrementQty}>
                        <Feather name="minus" size={20} color="#1e3a8a" />
                    </TouchableOpacity>
                    <Text style={styles.qtyValue}>{quantity}</Text>
                    <TouchableOpacity style={styles.qtyControl} onPress={incrementQty}>
                        <Feather name="plus" size={20} color="#1e3a8a" />
                    </TouchableOpacity>
                </View>
                <TouchableOpacity 
                    style={[styles.buyButton, !inStock && styles.btnDisabled, isInCart && styles.btnCarted]} 
                    onPress={isInCart ? () => router.push('/(customer)/cart') : handleAddToCart}
                    disabled={!inStock}
                >
                    <Ionicons name={isInCart ? "bag-check" : "cart-outline"} size={22} color="#ffffff" />
                    <Text style={styles.buyButtonText}>{isInCart ? "View in Cart" : "Add to Cart"}</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#ffffff' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
    },
    backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#eff6ff', justifyContent: 'center', alignItems: 'center' },
    headerTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#1e3a8a', marginHorizontal: 12, textAlign: 'center' },
    headerActions: { flexDirection: 'row', alignItems: 'center' },
    actionButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#eff6ff', justifyContent: 'center', alignItems: 'center' },
    scrollContent: { paddingBottom: 120 },
    imageGallery: { width: width, height: IMAGE_HEIGHT, backgroundColor: '#f8fafc', position: 'relative', justifyContent: 'center', alignItems: 'center' },
    mainImage: { width: '80%', height: '80%' },
    imagePlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    imageWishlistBtn: {
        position: 'absolute', top: 16, right: 16, backgroundColor: '#ffffff', width: 48, height: 48,
        borderRadius: 24, justifyContent: 'center', alignItems: 'center', 
        shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 4,
    },
    discountBadge: { position: 'absolute', top: 16, left: 16, backgroundColor: '#ef4444', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
    discountText: { color: '#ffffff', fontSize: 12, fontWeight: '800' },
    infoWrapper: { 
        backgroundColor: '#ffffff', borderTopLeftRadius: 32, borderTopRightRadius: 32, 
        marginTop: -32, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: -10 }, 
        shadowOpacity: 0.05, shadowRadius: 20, elevation: 10 
    },
    rxBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fef2f2', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, alignSelf: 'flex-start', marginBottom: 16, gap: 6, borderWidth: 1, borderColor: '#fee2e2' },
    rxText: { color: '#dc2626', fontSize: 12, fontWeight: '800' },
    titleSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    companyName: { fontSize: 13, fontWeight: '800', color: '#3b82f6', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
    medicineName: { fontSize: 24, fontWeight: '900', color: '#1e3a8a' },
    dosageText: { fontSize: 16, color: '#64748b', fontWeight: '600', marginTop: 4 },
    statusLabel: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#f8fafc' },
    statusText: { fontSize: 11, fontWeight: '800' },
    textBlue: { color: '#2563eb' },
    textOrange: { color: '#d97706' },
    textRed: { color: '#ef4444' },
    statusIn: { backgroundColor: '#eff6ff' },
    statusLow: { backgroundColor: '#fffbeb' },
    statusOos: { backgroundColor: '#fef2f2' },
    paymentCard: { marginTop: 20, backgroundColor: '#f8fafc', padding: 20, borderRadius: 24 },
    priceLine: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
    currentPrice: { fontSize: 32, fontWeight: '900', color: '#1e3a8a' },
    oldPrice: { fontSize: 18, color: '#94a3b8', textDecorationLine: 'line-through', fontWeight: '500' },
    savingsLabel: { backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
    savingsLabelText: { color: '#16a34a', fontSize: 13, fontWeight: '800' },
    taxInfo: { fontSize: 12, color: '#94a3b8', marginTop: 6, fontWeight: '500' },
    divider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 24 },
    sectionTitle: { fontSize: 18, fontWeight: '900', color: '#1e3a8a', marginBottom: 16 },
    bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    bentoCell: { width: '47.5%', backgroundColor: '#f8fafc', padding: 16, borderRadius: 20, gap: 6, borderWidth: 1, borderColor: '#f1f5f9' },
    bentoLabel: { fontSize: 12, color: '#64748b', fontWeight: '700', textTransform: 'uppercase' },
    bentoValue: { fontSize: 14, color: '#1e3a8a', fontWeight: '900' },
    longDesc: { fontSize: 15, color: '#4b5563', lineHeight: 24 },
    warningBox: { backgroundColor: '#fff5f5', padding: 20, borderRadius: 24, marginTop: 24, borderWidth: 1, borderColor: '#fee2e2' },
    warningHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    warningTitle: { color: '#991b1b', fontSize: 15, fontWeight: '800' },
    warningText: { color: '#b91c1c', fontSize: 14, lineHeight: 20, fontWeight: '500' },
    deliveryPromise: { flexDirection: 'row', gap: 16, marginTop: 32 },
    promiseItem: { flex: 1, backgroundColor: '#eff6ff', padding: 16, borderRadius: 20, alignItems: 'center', gap: 6 },
    promiseTitle: { fontSize: 13, fontWeight: '800', color: '#1e40af', textAlign: 'center' },
    promiseDesc: { fontSize: 10, color: '#60a5fa', fontWeight: '700', textAlign: 'center' },
    footer: {
        position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#ffffff', 
        paddingHorizontal: 20, paddingVertical: 20, paddingBottom: 36,
        flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderTopColor: '#f1f5f9',
    },
    qtyContainer: { 
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f5f9', 
        borderRadius: 16, padding: 6, height: 56 
    },
    qtyControl: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, backgroundColor: '#fff' },
    qtyValue: { fontSize: 18, fontWeight: '900', color: '#1e3a8a', marginHorizontal: 16 },
    buyButton: { 
        flex: 1, height: 56, backgroundColor: '#2563eb', borderRadius: 16, 
        flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 
    },
    btnDisabled: { backgroundColor: '#cbd5e1' },
    btnCarted: { backgroundColor: '#059669' },
    buyButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '900' },
});
