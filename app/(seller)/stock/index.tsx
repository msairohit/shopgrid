import { Feather, Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../store/authStore';

type Product = {
  id: string;
  name: string;
  stock: number;
  expiry_date?: string;
};

export default function StockManagement() {
  const router = useRouter();
  const { tenant } = useAuthStore();
  const { filter } = useLocalSearchParams<{ filter?: string }>();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'low' | 'expiring'>(
    filter === 'expiring' ? 'expiring' : filter === 'low' ? 'low' : 'all'
  );

  // Sync activeTab with filter param
  useEffect(() => {
    if (filter === 'low') {
      setActiveTab('low');
    } else if (filter === 'expiring') {
      setActiveTab('expiring');
    } else if (filter === 'all') {
      setActiveTab('all');
    }
  }, [filter]);

  // Basic inline edit states
  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [editStockValue, setEditStockValue] = useState<string>('');

  const alertLevel = 10; // Global fallback alert level for mock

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
      
      // Fetch products and their expiry dates from both medicine and supermarket details
      const { data, error } = await supabase
        .from('products')
        .select(`
          id, 
          name, 
          stock,
          medicine_details(expiry_date),
          supermarket_details(expiry_date)
        `)
        .eq('tenant_id', tenantId)
        .order('name');

      if (error) throw error;

      const processed = (data || []).map(p => {
        // Handle both array and single object returns from Supabase joins
        const medExpiry = Array.isArray(p.medicine_details) ? p.medicine_details[0]?.expiry_date : p.medicine_details?.expiry_date;
        const shopExpiry = Array.isArray(p.supermarket_details) ? p.supermarket_details[0]?.expiry_date : p.supermarket_details?.expiry_date;
        
        return {
          id: p.id,
          name: p.name,
          stock: p.stock,
          expiry_date: medExpiry || shopExpiry
        };
      });

      setProducts(processed);
    } catch (e) {
      console.error('Error fetching stock:', e);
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

  const isExpiringSoon = (expiryDate?: string) => {
    if (!expiryDate) return false;
    const expiry = new Date(expiryDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Check from start of today
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(today.getDate() + 30);
    
    // Show anything that is either already expired or expiring in the next 30 days
    return expiry <= thirtyDaysFromNow;
  };

  // Filter products locally
  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    if (activeTab === 'low') return matchesSearch && p.stock < alertLevel;
    if (activeTab === 'expiring') return matchesSearch && isExpiringSoon(p.expiry_date);
    return matchesSearch;
  });

  const renderStockItem = ({ item }: { item: Product }) => {
    const stockStatus = item.stock === 0 ? 'out' : item.stock < alertLevel ? 'low' : 'good';
    const expiring = isExpiringSoon(item.expiry_date);

    return (
      <View style={styles.card}>
        <View style={styles.cardInfo}>
          <Text style={styles.productName} numberOfLines={1}>{item.name}</Text>
          {item.expiry_date ? (
            <View style={styles.dateRow}>
              <Feather name="calendar" size={12} color={expiring ? '#EF4444' : '#6B7280'} />
              <Text style={[styles.stockHint, expiring && { color: '#EF4444', fontWeight: '600' }]}>
                Expires: {new Date(item.expiry_date).toLocaleDateString()}
              </Text>
            </View>
          ) : (
            <Text style={styles.stockHint}>Minimum Alert Level: {alertLevel}</Text>
          )}
        </View>

        <View style={styles.stockControl}>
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
              <Text style={[styles.stockText, styles[`stockText_${stockStatus}`]]}>
                {item.stock} in stock
              </Text>
              <Feather name="edit-2" size={12} color={stockStatus === 'out' ? '#DC2626' : stockStatus === 'low' ? '#D97706' : '#059669'} style={{ marginLeft: 6 }} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>Stock Management</Text>
        </View>
        <View style={styles.headerBtn} />
      </View>

      {/* Tabs */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'all' && styles.tabBtnActive]}
          onPress={() => setActiveTab('all')}
        >
          <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>All Items</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'low' && styles.tabBtnActive]}
          onPress={() => setActiveTab('low')}
        >
          <Text style={[styles.tabText, activeTab === 'low' && styles.tabTextActive]}>Low Stock</Text>
          {products.filter(p => p.stock < alertLevel).length > 0 && (
            <View style={styles.badgeAlert}>
              <Text style={styles.badgeAlertText}>{products.filter(p => p.stock < alertLevel).length}</Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'expiring' && styles.tabBtnActive]}
          onPress={() => setActiveTab('expiring')}
        >
          <Text style={[styles.tabText, activeTab === 'expiring' && styles.tabTextActive]}>Expiring</Text>
          {products.filter(p => isExpiringSoon(p.expiry_date)).length > 0 && (
            <View style={[styles.badgeAlert, { backgroundColor: '#F97316' }]}>
              <Text style={styles.badgeAlertText}>{products.filter(p => isExpiringSoon(p.expiry_date)).length}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Feather name="search" size={20} color="#9CA3AF" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products by name..."
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color="#0EA5E9" />
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={renderStockItem}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Feather name="folder-minus" size={48} color="#D1D5DB" />
              <Text style={styles.emptyStateTitle}>
                {activeTab === 'low' ? 'No Low Stock Items!' : activeTab === 'expiring' ? 'No Expiring Items!' : 'No items found'}
              </Text>
              <Text style={styles.emptyStateSub}>
                {activeTab === 'low' ? 'All your products are sufficiently stocked.' : activeTab === 'expiring' ? 'All your products have safe expiry dates.' : 'Try adjusting your search.'}
              </Text>
            </View>
          }
        />
      )}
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
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: { borderBottomColor: '#0EA5E9' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  tabTextActive: { color: '#0EA5E9' },
  badgeAlert: {
    backgroundColor: '#EF4444',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 4,
  },
  badgeAlertText: { fontSize: 10, color: '#FFF', fontWeight: 'bold' },
  searchContainer: { backgroundColor: '#FFF', paddingHorizontal: 16, paddingVertical: 12 },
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
  searchInput: { flex: 1, marginLeft: 8, fontSize: 15, color: '#111827' },
  listContent: { padding: 16, paddingBottom: 40 },
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  cardInfo: { flex: 1, paddingRight: 10 },
  productName: { fontSize: 16, fontWeight: '600', color: '#1F2937', marginBottom: 4 },
  stockHint: { fontSize: 12, color: '#6B7280' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stockControl: { alignItems: 'flex-end' },
  stockBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  stockBadge_good: { backgroundColor: '#D1FAE5' },
  stockBadge_low: { backgroundColor: '#FEF3C7' },
  stockBadge_out: { backgroundColor: '#FEE2E2' },
  stockText: { fontSize: 13, fontWeight: '600' },
  stockText_good: { color: '#059669' },
  stockText_low: { color: '#D97706' },
  stockText_out: { color: '#DC2626' },
  stockEditContainer: { flexDirection: 'row', alignItems: 'center' },
  stockInput: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6, width: 60, textAlign: 'center', fontSize: 14, backgroundColor: '#FFF' },
  saveStockBtn: { backgroundColor: '#10B981', padding: 8, borderRadius: 6, marginLeft: 8 },
  cancelStockBtn: { backgroundColor: '#F3F4F6', padding: 8, borderRadius: 6, marginLeft: 4, borderWidth: 1, borderColor: '#D1D5DB' },
  emptyState: { alignItems: 'center', marginTop: 60 },
  emptyStateTitle: { fontSize: 18, fontWeight: '600', color: '#374151', marginTop: 16 },
  emptyStateSub: { fontSize: 14, color: '#6B7280', marginTop: 4, textAlign: 'center', paddingHorizontal: 20 },
});
