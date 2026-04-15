import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Modal, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons, Feather } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import ViewShot from 'react-native-view-shot';
import { supabase } from '../../lib/supabase';

interface DashboardStats {
  activeTenants: number;
  totalSellers: number;
  totalCustomers: number;
  ordersToday: number;
}

interface RecentOrder {
  id: string;
  status: string;
  total: number;
  created_at: string;
  tenants: { name: string } | null;
  users: { full_name: string } | null;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats>({
    activeTenants: 0,
    totalSellers: 0,
    totalCustomers: 0,
    ordersToday: 0,
  });
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // For Order Detail Modal
  const [showDetail, setShowDetail] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const receiptRef = useRef<ViewShot>(null);

  const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const fmtFull = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true
    });
  };

  const fetchData = async () => {
    try {
      // Fetch Tenants Count
      const { count: tenantsCount } = await supabase
        .from('tenants')
        .select('*', { count: 'exact', head: true })
        .eq('is_active', true);

      // Fetch Sellers Count
      const { count: sellersCount } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'seller');

      // Fetch Customers Count
      const { count: customersCount } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'customer');

      // Fetch Orders Today Count
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const { count: ordersCount } = await supabase
        .from('orders')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', startOfDay.toISOString());

      setStats({
        activeTenants: tenantsCount || 0,
        totalSellers: sellersCount || 0,
        totalCustomers: customersCount || 0,
        ordersToday: ordersCount || 0,
      });

      // Fetch Recent Activity
      const { data: recentOrdersData, error } = await supabase
        .from('orders')
        .select(`
          id,
          status,
          total,
          created_at,
          tenants ( name ),
          users ( full_name )
        `)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) console.error('Error fetching recent orders:', error);
      else setRecentOrders((recentOrdersData as any) || []);
      
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const fetchOrderDetail = async (order: any) => {
    setLoadingDetail(true);
    setSelectedOrder(order);
    try {
      const { data, error } = await supabase
        .from('order_items')
        .select(`
          quantity,
          price_at_purchase,
          original_price,
          discount_pct,
          products (name)
        `)
        .eq('order_id', order.id);

      if (error) throw error;
      setOrderItems(data || []);
      setShowDetail(true);
    } catch (e: any) {
      Alert.alert('Error', 'Could not load order details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleShareReceipt = async () => {
    try {
      if (!receiptRef.current) return;
      const uri = await (receiptRef.current as any).capture();
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share Bill Receipt' });
      }
    } catch (e: any) {
      Alert.alert('Error', 'Could not share receipt.');
    }
  };

  const NavCard = ({ title, icon, onPress, bgColor }: { title: string, icon: any, onPress: () => void, bgColor: string }) => (
    <TouchableOpacity style={[styles.navCard, { backgroundColor: bgColor }]} onPress={onPress}>
      <Ionicons name={icon} size={28} color="#fff" />
      <Text style={styles.navCardText}>{title}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top']}>
        <View style={styles.header}>
          <View style={styles.titleContainer}>
            <Text style={styles.headerTitle}>Admin Dashboard</Text>
          </View>
          <View style={styles.headerLeft} />
          <TouchableOpacity style={styles.headerBtn} onPress={() => router.push('/(admin)/sellers' as any)}>
            <Ionicons name="settings-outline" size={22} color="#0066FF" />
          </TouchableOpacity>
        </View>

      <ScrollView 
        style={styles.container} 
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Summary Cards Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overview</Text>
          {loading ? (
            <ActivityIndicator size="large" color="#0066FF" style={styles.loader} />
          ) : (
            <View style={styles.statsGrid}>
              <TouchableOpacity style={styles.statCard} onPress={() => router.push('/(admin)/tenants')}>
                <Ionicons name="business" size={24} color="#0066FF" />
                <Text style={styles.statValue}>{stats.activeTenants}</Text>
                <Text style={styles.statLabel}>Active Tenants</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.statCard} onPress={() => router.push('/(admin)/sellers')}>
                <Ionicons name="people" size={24} color="#00C853" />
                <Text style={styles.statValue}>{stats.totalSellers}</Text>
                <Text style={styles.statLabel}>Total Sellers</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.statCard} onPress={() => router.push('/(admin)/customers')}>
                <Ionicons name="person-outline" size={24} color="#FF9100" />
                <Text style={styles.statValue}>{stats.totalCustomers}</Text>
                <Text style={styles.statLabel}>Total Customers</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.statCard} onPress={() => router.push('/(admin)/orders')}>
                <Ionicons name="cart" size={24} color="#AA00FF" />
                <Text style={styles.statValue}>{stats.ordersToday}</Text>
                <Text style={styles.statLabel}>Orders Today</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Quick Navigation */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Links</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.navScroll}>
            <NavCard title="Tenants" icon="business" bgColor="#0066FF" onPress={() => router.push('/(admin)/tenants')} />
            <NavCard title="Sellers" icon="people" bgColor="#00C853" onPress={() => router.push('/(admin)/sellers')} />
            <NavCard title="Customers" icon="people-outline" bgColor="#FF9100" onPress={() => router.push('/(admin)/customers')} />
            <NavCard title="Orders" icon="cart" bgColor="#AA00FF" onPress={() => router.push('/(admin)/orders')} />
            <NavCard title="Agents" icon="speedometer" bgColor="#10B981" onPress={() => router.push('/(admin)/delivery-agents' as any)} />
            <NavCard title="Features" icon="flag" bgColor="#FF3D00" onPress={() => router.push('/(admin)/feature-flags')} />
            <NavCard title="Promos" icon="pricetag" bgColor="#2962FF" onPress={() => router.push('/(admin)/promo-codes')} />
            <NavCard title="Settings" icon="settings" bgColor="#607D8B" onPress={() => router.push('/(admin)/settings')} />
          </ScrollView>
        </View>

        {/* Recent Activity */}
        <View style={[styles.section, styles.lastSection]}>
          <Text style={styles.sectionTitle}>Recent Orders (All Tenants)</Text>
          {loading ? (
            <ActivityIndicator size="large" color="#0066FF" style={styles.loader} />
          ) : recentOrders.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="receipt-outline" size={48} color="#ccc" />
              <Text style={styles.emptyStateText}>No recent orders</Text>
            </View>
          ) : (
            recentOrders.map((order, index) => (
              <TouchableOpacity 
                key={order.id || index.toString()} 
                style={styles.activityCard}
                onPress={() => fetchOrderDetail(order)}
              >
                <View style={styles.activityHeader}>
                  <Text style={styles.orderTenant}>{order.tenants?.name || 'Unknown Tenant'}</Text>
                  <Text style={styles.orderTotal}>₹{fmt(order.total)}</Text>
                </View>
                <View style={styles.activityBody}>
                  <Text style={styles.orderCustomer}>{order.users?.full_name || 'Anonymous'}</Text>
                  <View style={styles.statusBadge}>
                    <Text style={styles.statusText}>{order.status}</Text>
                  </View>
                </View>
                <Text style={styles.orderDate}>
                  {fmtFull(order.created_at)}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </View>
      </ScrollView>

      {/* Order Detail Modal */}
      <Modal visible={showDetail} animationType="slide" transparent>
        <View style={modalStyles.overlay}>
          <View style={modalStyles.receiptContainer}>
            <View style={modalStyles.receiptHeader}>
              <TouchableOpacity style={modalStyles.receiptClose} onPress={() => setShowDetail(false)}>
                <Feather name="x" size={24} color="#6B7280" />
              </TouchableOpacity>
              <Text style={modalStyles.receiptTitle}>Order Receipt</Text>
            </View>

            <ScrollView contentContainerStyle={{ padding: 20 }}>
              <ViewShot ref={receiptRef} options={{ format: 'png', quality: 1.0 }} style={modalStyles.receiptCapture}>
                <View style={modalStyles.receiptInner}>
                  <View style={{ alignItems: 'center', marginBottom: 20 }}>
                    <Feather name="shopping-bag" size={32} color="#0066FF" />
                    <Text style={{ fontSize: 18, fontWeight: '800', marginTop: 8 }}>ShopGrid Admin</Text>
                    <Text style={{ fontSize: 12, color: '#6B7280' }}>Order #{selectedOrder?.id?.slice(0, 8).toUpperCase()}</Text>
                    <Text style={{ fontSize: 11, color: '#9CA3AF' }}>{selectedOrder ? fmtFull(selectedOrder.created_at) : ''}</Text>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#0066FF', marginTop: 4 }}>
                      Tenant: {selectedOrder?.tenants?.name || 'Unknown'}
                    </Text>
                  </View>

                  <View style={modalStyles.itemsSection}>
                    <Text style={modalStyles.sectionTitle}>ITEMS</Text>
                    {orderItems.map((item, i) => {
                      const discPct = item.discount_pct || 0;
                      return (
                        <View key={i} style={modalStyles.itemRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={modalStyles.itemName}>{item.products?.name}</Text>
                            <Text style={modalStyles.itemQty}>
                              {item.quantity} x ₹{fmt(item.price_at_purchase)}
                              {discPct > 0 && <Text style={{ color: '#EF4444' }}> (-{discPct}%)</Text>}
                            </Text>
                          </View>
                          <Text style={modalStyles.itemTotal}>₹{fmt(item.quantity * item.price_at_purchase)}</Text>
                        </View>
                      );
                    })}
                  </View>

                  <View style={modalStyles.totalRow}>
                    <Text style={modalStyles.totalLabelText}>TOTAL PAID</Text>
                    <Text style={modalStyles.totalValueText}>₹{selectedOrder ? fmt(selectedOrder.total) : '0'}</Text>
                  </View>

                  <Text style={modalStyles.footerNote}>Platform Administrative View</Text>
                </View>
              </ViewShot>

              <TouchableOpacity style={modalStyles.shareBtn} onPress={handleShareReceipt}>
                <Feather name="share-2" size={18} color="#FFF" style={{ marginRight: 8 }} />
                <Text style={modalStyles.shareBtnText}>Share Bill</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {loadingDetail && (
        <View style={modalStyles.loaderOverlay}><ActivityIndicator size="large" color="#FFF" /></View>
      )}
      </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F9FC',
  },
  header: {
    height: 56,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#EDF2F7',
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
    color: '#1A202C',
    letterSpacing: 0.3,
  },
  headerBtn: {
    width: 40,
    height: 40,
    backgroundColor: '#EBF4FF',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loader: {
    marginVertical: 40,
  },
  section: {
    marginTop: 20,
    paddingHorizontal: 16,
  },
  lastSection: {
    marginBottom: 40,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2D3748',
    marginBottom: 12,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statCard: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    alignItems: 'flex-start',
  },
  statValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#1A202C',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 13,
    color: '#718096',
    fontWeight: '500',
    marginTop: 4,
  },
  navScroll: {
    paddingRight: 16,
    paddingBottom: 8,
  },
  navCard: {
    width: 100,
    height: 100,
    borderRadius: 16,
    padding: 16,
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  navCardText: {
    color: '#fff',
    fontWeight: '600',
    marginTop: 8,
    fontSize: 13,
    textAlign: 'center',
  },
  emptyState: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 40,
    alignItems: 'center',
  },
  emptyStateText: {
    marginTop: 12,
    color: '#A0AEC0',
    fontSize: 15,
  },
  activityCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  activityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  orderTenant: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2D3748',
  },
  orderTotal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0066FF',
  },
  activityBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  orderCustomer: {
    fontSize: 14,
    color: '#4A5568',
  },
  statusBadge: {
    backgroundColor: '#EDF2F7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4A5568',
  },
  orderDate: {
    fontSize: 12,
    color: '#A0AEC0',
  },
});

const modalStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  receiptContainer: { backgroundColor: '#F3F4F6', borderTopLeftRadius: 24, borderTopRightRadius: 24, height: '85%' },
  receiptHeader: { flexDirection: 'row', alignItems: 'center', padding: 20, backgroundColor: '#FFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  receiptClose: { padding: 4, marginRight: 12 },
  receiptTitle: { fontSize: 18, fontWeight: '700' },
  receiptCapture: { backgroundColor: '#FFF', borderRadius: 12, overflow: 'hidden' },
  receiptInner: { padding: 20 },
  itemsSection: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#E5E7EB', borderStyle: 'dashed', paddingVertical: 15, marginBottom: 15 },
  sectionTitle: { fontSize: 12, fontWeight: '800', color: '#9CA3AF', letterSpacing: 1, marginBottom: 12 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  itemName: { fontSize: 14, color: '#1F2937', fontWeight: '500' },
  itemQty: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  itemTotal: { fontSize: 14, fontWeight: '600', color: '#111827' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 5 },
  totalLabelText: { fontSize: 16, fontWeight: '800', color: '#111827' },
  totalValueText: { fontSize: 20, fontWeight: '800', color: '#0066FF' },
  footerNote: { textAlign: 'center', fontSize: 12, color: '#9CA3AF', marginTop: 30 },
  shareBtn: { backgroundColor: '#0066FF', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 16, borderRadius: 14, marginTop: 20 },
  shareBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  loaderOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
});
