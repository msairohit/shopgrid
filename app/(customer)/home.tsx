import { CategoryFilterChips } from '@/components/common/CategoryFilterChips';
import { HomeHeader } from '@/components/common/HomeHeader';
import { ProductCard } from '@/components/common/ProductCard';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useProductStore } from '@/store/productStore';
import { navigateToProduct } from '@/utils/navigation';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    FlatList,
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
const GRID_COLUMNS = 2;
const CARD_WIDTH = (width - 32) / GRID_COLUMNS;

export default function HomeScreen() {
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [pageOffset, setPageOffset] = useState(0);
    const [hasMoreProducts, setHasMoreProducts] = useState(true);

    const insets = useSafeAreaInsets();
    const { user, tenant } = useAuthStore();
    const { products, loading, error, fetchProducts, setFilters } = useProductStore();

    // Fetch products on mount and when tenant changes
    useEffect(() => {
        if (tenant && typeof tenant === 'object' && tenant.id) {
            try {
                const tenantId = tenant.id as string;
                console.log('Home: Fetching products for tenant:', tenantId);
                fetchProducts(tenantId, 20, 0);
                setPageOffset(0);
                setHasMoreProducts(true); // Reset pagination flag
            } catch (err) {
                console.error('Home: Error preparing to fetch:', err);
            }
        }
    }, [tenant, fetchProducts]);

    // Handle category filter change
    const handleCategoryChange = useCallback((category: string) => {
        console.log('Home: Category filter changed to:', category);
        setSelectedCategory(category);
        setPageOffset(0);
        setHasMoreProducts(true);
        setFilters({ category: category === 'all' ? undefined : category });
    }, [setFilters]);

    // Filter products by category and search query
    const filteredProducts = useMemo(() => {
        return products.filter((product) => {
            // Filter by category
            if (selectedCategory !== 'all') {
                if (!product.category || product.category.toLowerCase() !== selectedCategory.toLowerCase()) {
                    return false;
                }
            }
            return true;
        });
    }, [products, selectedCategory]);

    // Debug: log products and categories
    useEffect(() => {
        if (products.length > 0) {
            console.log('Home: Products loaded:', products.length);
            console.log('Home: Product categories:', products.map(p => ({ name: p.name, category: p.category })));
            console.log('Home: Filtered products for selected category:', selectedCategory, 'count:', filteredProducts.length);
        }
    }, [products, filteredProducts, selectedCategory]);

    // Handle load more
    const handleLoadMore = useCallback(async () => {
        if (!loading && hasMoreProducts && tenant && tenant.id) {
            try {
                const tenantId = tenant.id as string;
                const nextOffset = pageOffset + 20;
                console.log('Home: Load more - fetching for tenant:', tenantId, 'offset:', nextOffset);
                setPageOffset(nextOffset);
                const fetchedCount = await fetchProducts(tenantId, 20, nextOffset);
                // If we got fewer than 20 products, we've reached the end
                if (fetchedCount < 20) {
                    console.log('Home: End of pagination reached, fetchedCount:', fetchedCount);
                    setHasMoreProducts(false);
                }
            } catch (err) {
                console.error('Home: Error in handleLoadMore:', err);
            }
        }
    }, [pageOffset, loading, hasMoreProducts, tenant, fetchProducts]);


    // Handle product press
    const handleProductPress = useCallback((productId: string) => {
        const product = products.find(p => p.id === productId);
        navigateToProduct(productId, product?.template_type);
    }, [products]);
    const { addItem } = useCartStore();

    // Handle add to cart
    const handleAddToCart = useCallback((productId: string) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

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
        
        Alert.alert('Success', 'Item added to cart.');
    }, [products, user?.id, addItem]);

    // Render product grid with 2 columns
    const renderProductGrid = () => {
        return (
            <View style={styles.gridContainer}>
                {filteredProducts.map((product, index) => (
                    <View
                        key={product.id}
                        style={[
                            styles.productWrapper,
                            { marginLeft: index % GRID_COLUMNS === 0 ? 0 : 8 },
                        ]}
                    >
                        <ProductCard
                            product={product}
                            onPress={() => handleProductPress(product.id)}
                            onAddToCart={() => handleAddToCart(product.id)}
                        />
                    </View>
                ))}
            </View>
        );
    };

    // Empty state
    const renderEmptyState = () => {
        if (error) {
            return (
                <View style={styles.emptyStateContainer}>
                    <MaterialCommunityIcons
                        name="alert-circle-outline"
                        size={48}
                        color="#ef4444"
                    />
                    <Text style={styles.emptyStateTitle}>Failed to Load Products</Text>
                    <Text style={styles.emptyStateSubtitle}>{error}</Text>
                    <TouchableOpacity
                        style={styles.retryButton}
                        onPress={async () => {
                            if (tenant && tenant.id) {
                                try {
                                    const tenantId = tenant.id as string;
                                    console.log('Home: Retry - fetching for tenant:', tenantId);
                                    await fetchProducts(tenantId, 20, 0);
                                    setPageOffset(0);
                                    setHasMoreProducts(true);
                                } catch (err) {
                                    console.error('Home: Error in retry:', err);
                                }
                            }
                        }}
                    >
                        <Text style={styles.retryButtonText}>Retry</Text>
                    </TouchableOpacity>
                </View>
            );
        }

        if (loading && filteredProducts.length === 0) {
            return (
                <View style={styles.emptyStateContainer}>
                    <ActivityIndicator size="large" color="#3b82f6" />
                    <Text style={styles.loaderText}>Finding products...</Text>
                </View>
            );
        }

        if (!loading && filteredProducts.length === 0) {
            return (
                <View style={styles.emptyStateContainer}>
                    <MaterialCommunityIcons
                        name="package-variant-closed"
                        size={48}
                        color="#9ca3af"
                    />
                    <Text style={styles.emptyStateTitle}>No Products Found</Text>
                    <Text style={styles.emptyStateSubtitle}>
                        Try different filters or check back later
                    </Text>
                </View>
            );
        }

        return null;
    };

    if (!tenant) {
        return (
            <SafeAreaView style={[styles.container, { backgroundColor: '#ffffff' }]}>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#3b82f6" />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <FlatList
                ListHeaderComponent={
                    <>
                        <HomeHeader title="Shop" />

                        {/* Search Bar Entry Point */}
                        <TouchableOpacity 
                            style={styles.searchBarEntry} 
                            onPress={() => router.push('/(customer)/search')}
                            activeOpacity={0.8}
                        >
                            <Ionicons name="search" size={20} color="#9ca3af" />
                            <Text style={styles.searchPlaceholder}>Search for products...</Text>
                        </TouchableOpacity>

                        {/* Promotional Banner */}
                        <View style={styles.bannerContainer}>
                            <Image
                                source={{
                                    uri: 'https://via.placeholder.com/400x150/3b82f6/ffffff?text=Exclusive+Offers',
                                }}
                                style={styles.banner}
                                cachePolicy="memory-disk"
                            />
                        </View>

                        {/* Category Filters */}
                        <CategoryFilterChips
                            selectedCategory={selectedCategory}
                            onCategoryChange={handleCategoryChange}
                            categoryType={tenant.category_type}
                        />

                        {/* Products Label */}
                        <View style={styles.productsLabel}>
                            <Text style={styles.productsLabelText}>
                                Products ({filteredProducts.length})
                                {selectedCategory !== 'all' && ` - ${selectedCategory}`}
                            </Text>
                        </View>
                    </>
                }
                data={filteredProducts.length > 0 ? filteredProducts : []}
                renderItem={({ item }) => (
                    <View style={styles.productItemContainer}>
                        <ProductCard
                            product={item}
                            onPress={() => handleProductPress(item.id)}
                            onAddToCart={() => handleAddToCart(item.id)}
                        />
                    </View>
                )}
                keyExtractor={(item) => item.id}
                numColumns={GRID_COLUMNS}
                columnWrapperStyle={styles.columnWrapper}
                contentContainerStyle={styles.contentContainer}
                onEndReached={handleLoadMore}
                onEndReachedThreshold={0.5}
                ListEmptyComponent={renderEmptyState}
                ListFooterComponent={
                    loading && filteredProducts.length > 0 ? (
                        <View style={styles.loaderContainer}>
                            <ActivityIndicator size="small" color="#3b82f6" />
                            <Text style={styles.loaderText}>Loading more products...</Text>
                        </View>
                    ) : null
                }
                scrollEnabled={true}
            />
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
    searchBarEntry: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        marginHorizontal: 16,
        marginVertical: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#f3f4f6',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        gap: 8,
    },
    searchPlaceholder: {
        fontSize: 14,
        color: '#9ca3af',
    },
    bannerContainer: {
        paddingHorizontal: 16,
        marginBottom: 16,
    },
    banner: {
        width: '100%',
        height: 150,
        borderRadius: 8,
        backgroundColor: '#e5e7eb',
    },
    productsLabel: {
        paddingHorizontal: 16,
        marginBottom: 12,
    },
    productsLabelText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#6b7280',
    },
    contentContainer: {
        paddingHorizontal: 16,
        paddingTop: 0,
        paddingBottom: 20,
    },
    columnWrapper: {
        gap: 8,
        marginBottom: 8,
    },
    productItemContainer: {
        flex: 1 / GRID_COLUMNS,
    },
    gridContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    productWrapper: {
        width: (width - 32) / GRID_COLUMNS,
    },
    emptyStateContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 60,
        paddingHorizontal: 32,
    },
    emptyStateTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#1f2937',
        marginTop: 16,
        textAlign: 'center',
    },
    emptyStateSubtitle: {
        fontSize: 14,
        color: '#6b7280',
        marginTop: 8,
        textAlign: 'center',
        lineHeight: 20,
    },
    retryButton: {
        marginTop: 20,
        paddingHorizontal: 20,
        paddingVertical: 10,
        backgroundColor: '#3b82f6',
        borderRadius: 6,
    },
    retryButtonText: {
        color: '#ffffff',
        fontWeight: '600',
        fontSize: 14,
    },
    loaderContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        gap: 12,
    },
    loaderText: {
        fontSize: 14,
        color: '#6b7280',
    },
});
