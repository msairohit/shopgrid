import { Feather, Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState, useMemo, useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  RefreshControl,
  Dimensions,
  Pressable
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { 
  FadeInDown, 
  FadeInRight, 
  Layout, 
  ZoomIn,
  useAnimatedStyle,
  withSpring,
  withTiming
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useProductStore, Product } from '@/store/productStore';

const { width } = Dimensions.get('window');

type FilterType = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'expiring' | 'hidden';

export default function ProductCatalogue() {
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string }>();
  const { tenant, user, tenantCategory } = useAuthStore();
  const { products, loading, fetchProducts, lastFetched } = useProductStore();

  const [refreshing, setRefreshing] = useState(false);
  const [internalLoading, setInternalLoading] = useState(!lastFetched);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>((params.filter as FilterType) || 'all');
  
  // Quick stock edit state
  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [editStockValue, setEditStockValue] = useState<string>('');

  useEffect(() => {
    if (params.filter) {
      setActiveFilter(params.filter as FilterType);
    }
  }, [params.filter]);

  const handleProductNavigation = (id?: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    let path = '/(seller)/products/medicine-form';
    if (tenantCategory === 'clothes') {
      path = '/(seller)/products/clothes-form';
    } else if (tenantCategory === 'supermarket') {
      path = '/(seller)/products/supermarket-form';
    }

    router.push((id ? `${path}?id=${id}` : path) as any);
  };

  useFocusEffect(
    useCallback(() => {
      fetchProductsData();
    }, [tenant])
  );

  const fetchProductsData = async (isManual = false) => {
    if (!tenant?.id) return;
    if (isManual) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setRefreshing(true);
    }
    await fetchProducts(String(tenant.id), 100, 0, String(user?.id));
    setRefreshing(false);
    setInternalLoading(false);
  };

  const handleUpdateStock = async (productId: string) => {
    const newStock = parseInt(editStockValue, 10);
    if (isNaN(newStock) || newStock < 0) {
      Alert.alert('Invalid', 'Please enter a valid stock quantity.');
      return;
    }

    // Store current state for rollback if needed
    const oldStock = products.find(p => p.id === productId)?.stock;

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      
      // OPTIMISTIC UPDATE: Update local store immediately for instant feedback
      useProductStore.setState((state) => ({
        products: state.products.map(p => 
          p.id === productId ? { ...p, stock: newStock } : p
        )
      }));
      setEditingStockId(null);

      const { error } = await supabase
        .from('products')
        .update({ stock: newStock })
        .eq('id', productId);

      if (error) throw error;
      
      // Sync with server in background
      fetchProductsData();
    } catch (e: any) {
      // Rollback on error
      if (oldStock !== undefined) {
        useProductStore.setState((state) => ({
          products: state.products.map(p => 
            p.id === productId ? { ...p, stock: oldStock } : p
          )
        }));
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Error', e.message);
    }
  };

  const startStockEdit = (product: Product) => {
    Haptics.selectionAsync();
    setEditStockValue(product.stock.toString());
    setEditingStockId(product.id);
  };

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
      const alertLevel = 10;
      
      let matchesFilter = true;
      if (activeFilter === 'in_stock') matchesFilter = p.stock > alertLevel;
      if (activeFilter === 'low_stock') matchesFilter = p.stock > 0 && p.stock <= alertLevel;
      if (activeFilter === 'out_of_stock') matchesFilter = p.stock === 0;
      if (activeFilter === 'expiring') {
        if (!p.expiry_date) matchesFilter = false;
        else {
          const expiryDate = new Date(p.expiry_date);
          const thirtyDaysFromNow = new Date();
          thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
          matchesFilter = expiryDate <= thirtyDaysFromNow && expiryDate >= new Date();
        }
      }
      if (activeFilter === 'hidden') matchesFilter = !p.is_active;

      return matchesSearch && matchesFilter;
    });
  }, [products, searchQuery, activeFilter]);

  const FilterChip = ({ type, label, icon }: { type: FilterType, label: string, icon: string }) => {
    const isActive = activeFilter === type;
    return (
      <TouchableOpacity
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setActiveFilter(type);
        }}
        style={[styles.filterChip, isActive && styles.filterChipActive]}
      >
        <Feather 
          name={icon as any} 
          size={14} 
          color={isActive ? '#FFF' : '#6B7280'} 
          style={{ marginRight: 6 }} 
        />
        <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderProductCard = ({ item, index }: { item: Product, index: number }) => {
    const alertLevel = 10;
    const stockStatus = item.stock === 0 ? 'out' : item.stock < alertLevel ? 'low' : 'good';
    const isEditing = editingStockId === item.id;

    return (
      <Animated.View 
        entering={FadeInDown.delay(index * 50).springify()}
        layout={Layout.springify()}
      >
        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.7}
          onPress={() => handleProductNavigation(item.id)}
        >
          <View style={styles.cardImageContainer}>
            <Image
              source={item.images && item.images.length > 0 ? { uri: item.images[0] } : require('../../../assets/images/react-logo.png')}
              style={styles.productImage}
              resizeMode="cover"
            />
            {!item.is_active && (
              <View style={styles.hiddenOverlay}>
                <Feather name="eye-off" size={16} color="#FFF" />
              </View>
            )}
          </View>

          <View style={styles.cardContent}>
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.productName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.productCategory}>{tenantCategory?.toUpperCase()}</Text>
              </View>
              <Text style={styles.productPrice}>₹{item.price.toFixed(2)}</Text>
            </View>

            <View style={styles.cardFooter}>
              {isEditing ? (
                <Animated.View 
                  entering={ZoomIn}
                  style={styles.stockEditContainer}
                >
                  <TextInput
                    style={styles.stockInput}
                    keyboardType="numeric"
                    value={editStockValue}
                    onChangeText={setEditStockValue}
                    autoFocus
                    placeholder="Qty"
                  />
                  <TouchableOpacity 
                    style={styles.saveStockBtn} 
                    onPress={() => handleUpdateStock(item.id)}
                  >
                    <Feather name="check" size={18} color="#FFF" />
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={styles.cancelStockBtn} 
                    onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setEditingStockId(null);
                    }}
                  >
                    <Feather name="x" size={18} color="#EF4444" />
                  </TouchableOpacity>
                </Animated.View>
              ) : (
                <Pressable 
                  style={[styles.stockBadge, styles[`stockBadge_${stockStatus}`]]} 
                  onPress={() => startStockEdit(item)}
                >
                  <View style={[styles.stockDot, styles[`stockDot_${stockStatus}`]]} />
                  <Text style={[styles.stockText, styles[`stockText_${stockStatus}`]]}>
                    {item.stock} in stock
                  </Text>
                  <Feather 
                    name="edit-3" 
                    size={12} 
                    color={stockStatus === 'out' ? '#DC2626' : stockStatus === 'low' ? '#D97706' : '#059669'} 
                    style={{ marginLeft: 6 }} 
                  />
                </Pressable>
              )}
              
              <TouchableOpacity 
                style={styles.detailsBtn}
                onPress={() => handleProductNavigation(item.id)}
              >
                <Feather name="chevron-right" size={20} color="#9CA3AF" />
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Inventory</Text>
          <Text style={styles.headerSubtitle}>{products.length} Products Found</Text>
        </View>
        <TouchableOpacity 
          style={styles.addBtn}
          onPress={() => handleProductNavigation()}
        >
          <Feather name="plus" size={24} color="#0EA5E9" />
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Feather name="search" size={18} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={20} color="#D1D5DB" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.filtersWrapper}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={[
            { type: 'all', label: 'All', icon: 'grid' },
            { type: 'in_stock', label: 'In Stock', icon: 'check-circle' },
            { type: 'low_stock', label: 'Low Stock', icon: 'alert-triangle' },
            { type: 'out_of_stock', label: 'Out of Stock', icon: 'slash' },
            { type: 'expiring', label: 'Expiring', icon: 'calendar' },
            { type: 'hidden', label: 'Hidden', icon: 'eye-off' },
          ]}
          keyExtractor={item => item.type}
          contentContainerStyle={styles.filtersContent}
          renderItem={({ item }) => (
            <FilterChip 
              type={item.type as FilterType} 
              label={item.label} 
              icon={item.icon} 
            />
          )}
        />
      </View>

      {internalLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0EA5E9" />
          <Text style={styles.loadingText}>Loading products...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={renderProductCard}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl 
                refreshing={refreshing} 
                onRefresh={() => fetchProductsData(true)} 
                tintColor="#0EA5E9" 
                colors={['#0EA5E9']}
            />
          }
          ListEmptyComponent={
            <Animated.View entering={FadeInDown} style={styles.emptyState}>
              <View style={styles.emptyIconContainer}>
                <Feather name="package" size={40} color="#0EA5E9" />
              </View>
              <Text style={styles.emptyStateTitle}>No Products Found</Text>
              <Text style={styles.emptyStateSub}>
                Try adjusting your search or filters to find what you're looking for.
              </Text>
              <TouchableOpacity 
                style={styles.resetBtn} 
                onPress={() => {
                    setSearchQuery('');
                    setActiveFilter('all');
                }}
              >
                <Text style={styles.resetBtnText}>Clear All Filters</Text>
              </TouchableOpacity>
            </Animated.View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    height: 90,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF',
    paddingHorizontal: 20,
    paddingTop: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.8,
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#F0F9FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchContainer: {
    backgroundColor: '#FFF',
    paddingHorizontal: 20,
    paddingBottom: 16,
    paddingTop: 12,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 52,
  },
  searchInput: { 
    flex: 1, 
    marginLeft: 10, 
    fontSize: 16, 
    color: '#1E293B',
    fontWeight: '600',
  },
  filtersWrapper: {
    backgroundColor: '#FFF',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  filtersContent: {
    paddingHorizontal: 20,
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  filterChipActive: {
    backgroundColor: '#0EA5E9',
    borderColor: '#0EA5E9',
  },
  filterChipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  filterChipTextActive: {
    color: '#FFF',
  },
  listContent: { 
    padding: 20, 
    paddingTop: 8,
    paddingBottom: 40 
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderRadius: 20,
    marginBottom: 16,
    padding: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  cardImageContainer: {
    position: 'relative',
  },
  productImage: {
    width: 90,
    height: 90,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  hiddenOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardContent: { 
    flex: 1, 
    marginLeft: 16, 
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  cardHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'flex-start' 
  },
  productName: { 
    fontSize: 17, 
    fontWeight: '700', 
    color: '#1E293B', 
    marginBottom: 2 
  },
  productCategory: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  productPrice: { 
    fontSize: 16, 
    fontWeight: '800', 
    color: '#0EA5E9',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stockBadge: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    paddingHorizontal: 10, 
    paddingVertical: 5, 
    borderRadius: 10 
  },
  stockBadge_good: { backgroundColor: '#F0FDF4' },
  stockBadge_low: { backgroundColor: '#FFFBEB' },
  stockBadge_out: { backgroundColor: '#FEF2F2' },
  stockDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  stockDot_good: { backgroundColor: '#22C55E' },
  stockDot_low: { backgroundColor: '#F59E0B' },
  stockDot_out: { backgroundColor: '#EF4444' },
  stockText: { fontSize: 13, fontWeight: '600' },
  stockText_good: { color: '#166534' },
  stockText_low: { color: '#92400E' },
  stockText_out: { color: '#991B1B' },
  
  stockEditContainer: { 
    flexDirection: 'row', 
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 2,
  },
  stockInput: { 
    backgroundColor: '#FFF',
    borderRadius: 8, 
    height: 38,
    width: 65, 
    textAlign: 'center', 
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 0, // Reset padding to ensure number is centered vertically
  },
  saveStockBtn: { 
    backgroundColor: '#22C55E', 
    width: 32,
    height: 32,
    borderRadius: 8, 
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6 
  },
  cancelStockBtn: { 
    width: 32,
    height: 32,
    borderRadius: 8, 
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 2,
  },
  detailsBtn: {
    padding: 4,
  },
  loadingContainer: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  emptyState: { 
    alignItems: 'center', 
    paddingTop: 60,
    paddingHorizontal: 40,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    backgroundColor: '#F0F9FF',
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyStateTitle: { 
    fontSize: 20, 
    fontWeight: '800', 
    color: '#1E293B', 
    marginBottom: 8 
  },
  emptyStateSub: { 
    fontSize: 15, 
    color: '#64748B', 
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  resetBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#0EA5E9',
    borderRadius: 14,
  },
  resetBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14,
  },
});

