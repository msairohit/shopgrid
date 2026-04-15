import { Feather, Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../store/authStore';

interface DashboardStats {
  todaySales: number;
  pendingOrders: number;
  lowStockItems: number;
  totalProducts: number;
}

interface LowStockItem {
  id: string;
  name: string;
  stock: number;
  alert_level: number;
}

interface RecentOrder {
  id: string;
  total: number;
  created_at: string;
  status: string;
}

export default function SellerDashboard() {
  const router = useRouter();
  const { tenant, user, tenantCategory } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats>({
    todaySales: 0,
    pendingOrders: 0,
    lowStockItems: 0,
    totalProducts: 0,
  });
  const [lowStockItems, setLowStockItems] = useState<LowStockItem[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [syncStatus, setSyncStatus] = useState<'online' | 'offline' | 'syncing'>('online');

  useFocusEffect(
    useCallback(() => {
      fetchDashboardData();
    }, [tenant, user])
  );

  const fetchDashboardData = async () => {
    if (!tenant?.id || !user?.id) {
      console.log('Missing tenant or user data');
      return;
    }
    const tenantId = String(tenant.id);
    const sellerId = String(user.id);

    setLoading(true);
    try {
      // 1. Fetch total products and low stock count for THIS SELLER
      const { data: products, error: productsError } = await supabase
        .from('products')
        .select('id, name, stock')
        .eq('tenant_id', tenantId)
        .eq('seller_id', sellerId);

      if (productsError) {
        console.error('Products query error:', productsError);
      }

      if (products) {
        const totalProducts = products.length;
        const lowStock = products.filter(p => p.stock < 10);
        setStats(prev => ({ ...prev, totalProducts, lowStockItems: lowStock.length }));
        setLowStockItems(lowStock.map(p => ({ ...p, alert_level: 10 })).slice(0, 5));
      }

      // 2. Fetch pending orders for THIS SELLER
      // Join order_items and products to ensure we only count orders containing this seller's items
      const { data: pOrders, error: oErr } = await supabase
        .from('orders')
        .select(`
          id,
          order_items!inner(
            products!inner(seller_id)
          )
        `)
        .eq('tenant_id', tenantId)
        .eq('order_items.products.seller_id', sellerId)
        .in('status', ['Placed', 'Packed', 'Shipped', 'Out for Delivery']);

      if (oErr) {
        console.error('Orders query error:', oErr);
      }

      if (pOrders) {
        const uniqueOrderCount = new Set(pOrders.map(o => o.id)).size;
        setStats(prev => ({ ...prev, pendingOrders: uniqueOrderCount }));
      }

      // 3. Fetch today's sales specifically for THIS SELLER'S products
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const { data: sItems, error: sErr } = await supabase
        .from('order_items')
        .select(`
          price_at_purchase,
          quantity,
          orders!inner(created_at, status, total, subtotal),
          products!inner(seller_id)
        `)
        .eq('products.seller_id', sellerId)
        .gte('orders.created_at', today.toISOString())
        .neq('orders.status', 'cancelled');

      if (sErr) {
        console.error('Today sales query error:', sErr);
      }

      const { data: recent, error: recentErr } = await supabase
        .from('orders')
        .select(`
          id, total, subtotal, discount_amount, created_at, status,
          order_items!inner(products!inner(seller_id))
        `)
        .eq('tenant_id', tenantId)
        .eq('order_items.products.seller_id', sellerId)
        .order('created_at', { ascending: false })
        .limit(5);

      if (recentErr) {
        console.error('Recent orders query error:', recentErr);
      }

      if (sItems) {
        // Calculate proportional sales accounting for order-level discounts
        const todaySales = sItems.reduce((sum, item) => {
          const order = item.orders as any;
          const lineTotal = item.price_at_purchase * item.quantity;
          
          // Apply order-level discount ratio if available
          const ratio = (order.subtotal && order.subtotal > 0) 
            ? (order.total / order.subtotal) 
            : 1;
            
          return sum + (lineTotal * ratio);
        }, 0);
        
        setStats(prev => ({ ...prev, todaySales }));
      }

      if (recent) {
        setRecentOrders(recent);
      }

    } catch (e) {
      console.error('Error fetching dashboard data:', e);
    } finally {
      setLoading(false);
    }
  };

  const getSyncStatusUI = () => {
    switch (syncStatus) {
      case 'online':
        return (
          <View style={[styles.syncBanner, { backgroundColor: '#def7ec' }]}>
            <View style={styles.syncStatusLeft}>
              <View style={[styles.statusDot, { backgroundColor: '#059669' }]} />
              <Text style={[styles.syncText, { color: '#059669' }]}>Online - Active</Text>
            </View>
            <Feather name="wifi" size={16} color="#059669" />
          </View>
        );
      case 'offline':
        return (
          <View style={[styles.syncBanner, { backgroundColor: '#fefad5' }]}>
            <View style={styles.syncStatusLeft}>
              <View style={[styles.statusDot, { backgroundColor: '#d97706' }]} />
              <Text style={[styles.syncText, { color: '#d97706' }]}>Offline - 0 pending changes</Text>
            </View>
            <Feather name="wifi-off" size={16} color="#d97706" />
          </View>
        );
      case 'syncing':
        return (
          <View style={[styles.syncBanner, { backgroundColor: '#e0f2fe' }]}>
            <View style={styles.syncStatusLeft}>
              <ActivityIndicator size="small" color="#0284c7" />
              <Text style={[styles.syncText, { color: '#0284c7', marginLeft: 8 }]}>Syncing with cloud...</Text>
            </View>
            <Feather name="refresh-cw" size={16} color="#0284c7" />
          </View>
        );
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {/* Placeholder */}
        </View>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>Seller Dashboard</Text>
        </View>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.push('/(seller)/settings')}>
          <MaterialIcons name="account-circle" size={28} color="#0EA5E9" />
        </TouchableOpacity>
      </View>

      {getSyncStatusUI()}

      <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#0EA5E9" />
          </View>
        ) : (
          <>
            {/* Quick Actions */}
            <View style={styles.quickActions}>
              {/* Row 1: Add Product + New Bill */}
              <View style={styles.quickActionsRow}>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#0EA5E9' }]}
                  onPress={() => {
                    let path = '/(seller)/products/medicine-form';
                    if (tenantCategory === 'clothes') path = '/(seller)/products/clothes-form';
                    else if (tenantCategory === 'supermarket') path = '/(seller)/products/supermarket-form';
                    router.push(path as any);
                  }}
                >
                  <Feather name="plus-circle" size={24} color="#FFF" />
                  <Text style={styles.actionText}>Add Product</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#8B5CF6' }]}
                  onPress={() => router.push('/(seller)/billing')}
                >
                  <Ionicons name="receipt-outline" size={24} color="#FFF" />
                  <Text style={styles.actionText}>New Bill (POS)</Text>
                </TouchableOpacity>
              </View>

              {/* Row 2: Reports — full width */}
              <TouchableOpacity
                style={[styles.actionBtnWide, { backgroundColor: '#F59E0B' }]}
                onPress={() => router.push('/(seller)/reports')}
              >
                <Feather name="bar-chart-2" size={22} color="#FFF" />
                <Text style={styles.actionText}>Sales Reports</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.grid}>
              <TouchableOpacity
                style={styles.card}
                onPress={() => router.push('/(seller)/orders?filter=today')}
              >
                <View style={styles.cardIcon}>
                  <MaterialIcons name="currency-rupee" size={24} color="#10B981" />
                </View>
                <Text style={styles.cardLabel}>Today's Sales</Text>
                <Text style={styles.cardValue}>₹{stats.todaySales.toLocaleString()}</Text>
                <Text style={styles.tapHint}>View Today's List</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.card}
                onPress={() => router.push('/(seller)/orders?filter=pending')}
              >
                <View style={[styles.cardIcon, { backgroundColor: '#FEF3C7' }]}>
                  <Feather name="clock" size={24} color="#D97706" />
                </View>
                <Text style={styles.cardLabel}>Pending Orders</Text>
                <Text style={[styles.cardValue, { color: '#D97706' }]}>{stats.pendingOrders}</Text>
                <Text style={styles.tapHint}>Mange Fulfillment</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.card}
                onPress={() => router.push('/(seller)/stock?filter=low')}
              >
                <View style={styles.cardIcon}>
                  <Feather name="alert-triangle" size={24} color="#EF4444" />
                </View>
                <Text style={styles.cardLabel}>Low Stock</Text>
                <Text style={styles.cardValue}>{stats.lowStockItems}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.card}
                onPress={() => router.push('/(seller)/products')}
              >
                <View style={styles.cardIcon}>
                  <Feather name="grid" size={24} color="#3B82F6" />
                </View>
                <Text style={styles.cardLabel}>Total Products</Text>
                <Text style={styles.cardValue}>{stats.totalProducts}</Text>
              </TouchableOpacity>
            </View>

            {/* Low Stock Alerts */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Low Stock Alerts</Text>
              <TouchableOpacity onPress={() => router.push('/(seller)/stock')}>
                <Text style={styles.seeAll}>Manage Stock</Text>
              </TouchableOpacity>
            </View>

            {lowStockItems.length > 0 ? (
              <View style={styles.listContainer}>
                {lowStockItems.map((item, index) => (
                  <View key={item.id} style={[styles.listItem, index === lowStockItems.length - 1 && { borderBottomWidth: 0 }]}>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
                      <Text style={styles.itemSub}>Drops below {item.alert_level}</Text>
                    </View>
                    <View style={[styles.stockBadge, item.stock === 0 ? styles.stockZero : styles.stockLow]}>
                      <Text style={[styles.stockText, item.stock === 0 ? styles.stockTextZero : styles.stockTextLow]}>
                        {item.stock} left
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Feather name="check-circle" size={40} color="#10B981" />
                <Text style={styles.emptyStateText}>All items are adequately stocked!</Text>
              </View>
            )}

            {/* Recent Orders */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recent Orders</Text>
              <TouchableOpacity onPress={() => router.push('/(seller)/orders')}>
                <Text style={styles.seeAll}>View All</Text>
              </TouchableOpacity>
            </View>

            {recentOrders.length > 0 ? (
              <View style={styles.listContainer}>
                {recentOrders.map((order, index) => (
                  <TouchableOpacity
                    key={order.id}
                    style={[styles.listItem, index === recentOrders.length - 1 && { borderBottomWidth: 0 }]}
                    onPress={() => router.push('/(seller)/orders')}
                  >
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName}>Order #{order.id.slice(0, 8).toUpperCase()}</Text>
                      <Text style={styles.itemSub}>{new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {new Date(order.created_at).toLocaleDateString()}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.orderAmount}>₹{order.total.toLocaleString()}</Text>
                      <View style={[styles.statusMiniBadge, { 
                        backgroundColor: order.status === 'completed' || order.status === 'Delivered' ? '#D1FAE5' : 
                                       order.status === 'Placed' ? '#DBEAFE' : 
                                       order.status === 'Out for Delivery' ? '#FFEDD5' : '#FEF3C7' 
                      }]}>
                        <Text style={[styles.statusMiniText, { 
                          color: order.status === 'completed' || order.status === 'Delivered' ? '#059669' : 
                                 order.status === 'Placed' ? '#2563EB' : 
                                 order.status === 'Out for Delivery' ? '#EA580C' : '#D97706' 
                        }]}>{order.status}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Feather name="inbox" size={40} color="#9CA3AF" />
                <Text style={[styles.emptyStateText, { color: '#6B7280' }]}>No recent orders</Text>
              </View>
            )}

            <View style={{ height: 40 }} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  header: {
    height: 56,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerLeft: {
    width: 40,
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
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F0F9FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingInline: 20,
    paddingBlock: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  syncStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  syncText: {
    fontSize: 13,
    fontWeight: '600',
  },
  scrollContent: {
    flex: 1,
    padding: 16,
  },
  loadingContainer: {
    paddingTop: 40,
    alignItems: 'center',
  },
  quickActions: {
    flexDirection: 'column',
    marginBottom: 20,
    gap: 12,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  actionBtnWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  actionText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  card: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  cardLabel: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '500',
    marginBottom: 4,
  },
  cardValue: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingInline: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  seeAll: {
    fontSize: 14,
    color: '#0EA5E9',
    fontWeight: '600',
  },
  listContainer: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    paddingInline: 16,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  listItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBlock: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  itemInfo: {
    flex: 1,
    paddingRight: 12,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 4,
  },
  tapHint: {
    fontSize: 10,
    color: '#9CA3AF',
    marginTop: 4,
    fontWeight: '500',
  },
  orderAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  statusMiniBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  statusMiniText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  itemSub: {
    fontSize: 12,
    color: '#6B7280',
  },
  stockBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  stockLow: {
    backgroundColor: '#FEF3C7',
  },
  stockZero: {
    backgroundColor: '#FEE2E2',
  },
  stockText: {
    fontSize: 12,
    fontWeight: '600',
  },
  stockTextLow: {
    color: '#D97706',
  },
  stockTextZero: {
    color: '#DC2626',
  },
  emptyState: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  emptyStateText: {
    marginTop: 12,
    fontSize: 15,
    fontWeight: '500',
    color: '#10B981',
  },
});
