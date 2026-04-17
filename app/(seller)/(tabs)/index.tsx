import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useSellerStore } from '@/store/sellerStore';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Dimensions, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

// These interfaces are now managed in sellerStore.ts

export default function SellerDashboard() {
  const router = useRouter();
  const { tenant, user, tenantCategory } = useAuthStore();
  const { stats, lowStockItems, recentOrders, lastFetched, setDashboardData } = useSellerStore();
  const [loading, setLoading] = useState(!lastFetched); // Only load if no cache
  const [syncStatus, setSyncStatus] = useState<'online' | 'offline' | 'syncing'>('online');
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchDashboardData();
    setRefreshing(false);
  };

  useFocusEffect(
    useCallback(() => {
      fetchDashboardData();
    }, [tenant, user])
  );

  const fetchDashboardData = async () => {
    if (!tenant?.id || !user?.id) return;
    const sellerId = String(user.id);

    // Only show the full screen loader on initial fetch or if no cache exists
    if (!refreshing && !lastFetched) setLoading(true);

    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      // Perform all queries in parallel to eliminate sequential network latency
      const [
        totalRes,
        lowStockCountRes,
        lowStockItemsRes,
        pendingOrdersRes,
        todaySalesItemsRes,
        yesterdaySalesItemsRes,
        recentOrdersRes
      ] = await Promise.all([
        // 1. Total Product Count
        supabase.from('products').select('id', { count: 'exact', head: true }).eq('seller_id', sellerId),

        // 2. Critical Low Stock Count
        supabase.from('products').select('id', { count: 'exact', head: true }).eq('seller_id', sellerId).lt('stock', 10),

        // 3. Low Stock List
        supabase.from('products').select('id, name, stock').eq('seller_id', sellerId).lt('stock', 10).order('stock', { ascending: true }).limit(5),

        // 4. Pending Orders
        supabase.from('orders').select('id, order_items!inner(products!inner(id))').eq('order_items.products.seller_id', sellerId).in('status', ['Placed', 'Packed', 'Shipped', 'Out for Delivery']),

        supabase.from('order_items').select('price_at_purchase, quantity, orders!inner(id, total, subtotal, discount_pct), products!inner(id)').eq('products.seller_id', sellerId).gte('orders.created_at', today.toISOString()).neq('orders.status', 'cancelled'),

        // 5.5 Yesterday's Analytical Sales Data
        supabase.from('order_items').select('price_at_purchase, quantity, orders!inner(id, total, subtotal, discount_pct), products!inner(id)').eq('products.seller_id', sellerId).gte('orders.created_at', yesterday.toISOString()).lt('orders.created_at', today.toISOString()).neq('orders.status', 'cancelled'),

        // 6. Recent Transaction History
        supabase.from('orders').select('id, total, created_at, status, order_items!inner(products!inner(id))').eq('order_items.products.seller_id', sellerId).order('created_at', { ascending: false }).limit(5)
      ]);

      // Batch state updates to minimize re-renders
      const totalProducts = totalRes.count || 0;
      const lowStockItemsCount = lowStockCountRes.count || 0;
      const uniquePendingOrderIds = new Set((pendingOrdersRes.data || []).map(o => o.id));
      const pendingOrdersCount = uniquePendingOrderIds.size;

      const calculateRevenue = (items: any[]) => {
        const uniqueOrders = new Map<string, number>();
        (items || []).forEach(item => {
          const order = item.orders as any;
          if (order && order.id) {
            uniqueOrders.set(order.id, order.total || 0);
          }
        });

        let sum = 0;
        uniqueOrders.forEach(total => { sum += total; });
        return sum;
      };

      const todaySalesValue = calculateRevenue(todaySalesItemsRes.data || []);
      const yesterdaySalesValue = calculateRevenue(yesterdaySalesItemsRes.data || []);

      // Sync to global store
      setDashboardData({
        stats: {
          todaySales: todaySalesValue,
          yesterdaySales: yesterdaySalesValue,
          pendingOrders: pendingOrdersCount,
          lowStockItems: lowStockItemsCount,
          totalProducts: totalProducts,
        },
        lowStockItems: lowStockItemsRes.data ? lowStockItemsRes.data.map(p => ({ ...p, alert_level: 10 })) : [],
        recentOrders: recentOrdersRes.data || []
      });
      setSyncStatus('online');
    } catch (e) {
      console.error('Error fetching dashboard data:', e);
      setSyncStatus('offline');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = (path: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(path as any);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Dynamic Header */}
      <Animated.View entering={FadeInUp.duration(600)} style={styles.header}>
        <View style={styles.userInfo}>
          <View>
            <Text style={styles.welcomeText}>Hello Dealer,</Text>
            <Text style={styles.sellerName}>{user?.full_name || 'Seller Admin'}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.profileBtn} onPress={() => handleAction('/(seller)/profile')}>
          {user?.avatar_url ? (
            <Image
              source={{ uri: user.avatar_url }}
              style={styles.profilePic}
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarLetter}>
                {(user?.full_name || 'S').charAt(0).toUpperCase()}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </Animated.View>

      <ScrollView
        style={styles.scrollArea}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollInner}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#0284c7']}
            tintColor="#0284c7"
          />
        }
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#0284c7" />
          </View>
        ) : (
          <>
            {/* Sales Hero Card */}
            <TouchableOpacity activeOpacity={0.9} onPress={() => handleAction('/(seller)/reports')}>
              <LinearGradient colors={['#0f172a', '#1e293b']} style={styles.heroCard}>
                <View style={styles.heroHeader}>
                  <Text style={styles.heroLabel}>Total Revenue Today</Text>
                  <View style={[styles.statusPill, { backgroundColor: syncStatus === 'online' ? 'rgba(74, 222, 128, 0.1)' : 'rgba(239, 68, 68, 0.1)' }]}>
                    <View style={[styles.dot, { backgroundColor: syncStatus === 'online' ? '#4ade80' : '#ef4444' }]} />
                    <Text style={[styles.pillText, { color: syncStatus === 'online' ? '#4ade80' : '#ef4444' }]}>
                      {syncStatus === 'online' ? 'LIVE' : 'OFFLINE'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.heroValue}>₹{stats.todaySales.toLocaleString()}</Text>
                <View style={styles.heroFooter}>
                  <View style={styles.heroStat}>
                    {stats.todaySales >= stats.yesterdaySales ? (
                      <>
                        <Ionicons name="trending-up" size={16} color="#4ade80" />
                        <Text style={styles.statText}>
                          {stats.yesterdaySales > 0
                            ? `+${(((stats.todaySales - stats.yesterdaySales) / stats.yesterdaySales) * 100).toFixed(0)}%`
                            : stats.todaySales > 0 ? '+100%' : '0%'} from yesterday
                        </Text>
                      </>
                    ) : (
                      <>
                        <Ionicons name="trending-down" size={16} color="#ef4444" />
                        <Text style={[styles.statText, { color: '#ef4444' }]}>
                          -{(((stats.yesterdaySales - stats.todaySales) / stats.yesterdaySales) * 100).toFixed(0)}% from yesterday
                        </Text>
                      </>
                    )}
                  </View>
                  <View style={styles.arrowCircle}>
                    <Ionicons name="arrow-forward" size={16} color="#ffffff" />
                  </View>
                </View>
              </LinearGradient>
            </TouchableOpacity>

            {/* Quick Actions Grid */}
            <View style={styles.actionGrid}>
              <QuickButton
                icon="receipt"
                label="POS Billing"
                color="#3b82f6"
                onPress={() => handleAction('/(seller)/billing')}
              />
              <QuickButton
                icon="add-circle"
                label="Add Product"
                color="#8b5cf6"
                onPress={() => {
                  let path = '/(seller)/products/medicine-form';
                  if (tenantCategory === 'clothes') path = '/(seller)/products/clothes-form';
                  else if (tenantCategory === 'supermarket') path = '/(seller)/products/supermarket-form';
                  handleAction(path);
                }}
              />
              <QuickButton
                icon="bar-chart"
                label="Analytics"
                color="#f59e0b"
                onPress={() => handleAction('/(seller)/reports')}
              />
              <QuickButton
                icon="inventory"
                label="All Products"
                color="#10b981"
                onPress={() => handleAction('/(seller)/products')}
              />
            </View>

            {/* Secondary Stats */}
            <View style={styles.minorGrid}>
              <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.statBox, { borderLeftColor: '#f59e0b' }]}
                onPress={() => handleAction('/(seller)/orders?filter=pending')}
              >
                <Text style={styles.statBoxLabel}>Pending Orders</Text>
                <Text style={[styles.statBoxVal, { color: '#f59e0b' }]}>{stats.pendingOrders}</Text>
                <Text style={styles.statHint}>Need fulfillment</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.statBox, { borderLeftColor: '#ef4444' }]}
                onPress={() => handleAction('/(seller)/products?filter=low_stock')}
              >
                <Text style={styles.statBoxLabel}>Low Stock</Text>
                <Text style={[styles.statBoxVal, { color: '#ef4444' }]}>{stats.lowStockItems}</Text>
                <Text style={styles.statHint}>Refill soon</Text>
              </TouchableOpacity>
            </View>

            {/* Low Stock Watchlist */}
            <SectionHeader title="Low Stock Alert" link="Manage stock" onPress={() => handleAction('/(seller)/products?filter=low_stock')} />
            {lowStockItems.length > 0 ? (
              <View style={styles.whiteCard}>
                {lowStockItems.map((item, idx) => (
                  <View key={item.id} style={[styles.stockItem, idx === lowStockItems.length - 1 && { borderBottomWidth: 0 }]}>
                    <View style={styles.stockInfo}>
                      <Text style={styles.stockItemName}>{item.name}</Text>
                      <Text style={styles.stockLevel}>Standard Level: {item.alert_level}</Text>
                    </View>
                    <View style={[styles.pillBadge, item.stock === 0 ? styles.pillRed : styles.pillAmber]}>
                      <Text style={styles.pillBadgeText}>{item.stock} left</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.successState}>
                <Ionicons name="checkmark-done-circle" size={32} color="#10b981" />
                <Text style={styles.successText}>All stock levels are optimal</Text>
              </View>
            )}

            {/* Recent Business Activity */}
            <SectionHeader title="Recent Business" link="Full History" onPress={() => handleAction('/(seller)/orders')} />
            <View style={styles.whiteCard}>
              {recentOrders.length > 0 ? recentOrders.map((order, idx) => (
                <TouchableOpacity
                  key={order.id}
                  style={[styles.orderEntry, idx === recentOrders.length - 1 && { borderBottomWidth: 0 }]}
                  onPress={() => handleAction('/(seller)/orders')}
                >
                  <View style={styles.orderLead}>
                    <View style={styles.orderIcon}>
                      <Ionicons name="cart" size={18} color="#64748b" />
                    </View>
                    <View>
                      <Text style={styles.orderId}>#{order.id.slice(0, 8).toUpperCase()}</Text>
                      <Text style={styles.orderTime}>{new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {new Date(order.created_at).toLocaleDateString()}</Text>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.orderAmt}>₹{order.total.toLocaleString()}</Text>
                    <View style={[styles.miniStatus, { backgroundColor: '#eff6ff' }]}>
                      <Text style={[styles.miniStatusText, { color: '#2563eb' }]}>{order.status}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              )) : (
                <View style={styles.centerPadding}><Text style={styles.statHint}>No activity today</Text></View>
              )}
            </View>

            <View style={{ height: 100 }} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function QuickButton({ icon, label, color, onPress }: any) {
  return (
    <TouchableOpacity style={styles.quickBtn} onPress={onPress}>
      <View style={[styles.quickIcon, { backgroundColor: `${color}15` }]}>
        <MaterialIcons name={icon} size={28} color={color} />
      </View>
      <Text style={styles.quickLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function SectionHeader({ title, link, onPress }: any) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <TouchableOpacity 
        onPress={onPress}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Text style={styles.sectionLink}>{link}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fcfcfd' },
  header: {
    height: 80, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9'
  },
  userInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarWrap: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#f8fafc', justifyContent: 'center', alignItems: 'center' },
  welcomeText: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  sellerName: { fontSize: 17, fontWeight: '900', color: '#0f172a' },
  profileBtn: { width: 44, height: 44, borderRadius: 22, overflow: 'hidden', backgroundColor: '#f8fafc', justifyContent: 'center', alignItems: 'center', borderVertical: 1, borderColor: '#f1f5f9' },
  profilePic: { width: '100%', height: '100%', resizeMode: 'cover' },
  avatarPlaceholder: { width: '100%', height: '100%', backgroundColor: '#0284c7', justifyContent: 'center', alignItems: 'center' },
  avatarLetter: { color: '#fff', fontSize: 18, fontWeight: '800' },
  scrollArea: { flex: 1 },
  scrollInner: { padding: 20 },
  center: { paddingVertical: 40, alignItems: 'center' },
  heroCard: { width: '100%', height: 190, borderRadius: 32, padding: 28, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  heroHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  heroLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '700' },
  statusPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#4ade80' },
  pillText: { color: '#ffffff', fontSize: 10, fontWeight: '900' },
  heroValue: { color: '#ffffff', fontSize: 40, fontWeight: '900', marginBottom: 20 },
  heroFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroStat: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statText: { color: '#4ade80', fontSize: 13, fontWeight: '800' },
  arrowCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center' },
  actionGrid: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 32, marginBottom: 24 },
  quickBtn: { alignItems: 'center', gap: 10, width: (width - 40) / 4.5 },
  quickIcon: { width: 56, height: 56, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  quickLabel: { fontSize: 11, fontWeight: '800', color: '#475569', textAlign: 'center' },
  minorGrid: { flexDirection: 'row', gap: 16, marginBottom: 32 },
  statBox: { flex: 1, backgroundColor: '#fff', padding: 16, borderRadius: 20, borderLeftWidth: 4, shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 10, elevation: 1 },
  statBoxLabel: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  statBoxVal: { fontSize: 24, fontWeight: '900', marginVertical: 4 },
  statHint: { fontSize: 11, color: '#94a3b8', fontWeight: '600' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '900', color: '#0f172a' },
  sectionLink: { fontSize: 13, color: '#3b82f6', fontWeight: '800' },
  whiteCard: { backgroundColor: '#fff', borderRadius: 24, paddingHorizontal: 16, shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 10, elevation: 1 },
  stockItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  stockInfo: { flex: 1 },
  stockItemName: { fontSize: 15, fontWeight: '800', color: '#1e293b' },
  stockLevel: { fontSize: 12, color: '#94a3b8', marginTop: 2, fontWeight: '600' },
  pillBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  pillAmber: { backgroundColor: '#fffbeb' },
  pillRed: { backgroundColor: '#fef2f2' },
  pillBadgeText: { fontSize: 12, fontWeight: '900', color: '#92400e' },
  orderEntry: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  orderLead: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  orderIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#f8fafc', justifyContent: 'center', alignItems: 'center' },
  orderId: { fontSize: 15, fontWeight: '800', color: '#111827' },
  orderTime: { fontSize: 11, color: '#94a3b8', marginTop: 2, fontWeight: '700' },
  orderAmt: { fontSize: 16, fontWeight: '900', color: '#0f172a' },
  miniStatus: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginTop: 4 },
  miniStatusText: { fontSize: 9, fontWeight: '900', textTransform: 'uppercase' },
  successState: { height: 120, justifyContent: 'center', alignItems: 'center', gap: 8 },
  successText: { color: '#10b981', fontWeight: '800', fontSize: 14 },
  centerPadding: { padding: 40, alignItems: 'center' },
});
