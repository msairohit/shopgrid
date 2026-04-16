import { ProductCard } from '@/components/common/ProductCard';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore, WishlistItem } from '@/store/wishlistStore';
import { navigateToProduct } from '@/utils/navigation';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function WishlistScreen() {
    const router = useRouter();
    const { user } = useAuthStore();
    const { items, loading, fetchWishlist } = useWishlistStore();
    const { addItem } = useCartStore();

    useEffect(() => {
        if (user?.id) {
            fetchWishlist(user.id);
        }
    }, [user?.id]);

    const handleProductPress = (item: WishlistItem) => {
        navigateToProduct(item.product_id, item.template_type);
    };

    const handleAddToCart = (item: WishlistItem) => {
        addItem({
            id: '',
            product_id: item.product_id,
            name: item.name,
            price: item.price,
            quantity: 1,
            image_url: item.image_url,
            discount_pct: item.discount_pct,
            variant: null,
        }, user?.id);
        Alert.alert('Success', 'Added to cart');
    };

    const renderHeader = () => (
        <View style={styles.header}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                <Ionicons name="arrow-back" size={24} color="#1f2937" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>My Wishlist</Text>
            <View style={{ width: 40 }} />
        </View>
    );

    const renderEmptyState = () => (
        <View style={styles.emptyState}>
            <MaterialCommunityIcons name="heart-outline" size={80} color="#e5e7eb" />
            <Text style={styles.emptyText}>Your wishlist is empty</Text>
            <Text style={styles.emptySubText}>Save items you love to find them later.</Text>
            <TouchableOpacity 
                style={styles.browseButton} 
                onPress={() => router.replace('/(customer)/home')}
            >
                <Text style={styles.browseButtonText}>Browse Products</Text>
            </TouchableOpacity>
        </View>
    );

    if (loading && items.length === 0) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color="#3b82f6" />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            {renderHeader()}

            <FlatList
                data={items}
                renderItem={({ item }) => (
                    <View style={styles.productItemContainer}>
                        <ProductCard
                            product={{
                                id: item.product_id,
                                name: item.name,
                                price: item.price,
                                images: item.image_url ? [item.image_url] : [],
                                stock: 99, 
                                template_type: item.template_type || 'medicines' as any,
                                discount_pct: item.discount_pct,
                                is_active: true,
                                tenant_id: '',
                                seller_id: '',
                                created_at: '',
                                updated_at: '',
                            } as any}
                            onPress={() => handleProductPress(item)}
                            onAddToCart={() => handleAddToCart(item)}
                        />
                    </View>
                )}
                keyExtractor={(item) => item.product_id}
                numColumns={2}
                columnWrapperStyle={styles.columnWrapper}
                contentContainerStyle={styles.listContent}
                ListEmptyComponent={renderEmptyState}
            />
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
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f3f4f6',
    },
    backButton: {
        padding: 4,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1f2937',
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        padding: 16,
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
        paddingTop: 100,
    },
    emptyText: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#1f2937',
        marginTop: 16,
    },
    emptySubText: {
        fontSize: 15,
        color: '#6b7280',
        marginTop: 8,
        textAlign: 'center',
        paddingHorizontal: 40,
    },
    browseButton: {
        marginTop: 32,
        paddingHorizontal: 32,
        paddingVertical: 14,
        backgroundColor: '#3b82f6',
        borderRadius: 12,
    },
    browseButtonText: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '700',
    },
});
