import { ProductCard } from '@/components/common/ProductCard';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useProductStore } from '@/store/productStore';
import { navigateToProduct } from '@/utils/navigation';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Modal,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const SORT_OPTIONS = [
    { label: 'Newest First', value: 'newest' },
    { label: 'Price: Low to High', value: 'price-low-high' },
    { label: 'Price: High to Low', value: 'price-high-low' },
];

export default function SearchScreen() {
    const router = useRouter();
    const { tenant } = useAuthStore();
    const { products, loading, fetchProducts, filters, setFilters } = useProductStore();

    const [searchText, setSearchText] = useState(filters.searchQuery || '');
    const [showFilters, setShowFilters] = useState(false);
    
    // Local filter state for the modal
    const [localFilters, setLocalFilters] = useState({
        minPrice: filters.minPrice?.toString() || '',
        maxPrice: filters.maxPrice?.toString() || '',
        inStock: filters.inStock || false,
        sortBy: filters.sortBy || 'newest',
    });

    const [pageOffset, setPageOffset] = useState(0);
    const [hasMoreProducts, setHasMoreProducts] = useState(true);

    // Initial fetch and fetch on search
    useEffect(() => {
        if (tenant?.id) {
            fetchProducts(tenant.id, 20, 0);
            setPageOffset(0);
            setHasMoreProducts(true);
        }
    }, [tenant?.id, filters.searchQuery, filters.minPrice, filters.maxPrice, filters.inStock, filters.sortBy]);

    const handleLoadMore = useCallback(async () => {
        if (!loading && hasMoreProducts && tenant?.id) {
            const nextOffset = pageOffset + 20;
            const fetchedCount = await fetchProducts(tenant.id, 20, nextOffset);
            setPageOffset(nextOffset);
            if (fetchedCount < 20) {
                setHasMoreProducts(false);
            }
        }
    }, [pageOffset, loading, hasMoreProducts, tenant?.id, fetchProducts]);

    const handleSearch = () => {
        setFilters({ searchQuery: searchText });
    };

    const applyFilters = () => {
        setFilters({
            minPrice: localFilters.minPrice ? parseFloat(localFilters.minPrice) : undefined,
            maxPrice: localFilters.maxPrice ? parseFloat(localFilters.maxPrice) : undefined,
            inStock: localFilters.inStock,
            sortBy: localFilters.sortBy as any,
        });
        setShowFilters(false);
    };

    const resetFilters = () => {
        setLocalFilters({
            minPrice: '',
            maxPrice: '',
            inStock: false,
            sortBy: 'newest',
        });
        setFilters({
            minPrice: undefined,
            maxPrice: undefined,
            inStock: false,
            sortBy: 'newest',
            searchQuery: '',
        });
        setSearchText('');
    };

    const handleProductPress = (id: string) => {
        const product = products.find(p => p.id === id);
        navigateToProduct(id, product?.template_type);
    };

    const { user } = useAuthStore();
    const { addItem } = useCartStore();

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

    const { items } = useCartStore();
    const cartItemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const { items: wishlistItems } = useWishlistStore();
    const wishlistCount = wishlistItems.length;

    const renderHeader = () => (
        <View style={styles.header}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                <Ionicons name="arrow-back" size={24} color="#1f2937" />
            </TouchableOpacity>
            <View style={styles.searchBarContainer}>
                <Ionicons name="search" size={20} color="#9ca3af" style={styles.searchIcon} />
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search products..."
                    value={searchText}
                    onChangeText={setSearchText}
                    onSubmitEditing={handleSearch}
                    returnKeyType="search"
                />
                {searchText.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchText('')}>
                        <Ionicons name="close-circle" size={18} color="#9ca3af" />
                    </TouchableOpacity>
                )}
            </View>
            <View style={styles.headerActions}>
                <TouchableOpacity 
                    style={[styles.actionButton, (filters.minPrice || filters.maxPrice || filters.inStock) && styles.filterButtonActive]} 
                    onPress={() => setShowFilters(true)}
                >
                    <Feather name="sliders" size={20} color={(filters.minPrice || filters.maxPrice || filters.inStock) ? "#ffffff" : "#1f2937"} />
                </TouchableOpacity>

                <TouchableOpacity 
                    style={styles.actionButton} 
                    onPress={() => router.push('/(customer)/wishlist')}
                >
                    <Ionicons name="heart-outline" size={24} color="#1f2937" />
                    {wishlistCount > 0 && (
                        <View style={styles.cartBadgeSmall}>
                            <Text style={styles.cartBadgeText}>{wishlistCount}</Text>
                        </View>
                    )}
                </TouchableOpacity>

                <TouchableOpacity 
                    style={styles.actionButton} 
                    onPress={() => router.push('/(customer)/cart')}
                >
                    <Ionicons name="cart-outline" size={24} color="#1f2937" />
                    {cartItemCount > 0 && (
                        <View style={styles.cartBadgeSmall}>
                            <Text style={styles.cartBadgeText}>{cartItemCount}</Text>
                        </View>
                    )}
                </TouchableOpacity>
            </View>
        </View>
    );

    const renderEmptyState = () => (
        <View style={styles.emptyState}>
            <MaterialCommunityIcons name="magnify-close" size={64} color="#d1d5db" />
            <Text style={styles.emptyText}>No products found</Text>
            <Text style={styles.emptySubText}>Try adjusting your search or filters</Text>
            <TouchableOpacity style={styles.resetButton} onPress={resetFilters}>
                <Text style={styles.resetButtonText}>Reset All Filters</Text>
            </TouchableOpacity>
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            {renderHeader()}

            {loading && products.length === 0 ? (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color="#3b82f6" />
                </View>
            ) : (
                <FlatList
                    data={products}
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
                    numColumns={2}
                    columnWrapperStyle={styles.columnWrapper}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={renderEmptyState}
                    onEndReached={handleLoadMore}
                    onEndReachedThreshold={0.5}
                    ListFooterComponent={
                        loading && products.length > 0 ? (
                            <View style={styles.loaderContainer}>
                                <ActivityIndicator size="small" color="#3b82f6" />
                            </View>
                        ) : null
                    }
                />
            )}

            {/* Filter Modal */}
            <Modal
                visible={showFilters}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setShowFilters(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Filters & Sort</Text>
                            <TouchableOpacity onPress={() => setShowFilters(false)}>
                                <Ionicons name="close" size={24} color="#1f2937" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.filterSection}>
                            <Text style={styles.filterLabel}>Sort By</Text>
                            <View style={styles.sortOptions}>
                                {SORT_OPTIONS.map((option) => (
                                    <TouchableOpacity
                                        key={option.value}
                                        style={[
                                            styles.sortOption,
                                            localFilters.sortBy === option.value && styles.sortOptionActive
                                        ]}
                                        onPress={() => setLocalFilters({ ...localFilters, sortBy: option.value as any })}
                                    >
                                        <Text style={[
                                            styles.sortOptionText,
                                            localFilters.sortBy === option.value && styles.sortOptionTextActive
                                        ]}>
                                            {option.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>

                        <View style={styles.filterSection}>
                            <Text style={styles.filterLabel}>Price Range (₹)</Text>
                            <View style={styles.priceInputs}>
                                <TextInput
                                    style={styles.priceInput}
                                    placeholder="Min"
                                    keyboardType="numeric"
                                    value={localFilters.minPrice}
                                    onChangeText={(text) => setLocalFilters({ ...localFilters, minPrice: text })}
                                />
                                <View style={styles.priceDivider} />
                                <TextInput
                                    style={styles.priceInput}
                                    placeholder="Max"
                                    keyboardType="numeric"
                                    value={localFilters.maxPrice}
                                    onChangeText={(text) => setLocalFilters({ ...localFilters, maxPrice: text })}
                                />
                            </View>
                        </View>

                        <View style={styles.filterSection}>
                            <TouchableOpacity
                                style={styles.toggleRow}
                                onPress={() => setLocalFilters({ ...localFilters, inStock: !localFilters.inStock })}
                            >
                                <Text style={styles.filterLabel}>Show only in stock</Text>
                                <MaterialCommunityIcons
                                    name={localFilters.inStock ? "checkbox-marked" : "checkbox-blank-outline"}
                                    size={24}
                                    color={localFilters.inStock ? "#3b82f6" : "#9ca3af"}
                                />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.modalFooter}>
                            <TouchableOpacity style={styles.modalResetButton} onPress={resetFilters}>
                                <Text style={styles.modalResetButtonText}>Reset</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.modalApplyButton} onPress={applyFilters}>
                                <Text style={styles.modalApplyButtonText}>Apply Filters</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f9fafb',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f3f4f6',
        gap: 12,
    },
    backButton: {
        padding: 4,
    },
    searchBarContainer: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f3f4f6',
        borderRadius: 8,
        paddingHorizontal: 12,
        height: 40,
    },
    searchIcon: {
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        color: '#1f2937',
        height: '100%',
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    actionButton: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: '#f3f4f6',
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
    },
    filterButtonActive: {
        backgroundColor: '#3b82f6',
    },
    cartBadgeSmall: {
        position: 'absolute',
        top: -4,
        right: -4,
        backgroundColor: '#ef4444',
        borderRadius: 8,
        minWidth: 16,
        height: 16,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: '#fff',
    },
    cartBadgeText: {
        color: '#fff',
        fontSize: 8,
        fontWeight: '900',
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        padding: 16,
        paddingBottom: 32,
    },
    loaderContainer: {
        paddingVertical: 16,
        alignItems: 'center',
    },
    columnWrapper: {
        justifyContent: 'space-between',
    },
    productItemContainer: {
        width: '48.5%',
    },
    emptyState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingTop: 80,
    },
    emptyText: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#1f2937',
        marginTop: 16,
    },
    emptySubText: {
        fontSize: 14,
        color: '#6b7280',
        marginTop: 8,
        textAlign: 'center',
    },
    resetButton: {
        marginTop: 24,
        paddingHorizontal: 20,
        paddingVertical: 10,
        backgroundColor: '#3b82f6',
        borderRadius: 8,
    },
    resetButtonText: {
        color: '#ffffff',
        fontWeight: '600',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: '#ffffff',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 24,
        paddingBottom: 40,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#1f2937',
    },
    filterSection: {
        marginBottom: 24,
    },
    filterLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#4b5563',
        marginBottom: 12,
    },
    sortOptions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    sortOption: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: '#f3f4f6',
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    sortOptionActive: {
        backgroundColor: '#eff6ff',
        borderColor: '#3b82f6',
    },
    sortOptionText: {
        fontSize: 13,
        color: '#6b7280',
    },
    sortOptionTextActive: {
        color: '#3b82f6',
        fontWeight: '600',
    },
    priceInputs: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    priceInput: {
        flex: 1,
        height: 44,
        backgroundColor: '#f9fafb',
        borderWidth: 1,
        borderColor: '#e5e7eb',
        borderRadius: 8,
        paddingHorizontal: 12,
        fontSize: 14,
    },
    priceDivider: {
        width: 12,
        height: 1,
        backgroundColor: '#d1d5db',
    },
    toggleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    modalFooter: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 8,
    },
    modalResetButton: {
        flex: 1,
        height: 48,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#d1d5db',
    },
    modalResetButtonText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#4b5563',
    },
    modalApplyButton: {
        flex: 2,
        height: 48,
        backgroundColor: '#3b82f6',
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 12,
    },
    modalApplyButtonText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#ffffff',
    },
});
