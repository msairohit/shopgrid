import { CategoryFilterChips } from '@/components/common/CategoryFilterChips';
import { HomeHeader } from '@/components/common/HomeHeader';
import { ProductCard } from '@/components/common/ProductCard';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useProductStore } from '@/store/productStore';
import { navigateToProduct } from '@/utils/navigation';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl } from 'react-native';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    FlatList,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
const GRID_COLUMNS = 2;

export default function HomeScreen() {
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [pageOffset, setPageOffset] = useState(0);
    const [hasMoreProducts, setHasMoreProducts] = useState(true);

    const insets = useSafeAreaInsets();
    const { user, tenant } = useAuthStore();
    const { products, loading: storeLoading, error, fetchProducts, setFilters, lastFetched } = useProductStore();
    const [refreshing, setRefreshing] = useState(false);
    const [internalLoading, setInternalLoading] = useState(!lastFetched);

    // Refresh logic
    const fetchHomeData = async (isManual = false) => {
        if (!tenant?.id) return;
        if (isManual) setRefreshing(true);
        try {
            await fetchProducts(tenant.id as string, 20, 0);
            setPageOffset(0);
            setHasMoreProducts(true);
        } catch (err) {
            console.error('Home: Error fetching:', err);
        } finally {
            setRefreshing(false);
            setInternalLoading(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            fetchHomeData();
        }, [tenant])
    );

    // Handle category filter change
    const handleCategoryChange = useCallback((category: string) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setSelectedCategory(category);
        setPageOffset(0);
        setHasMoreProducts(true);
        setFilters({ category: category === 'all' ? undefined : category });
    }, [setFilters]);

    const filteredProducts = useMemo(() => {
        return products.filter((p) => {
            if (selectedCategory !== 'all') {
                return p.category?.toLowerCase() === selectedCategory.toLowerCase();
            }
            return true;
        });
    }, [products, selectedCategory]);

    const handleLoadMore = useCallback(async () => {
        if (!storeLoading && hasMoreProducts && tenant?.id) {
            const nextOffset = pageOffset + 20;
            setPageOffset(nextOffset);
            const fetchedCount = await fetchProducts(tenant.id as string, 20, nextOffset);
            if (fetchedCount < 20) setHasMoreProducts(false);
        }
    }, [pageOffset, storeLoading, hasMoreProducts, tenant, fetchProducts]);

    const handleProductPress = useCallback((productId: string) => {
        const product = products.find(p => p.id === productId);
        navigateToProduct(productId, product?.template_type);
    }, [products]);

    const { addItem } = useCartStore();

    const handleAddToCart = useCallback((productId: string) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        addItem({
            id: '',
            product_id: product.id,
            name: product.name,
            price: product.price,
            quantity: 1,
            image_url: product.images?.[0],
            variant: null,
            discount_pct: product.discount_pct,
        }, user?.id);

        Alert.alert('Added to Cart', `${product.name} is now in your basket.`);
    }, [products, user?.id, addItem]);

    const renderEmptyState = () => {
        if (internalLoading && filteredProducts.length === 0) {
            return (
                <View style={styles.emptyState}>
                    <ActivityIndicator size="large" color="#3b82f6" />
                    <Text style={styles.loaderMsg}>Fetching fresh products...</Text>
                </View>
            );
        }
        if (!internalLoading && filteredProducts.length === 0) {
            return (
                <View style={styles.emptyState}>
                    <MaterialCommunityIcons name="shopping-search" size={64} color="#e2e8f0" />
                    <Text style={styles.emptyTitle}>No products found</Text>
                    <Text style={styles.emptySub}>Try another category or search for something else.</Text>
                </View>
            );
        }
        return null;
    };

    if (!tenant) return <View style={styles.fallback}><ActivityIndicator color="#3b82f6" /></View>;

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <FlatList
                ListHeaderComponent={
                    <View style={styles.headerStack}>
                        <HomeHeader title="ShopGrid" />

                        {/* Immersive Search Bar */}
                        <Animated.View entering={FadeInRight.delay(200).duration(600)} style={styles.searchSection}>
                            <TouchableOpacity
                                style={styles.searchBar}
                                onPress={() => router.push('/(customer)/search')}
                                activeOpacity={0.9}
                            >
                                <Ionicons name="search" size={20} color="#64748b" />
                                <Text style={styles.searchInput}>Search your favorite items...</Text>
                                <View style={styles.filterBtn}>
                                    <Ionicons name="options-outline" size={18} color="#ffffff" />
                                </View>
                            </TouchableOpacity>
                        </Animated.View>

                        {/* Banner Carousel */}
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} pagingEnabled style={styles.bannerGrid}>
                            <BannerCard
                                source="https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?q=80&w=2070&auto=format&fit=crop"
                                title="Weekend Flash Sale"
                                subtitle="Up to 70% OFF on all categories"
                                color="#2563eb"
                            />
                            <BannerCard
                                source="https://images.unsplash.com/photo-1540959733332-e94e7723f38a?q=80&w=2070&auto=format&fit=crop"
                                title="New Arrivals"
                                subtitle="Discover the latest collection"
                                color="#0f172a"
                            />
                        </ScrollView>

                        {/* Category Row */}
                        <View style={styles.categoryRow}>
                            <CategoryFilterChips
                                selectedCategory={selectedCategory}
                                onCategoryChange={handleCategoryChange}
                                categoryType={tenant.category_type}
                            />
                        </View>

                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Featured Products</Text>
                            <TouchableOpacity><Text style={styles.viewMore}>View All</Text></TouchableOpacity>
                        </View>
                    </View>
                }
                data={filteredProducts}
                renderItem={({ item, index }) => (
                    <View style={styles.cardCell}>
                        <ProductCard
                            product={item}
                            onPress={() => handleProductPress(item.id)}
                            onAddToCart={() => handleAddToCart(item.id)}
                        />
                    </View>
                )}
                keyExtractor={(item) => item.id}
                numColumns={GRID_COLUMNS}
                columnWrapperStyle={styles.rowLayout}
                contentContainerStyle={styles.listPadding}
                onEndReached={handleLoadMore}
                onEndReachedThreshold={0.5}
                ListEmptyComponent={renderEmptyState}
                ListFooterComponent={
                    storeLoading && filteredProducts.length > 0 ? (
                        <View style={styles.footerLoader}>
                            <ActivityIndicator size="small" color="#3b82f6" />
                        </View>
                    ) : <View style={{ height: 40 }} />
                }
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={() => fetchHomeData(true)} tintColor="#3b82f6" />
                }
                showsVerticalScrollIndicator={false}
            />
        </SafeAreaView>
    );
}

function BannerCard({ source, title, subtitle, color }: any) {
    return (
        <View style={[styles.bannerCard, { backgroundColor: color }]}>
            <Image source={{ uri: source }} style={styles.bannerImg} contentFit="cover" transition={500} />
            <View style={styles.bannerOverlay}>
                <Text style={styles.bannerSubtitle}>{subtitle}</Text>
                <Text style={styles.bannerTitle}>{title}</Text>
                <TouchableOpacity style={styles.bannerBtn}>
                    <Text style={styles.bannerBtnText}>Shop Now</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#ffffff' },
    fallback: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    headerStack: { paddingBottom: 12 },
    searchSection: { paddingHorizontal: 20, marginTop: 4 },
    searchBar: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc',
        height: 56, borderRadius: 18, borderVertical: 1, paddingLeft: 20,
        borderWidth: 1, borderColor: '#f1f5f9',
    },
    searchInput: { flex: 1, marginLeft: 12, color: '#64748b', fontSize: 15, fontWeight: '600' },
    filterBtn: { width: 44, height: 44, backgroundColor: '#0f172a', borderRadius: 14, marginRight: 6, justifyContent: 'center', alignItems: 'center' },
    bannerGrid: { paddingLeft: 20, marginTop: 24, paddingRight: 20 },
    bannerCard: { width: width - 40, height: 180, borderRadius: 24, marginRight: 16, overflow: 'hidden' },
    bannerImg: { ...StyleSheet.absoluteFillObject, opacity: 0.6 },
    bannerOverlay: { flex: 1, padding: 24, justifyContent: 'center' },
    bannerSubtitle: { color: '#ffffff', fontSize: 13, fontWeight: '800', textTransform: 'uppercase', marginBottom: 4 },
    bannerTitle: { color: '#ffffff', fontSize: 26, fontWeight: '900', marginBottom: 16 },
    bannerBtn: { backgroundColor: '#ffffff', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, alignSelf: 'flex-start' },
    bannerBtnText: { color: '#0f172a', fontSize: 13, fontWeight: '900' },
    categoryRow: { marginTop: 24 },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 24, marginTop: 20, marginBottom: 16 },
    sectionTitle: { fontSize: 20, fontWeight: '900', color: '#0f172a' },
    viewMore: { fontSize: 14, color: '#3b82f6', fontWeight: '800' },
    rowLayout: { justifyContent: 'space-between', paddingHorizontal: 16 },
    cardCell: { flex: 0.48 },
    listPadding: { paddingBottom: 40 },
    emptyState: { flex: 1, alignItems: 'center', paddingTop: 60, paddingHorizontal: 40 },
    emptyTitle: { fontSize: 18, fontWeight: '900', color: '#1e293b', marginTop: 20 },
    emptySub: { fontSize: 14, color: '#64748b', textAlign: 'center', marginTop: 8, lineHeight: 20 },
    loaderMsg: { marginTop: 16, color: '#64748b', fontWeight: '600' },
    footerLoader: { paddingVertical: 20, alignItems: 'center' },
});
