import { Feather, Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../store/authStore';

type Product = {
  id: string;
  name: string;
  price: number;
  stock: number;
  images: string[];
  is_active: boolean;
};

export default function ProductCatalogue() {
  const router = useRouter();
  const { tenant, tenantCategory } = useAuthStore();

  const handleProductNavigation = (id?: string) => {
    let path = '/(seller)/products/medicine-form';
    if (tenantCategory === 'clothes') {
      path = '/(seller)/products/clothes-form';
    } else if (tenantCategory === 'supermarket') {
      path = '/(seller)/products/supermarket-form';
    }

    // Typecast to any to satisfy expo-router type inference with dynamic strings
    router.push((id ? `${path}?id=${id}` : path) as any);
  };

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  // Quick stock edit state
  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [editStockValue, setEditStockValue] = useState<string>('');

  useFocusEffect(
    useCallback(() => {
      fetchProducts();
    }, [tenant])
  );

  const fetchProducts = async () => {
    if (!tenant?.id) return;
    setLoading(true);
    try {
      const tenantId = String(tenant.id);
      const { data, error } = await supabase
        .from('products')
        .select('id, name, price, stock, images, is_active')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setProducts(data || []);
    } catch (e) {
      console.error('Error fetching products:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStock = async (productId: string) => {
    const newStock = parseInt(editStockValue, 10);
    if (isNaN(newStock) || newStock < 0) {
      Alert.alert('Invalid', 'Please enter a valid stock quantity.');
      return;
    }

    try {
      const { error } = await supabase
        .from('products')
        .update({ stock: newStock })
        .eq('id', productId);

      if (error) throw error;

      setProducts(prev => prev.map(p => p.id === productId ? { ...p, stock: newStock } : p));
      setEditingStockId(null);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const startStockEdit = (product: Product) => {
    setEditStockValue(product.stock.toString());
    setEditingStockId(product.id);
  };

  // Filter products locally for search
  const filteredProducts = products.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderProductCard = ({ item }: { item: Product }) => {
    const alertLevel = 10; // Dummy alert level since we are joining later
    const stockStatus = item.stock === 0 ? 'out' : item.stock < alertLevel ? 'low' : 'good';

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => handleProductNavigation(item.id)}
      >
        <Image
          source={item.images && item.images.length > 0 ? { uri: item.images[0] } : require('../../../assets/images/react-logo.png')} // fallback image path if no image
          style={styles.productImage}
          resizeMode="cover"
        />
        <View style={styles.cardContent}>
          <View style={styles.cardHeader}>
            <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
            {!item.is_active && (
              <View style={styles.inactiveBadge}><Text style={styles.inactiveText}>Hidden</Text></View>
            )}
          </View>
          <Text style={styles.productPrice}>₹{item.price.toFixed(2)}</Text>

          <View style={styles.stockRow}>
            {editingStockId === item.id ? (
              <View style={styles.stockEditContainer}>
                <TextInput
                  style={styles.stockInput}
                  keyboardType="numeric"
                  value={editStockValue}
                  onChangeText={setEditStockValue}
                  autoFocus
                />
                <TouchableOpacity style={styles.saveStockBtn} onPress={() => handleUpdateStock(item.id)}>
                  <Feather name="check" size={16} color="#FFF" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.cancelStockBtn} onPress={() => setEditingStockId(null)}>
                  <Feather name="x" size={16} color="#4B5563" />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={[styles.stockBadge, styles[`stockBadge_${stockStatus}`]]} onPress={() => startStockEdit(item)}>
                <View style={[styles.stockDot, styles[`stockDot_${stockStatus}`]]} />
                <Text style={[styles.stockText, styles[`stockText_${stockStatus}`]]}>
                  {item.stock} in stock
                </Text>
                <Feather name="edit-2" size={12} color={stockStatus === 'out' ? '#DC2626' : stockStatus === 'low' ? '#D97706' : '#059669'} style={{ marginLeft: 6 }} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>Products Catalogue</Text>
        </View>
        <TouchableOpacity style={styles.headerBtn}>
          <Feather name="sliders" size={20} color="#111827" />
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Feather name="search" size={20} color="#9CA3AF" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products..."
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Feather name="x-circle" size={20} color="#9CA3AF" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color="#0EA5E9" />
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={renderProductCard}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Feather name="package" size={48} color="#D1D5DB" />
              <Text style={styles.emptyStateTitle}>No products found</Text>
              <Text style={styles.emptyStateSub}>Try adjusting your search or add a new product.</Text>
            </View>
          }
        />
      )}

      {/* Floating Action Button */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => handleProductNavigation()}
      >
        <Feather name="plus" size={24} color="#FFF" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  searchContainer: {
    backgroundColor: '#FFF',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 16, color: '#111827' },
  listContent: { padding: 16, paddingBottom: 80 },
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderRadius: 12,
    marginBottom: 12,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  productImage: {
    width: 80,
    height: 80,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
  },
  cardContent: { flex: 1, marginLeft: 12, justifyContent: 'center' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  productName: { fontSize: 16, fontWeight: '600', color: '#1F2937', flex: 1, marginRight: 8 },
  inactiveBadge: { backgroundColor: '#F3F4F6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  inactiveText: { fontSize: 10, color: '#6B7280', fontWeight: '500' },
  productPrice: { fontSize: 15, fontWeight: '700', color: '#0EA5E9', marginTop: 4, marginBottom: 8 },
  stockRow: { flexDirection: 'row', alignItems: 'center' },
  stockBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  stockBadge_good: { backgroundColor: '#D1FAE5' },
  stockBadge_low: { backgroundColor: '#FEF3C7' },
  stockBadge_out: { backgroundColor: '#FEE2E2' },
  stockDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  stockDot_good: { backgroundColor: '#10B981' },
  stockDot_low: { backgroundColor: '#F59E0B' },
  stockDot_out: { backgroundColor: '#EF4444' },
  stockText: { fontSize: 12, fontWeight: '600' },
  stockText_good: { color: '#059669' },
  stockText_low: { color: '#D97706' },
  stockText_out: { color: '#DC2626' },
  stockEditContainer: { flexDirection: 'row', alignItems: 'center' },
  stockInput: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, width: 60, textAlign: 'center', fontSize: 13 },
  saveStockBtn: { backgroundColor: '#10B981', padding: 6, borderRadius: 6, marginLeft: 8 },
  cancelStockBtn: { backgroundColor: '#F3F4F6', padding: 6, borderRadius: 6, marginLeft: 4, borderWidth: 1, borderColor: '#D1D5DB' },
  emptyState: { alignItems: 'center', marginTop: 60 },
  emptyStateTitle: { fontSize: 18, fontWeight: '600', color: '#374151', marginTop: 16 },
  emptyStateSub: { fontSize: 14, color: '#6B7280', marginTop: 4 },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#0EA5E9',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0EA5E9',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
});
