import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useSellerStore } from '@/store/sellerStore';
import { useNotificationStore } from '@/store/notificationStore';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

// Helper for dynamic greeting
const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
};

export default function SellerDashboard() {
  const router = useRouter();
  const { tenant, user, tenantCategory } = useAuthStore();
  const { stats, lowStockItems, expiringSoonItems, recentOrders, lastFetched, setDashboardData } = useSellerStore();
  const { unreadCount, fetchNotifications } = useNotificationStore();
  const [loading, setLoading] = useState(!lastFetched); // Only load if no cache
  const [syncStatus, setSyncStatus] = useState<'online' | 'offline' | 'syncing'>('online');
  const [refreshing, setRefreshing] = useState(false);
  const [scanning, setScanning] = useState(false);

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
        recentOrdersRes,
        res7,
        res8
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
        supabase.from('orders').select('id, total, created_at, status, order_items!inner(products!inner(id))').eq('order_items.products.seller_id', sellerId).order('created_at', { ascending: false }).limit(5),

        // 7. Expiring Soon (Medicines)
        supabase.from('medicine_details').select('product_id, expiry_date, products!inner(name, seller_id, is_active)').eq('products.seller_id', sellerId).eq('products.is_active', true).lte('expiry_date', new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]).gte('expiry_date', today.toISOString().split('T')[0]),

        // 8. Expiring Soon (Supermarket)
        supabase.from('supermarket_details').select('product_id, expiry_date, products!inner(name, seller_id, is_active)').eq('products.seller_id', sellerId).eq('products.is_active', true).lte('expiry_date', new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]).gte('expiry_date', today.toISOString().split('T')[0]),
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

      const expiringMedicines = (res7.data || []).map(m => ({ id: m.product_id, name: (m.products as any).name, expiry_date: m.expiry_date }));
      const expiringSupermarket = (res8.data || []).map(s => ({ id: s.product_id, name: (s.products as any).name, expiry_date: s.expiry_date }));
      const expiringSoonItems = [...expiringMedicines, ...expiringSupermarket].sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));

      // Sync to global store
      setDashboardData({
        stats: {
          todaySales: todaySalesValue,
          yesterdaySales: yesterdaySalesValue,
          pendingOrders: pendingOrdersCount,
          lowStockItems: lowStockItemsCount,
          expiringSoonCount: expiringSoonItems.length,
          totalProducts: totalProducts,
        },
        lowStockItems: lowStockItemsRes.data ? lowStockItemsRes.data.map(p => ({ ...p, alert_level: 10 })) : [],
        expiringSoonItems: expiringSoonItems.slice(0, 5),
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

  const handleRunHealthCheck = async () => {
    if (!user?.id) return;
    setScanning(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    
    try {
      const { error } = await supabase.rpc('check_inventory_alerts', { p_seller_id: user.id });
      if (error) throw error;
      
      Alert.alert(
        "Inventory Check Complete", 
        "Health check successful. Notifications have been generated for any low stock or expiring items.",
        [{ text: "OK", onPress: () => {
          fetchDashboardData();
          if (user?.id) fetchNotifications(user.id);
        }}]
      );
    } catch (e: any) {
      console.error('Health check error:', e);
      Alert.alert("Check Failed", "Could not complete inventory scan: " + e.message);
    } finally {
      setScanning(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Dynamic Header */}
      <Animated.View entering={FadeInUp.duration(600)} style={styles.header}>
        <View style={styles.userInfo}>
          <View>
            <Text style={styles.welcomeText}>{getGreeting()},</Text>
            <Text style={styles.sellerName}>{user?.full_name?.split(' ')[0] || 'Partner'}</Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity 
            style={styles.notificationBtn} 
            onPress={() => handleAction('/(seller)/notifications')}
          >
            <Ionicons name="notifications-outline" size={24} color="#0f172a" />
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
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
        </View>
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
              <LinearGradient 
                colors={['#0f172a', '#1e293b', '#334155']} 
                start={{ x: 0, y: 0 }} 
                end={{ x: 1, y: 1 }}
                style={styles.heroCard}
              >
                <View style={styles.heroHeader}>
                  <View>
                    <Text style={styles.heroLabel}>Today's Revenue</Text>
                    <Text style={styles.heroDate}>{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: syncStatus === 'online' ? 'rgba(74, 222, 128, 0.1)' : 'rgba(239, 68, 68, 0.1)' }]}>
                    <View style={[styles.dot, { backgroundColor: syncStatus === 'online' ? '#4ade80' : '#ef4444' }]} />
                    <Text style={[styles.pillText, { color: syncStatus === 'online' ? '#4ade80' : '#ef4444' }]}>
                      {syncStatus === 'online' ? 'LIVE' : 'OFFLINE'}
                    </Text>
                  </View>
                </View>
                
                <View style={styles.heroMain}>
                  <Text style={styles.heroValue}>₹{stats.todaySales.toLocaleString()}</Text>
                  <View style={styles.heroStat}>
                    {stats.todaySales >= stats.yesterdaySales ? (
                      <View style={styles.trendUp}>
                        <Ionicons name="trending-up" size={14} color="#4ade80" />
                        <Text style={styles.trendText}>
                          {stats.yesterdaySales > 0
                            ? `+${(((stats.todaySales - stats.yesterdaySales) / stats.yesterdaySales) * 100).toFixed(0)}%`
                            : stats.todaySales > 0 ? '+100%' : '0%'}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.trendDown}>
                        <Ionicons name="trending-down" size={14} color="#ef4444" />
                        <Text style={[styles.trendText, { color: '#ef4444' }]}>
                          -{(((stats.yesterdaySales - stats.todaySales) / stats.yesterdaySales) * 100).toFixed(0)}%
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.pulseContainer}>
                  <View style={styles.pulseTrack}>
                    <View 
                      style={[
                        styles.pulseBar, 
                        { width: `${Math.min(100, (stats.todaySales / (stats.yesterdaySales || 1)) * 50)}%` }
                      ]} 
                    />
                  </View>
                  <Text style={styles.pulseLabel}>Revenue Pulse</Text>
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
              <QuickButton
                icon="health-and-safety"
                label={scanning ? "Scanning..." : "Inventory Check"}
                color="#ef4444"
                onPress={handleRunHealthCheck}
                disabled={scanning}
              />
            </View>

            {/* Secondary Stats */}
            <View style={styles.minorGrid}>
              <StatCard
                label="Orders"
                value={stats.pendingOrders}
                hint="Pending"
                icon="shopping-bag"
                color="#f59e0b"
                onPress={() => handleAction('/(seller)/orders?filter=pending')}
              />
              <StatCard
                label="Low Stock"
                value={stats.lowStockItems}
                hint="Items"
                icon="inventory"
                color="#ef4444"
                onPress={() => handleAction('/(seller)/products?filter=low_stock')}
              />
              <StatCard
                label="Expiring"
                value={stats.expiringSoonCount}
                hint="Soon"
                icon="event-busy"
                color="#f43f5e"
                onPress={() => handleAction('/(seller)/products?filter=expiring')}
              />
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
                <View style={styles.successIconBg}>
                  <Ionicons name="checkmark-done-circle" size={40} color="#10b981" />
                </View>
                <Text style={styles.successText}>All stock levels are optimal</Text>
                <Text style={styles.successSubtext}>Keep up the great inventory management!</Text>
              </View>
            )}

            {/* Expiring Soon Watchlist */}
            <SectionHeader title="Expiring Soon" link="View all" onPress={() => handleAction('/(seller)/products?filter=expiring')} />
            {expiringSoonItems.length > 0 ? (
              <View style={styles.whiteCard}>
                {expiringSoonItems.map((item, idx) => (
                  <View key={item.id} style={[styles.stockItem, idx === expiringSoonItems.length - 1 && { borderBottomWidth: 0 }]}>
                    <View style={styles.stockInfo}>
                      <Text style={styles.stockItemName}>{item.name}</Text>
                      <Text style={styles.stockLevel}>Expires on: {new Date(item.expiry_date).toLocaleDateString()}</Text>
                    </View>
                    <View style={[styles.pillBadge, styles.pillRed]}>
                      <Text style={[styles.pillBadgeText, { color: '#ef4444' }]}>
                        {Math.ceil((new Date(item.expiry_date).getTime() - new Date().getTime()) / (1000 * 3600 * 24))} days left
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.successState}>
                <View style={[styles.successIconBg, { backgroundColor: '#f0fdf4' }]}>
                  <Ionicons name="calendar-outline" size={40} color="#10b981" />
                </View>
                <Text style={styles.successText}>No items expiring soon</Text>
                <Text style={styles.successSubtext}>Your product shelf life is looking healthy.</Text>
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
                    <View style={[styles.miniStatus, { 
                      backgroundColor: order.status === 'Delivered' ? '#f0fdf4' : 
                                      order.status === 'Placed' ? '#eff6ff' : 
                                      order.status === 'Packed' ? '#fffbeb' : '#f8fafc' 
                    }]}>
                      <Text style={[styles.miniStatusText, { 
                        color: order.status === 'Delivered' ? '#16a34a' : 
                               order.status === 'Placed' ? '#2563eb' : 
                               order.status === 'Packed' ? '#d97706' : '#64748b' 
                      }]}>{order.status}</Text>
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

function QuickButton({ icon, label, color, onPress, disabled }: any) {
  return (
    <TouchableOpacity style={[styles.quickBtn, disabled && { opacity: 0.5 }]} onPress={onPress} disabled={disabled}>
      <View style={[styles.quickIcon, { backgroundColor: `${color}15` }]}>
        <MaterialIcons name={icon} size={28} color={color} />
      </View>
      <Text style={styles.quickLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function StatCard({ label, value, hint, icon, color, onPress }: any) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      style={styles.statCard}
      onPress={onPress}
    >
      <View style={[styles.statIconContainer, { backgroundColor: `${color}15` }]}>
        <MaterialIcons name={icon} size={20} color={color} />
      </View>
      <Text style={styles.statCardValue}>{value}</Text>
      <Text style={styles.statCardLabel}>{label}</Text>
      <Text style={styles.statCardHint}>{hint}</Text>
    </TouchableOpacity>
  );
}

function SectionHeader({ title, link, onPress }: any) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <TouchableOpacity 
        onPress={onPress}
        style={styles.sectionLinkBtn}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Text style={styles.sectionLinkText}>{link}</Text>
        <Ionicons name="chevron-forward" size={14} color="#3b82f6" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    height: 80, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
    elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }
  },
  userInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  welcomeText: { fontSize: 13, color: '#64748b', fontWeight: '600', letterSpacing: 0.3 },
  sellerName: { fontSize: 20, fontWeight: '900', color: '#0f172a', marginTop: -2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  notificationBtn: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center', position: 'relative' },
  badge: { position: 'absolute', top: -4, right: -4, backgroundColor: '#ef4444', minWidth: 18, height: 18, borderRadius: 9, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: '#fff' },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  profileBtn: { width: 44, height: 44, borderRadius: 14, overflow: 'hidden', backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center' },
  profilePic: { width: '100%', height: '100%', resizeMode: 'cover' },
  avatarPlaceholder: { width: '100%', height: '100%', backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' },
  avatarLetter: { color: '#fff', fontSize: 18, fontWeight: '800' },
  scrollArea: { flex: 1 },
  scrollInner: { padding: 20, paddingBottom: 120 },
  center: { paddingVertical: 40, alignItems: 'center' },
  heroCard: { width: '100%', borderRadius: 32, padding: 24, shadowColor: '#0f172a', shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 10 },
  heroHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  heroLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  heroDate: { color: 'rgba(255,255,255,0.5)', fontSize: 11, fontWeight: '600', marginTop: 2 },
  statusPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 10, fontWeight: '900' },
  heroMain: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 24 },
  heroValue: { color: '#ffffff', fontSize: 44, fontWeight: '900', letterSpacing: -1 },
  heroStat: { marginBottom: 8 },
  trendUp: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(74, 222, 128, 0.15)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, gap: 4 },
  trendDown: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(239, 68, 68, 0.15)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, gap: 4 },
  trendText: { color: '#4ade80', fontSize: 14, fontWeight: '800' },
  pulseContainer: { gap: 8 },
  pulseTrack: { height: 6, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 3, overflow: 'hidden' },
  pulseBar: { height: '100%', backgroundColor: '#fff', borderRadius: 3 },
  pulseLabel: { color: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  actionGrid: { 
    flexDirection: 'row', 
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 32, 
    marginBottom: 24 
  },
  quickBtn: { 
    alignItems: 'center', 
    gap: 10, 
    width: (width - 40 - 24) / 3, // 3 columns with 12px gaps
    marginBottom: 16
  },
  quickIcon: { width: 64, height: 64, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  quickLabel: { fontSize: 12, fontWeight: '800', color: '#475569', textAlign: 'center' },
  minorGrid: { flexDirection: 'row', gap: 12, marginBottom: 32 },
  statCard: { 
    flex: 1, 
    backgroundColor: '#fff', 
    padding: 16, 
    borderRadius: 24, 
    alignItems: 'center',
    shadowColor: '#000', 
    shadowOpacity: 0.05, 
    shadowRadius: 15, 
    elevation: 3,
    borderWidth: 1,
    borderColor: '#f1f5f9'
  },
  statIconContainer: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  statCardValue: { fontSize: 24, fontWeight: '900', color: '#0f172a' },
  statCardLabel: { fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginTop: 2 },
  statCardHint: { fontSize: 10, color: '#94a3b8', fontWeight: '600', marginTop: 2 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sectionTitle: { fontSize: 20, fontWeight: '900', color: '#0f172a', letterSpacing: -0.5 },
  sectionLinkBtn: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionLinkText: { fontSize: 13, color: '#3b82f6', fontWeight: '800' },
  whiteCard: { backgroundColor: '#fff', borderRadius: 28, paddingHorizontal: 20, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 20, elevation: 2, marginBottom: 24, borderWidth: 1, borderColor: '#f1f5f9' },
  stockItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  stockInfo: { flex: 1 },
  stockItemName: { fontSize: 16, fontWeight: '800', color: '#1e293b' },
  stockLevel: { fontSize: 12, color: '#64748b', marginTop: 4, fontWeight: '600' },
  pillBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  pillAmber: { backgroundColor: '#fff7ed' },
  pillRed: { backgroundColor: '#fef2f2' },
  pillBadgeText: { fontSize: 12, fontWeight: '900', color: '#c2410c' },
  orderEntry: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  orderLead: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  orderIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center' },
  orderId: { fontSize: 16, fontWeight: '800', color: '#1e293b' },
  orderTime: { fontSize: 12, color: '#64748b', marginTop: 4, fontWeight: '600' },
  orderAmt: { fontSize: 18, fontWeight: '900', color: '#0f172a' },
  miniStatus: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginTop: 6, alignSelf: 'flex-end' },
  miniStatusText: { fontSize: 10, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.5 },
  successState: { height: 180, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff', borderRadius: 28, marginBottom: 24, borderWidth: 1, borderColor: '#f1f5f9', padding: 20 },
  successIconBg: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#ecfdf5', justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  successText: { color: '#0f172a', fontWeight: '900', fontSize: 16 },
  successSubtext: { color: '#64748b', fontSize: 12, fontWeight: '600', marginTop: 4, textAlign: 'center' },
  centerPadding: { padding: 60, alignItems: 'center' },
});
