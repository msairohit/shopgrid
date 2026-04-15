import { Feather, Ionicons, MaterialIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system/legacy';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../store/authStore';

// ── Types ─────────────────────────────────────────────────────────────────────

type RangeKey = 'today' | 'week' | 'month' | 'custom';

interface ReportStats {
  totalRevenue: number;
  totalOrders: number;
  avgOrderValue: number;
}

interface TopProduct {
  product_id: string;
  name: string;
  total_qty: number;
  total_revenue: number;
}

interface DailyRevenue {
  date: string;
  revenue: number;
}

interface Order {
  id: string;
  total: number;
  created_at: string;
  status: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function toDateString(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getPresetRange(key: RangeKey, customFrom: Date, customTo: Date): { from: Date; to: Date } {
  const now = new Date();

  if (key === 'today') {
    const from = new Date(now); from.setHours(0, 0, 0, 0);
    const to = new Date(now); to.setHours(23, 59, 59, 999);
    return { from, to };
  }
  if (key === 'week') {
    const from = new Date(now); from.setDate(now.getDate() - 6); from.setHours(0, 0, 0, 0);
    const to = new Date(now); to.setHours(23, 59, 59, 999);
    return { from, to };
  }
  if (key === 'month') {
    const from = new Date(now); from.setDate(1); from.setHours(0, 0, 0, 0);
    const to = new Date(now); to.setHours(23, 59, 59, 999);
    return { from, to };
  }

  // custom
  const from = new Date(customFrom); from.setHours(0, 0, 0, 0);
  const to = new Date(customTo); to.setHours(23, 59, 59, 999);
  return { from, to };
}

function fmt(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function fmtDate(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function fmtFull(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });
}

function buildDailyBuckets(
  orders: { created_at: string; total: number }[],
  from: Date, to: Date
): DailyRevenue[] {
  const map: Record<string, number> = {};
  const cur = new Date(from);
  while (cur <= to) {
    const k = `${cur.getMonth() + 1}/${cur.getDate()}`;
    map[k] = 0;
    cur.setDate(cur.getDate() + 1);
  }
  for (const o of orders) {
    const d = new Date(o.created_at);
    const k = `${d.getMonth() + 1}/${d.getDate()}`;
    if (k in map) map[k] = (map[k] || 0) + (o.total || 0);
  }
  return Object.entries(map).map(([date, revenue]) => ({ date, revenue }));
}

// ── Main Screen ───────────────────────────────────────────────────────────────

export default function SalesReports() {
  const router = useRouter();
  const { tenant } = useAuthStore();
  const receiptRef = useRef<ViewShot>(null);

  // Range state
  const [rangeKey, setRangeKey] = useState<RangeKey>('week');
  const [customFrom, setCustomFrom] = useState(new Date(new Date().setDate(1)));
  const [customTo, setCustomTo] = useState(new Date());
  const [showFromPicker, setShowFromPicker] = useState(false);
  const [showToPicker, setShowToPicker] = useState(false);

  // Data state
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [stats, setStats] = useState<ReportStats>({ totalRevenue: 0, totalOrders: 0, avgOrderValue: 0 });
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [dailyData, setDailyData] = useState<DailyRevenue[]>([]);
  const [allOrders, setAllOrders] = useState<Order[]>([]);

  // Orders modals
  const [showOrders, setShowOrders] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const canExport = true;

  useFocusEffect(
    useCallback(() => {
      fetchReport();
    }, [tenant, rangeKey, customFrom, customTo])
  );

  const fetchReport = async () => {
    if (!tenant?.id) return;
    setLoading(true);
    try {
      const { from, to } = getPresetRange(rangeKey, customFrom, customTo);
      const tenantId = String(tenant.id);

      const { data: orders, error: ordersErr } = await supabase
        .from('orders')
        .select('id, total, subtotal, discount_amount, discount_pct, created_at, status')
        .eq('tenant_id', tenantId)
        .gte('created_at', from.toISOString())
        .lte('created_at', to.toISOString())
        .order('created_at', { ascending: false });

      if (ordersErr) throw ordersErr;

      const list = (orders ?? []) as Order[];
      setAllOrders(list);

      const totalOrders = list.length;
      const totalRevenue = list.reduce((s, o) => s + (o.total || 0), 0);
      setStats({
        totalRevenue,
        totalOrders,
        avgOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0
      });

      setDailyData(buildDailyBuckets(list, from, to));

      if (list.length > 0) {
        const orderIds = list.map(o => o.id);
        const { data: items, error: itemsErr } = await supabase
          .from('order_items')
          .select('product_id, quantity, price_at_purchase, products(name)')
          .in('order_id', orderIds);

        if (itemsErr) throw itemsErr;

        const productMap: Record<string, TopProduct> = {};
        for (const item of items ?? []) {
          const pid = item.product_id;
          const name = (item.products as any)?.name ?? 'Unknown';
          if (!productMap[pid]) productMap[pid] = { product_id: pid, name, total_qty: 0, total_revenue: 0 };
          productMap[pid].total_qty += item.quantity ?? 0;
          productMap[pid].total_revenue += (item.quantity ?? 0) * (item.price_at_purchase ?? 0);
        }
        setTopProducts(Object.values(productMap).sort((a, b) => b.total_qty - a.total_qty).slice(0, 5));
      } else {
        setTopProducts([]);
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load report.');
    } finally {
      setLoading(false);
    }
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

  const handleExport = async () => {
    if (!canExport) return;
    setExporting(true);
    try {
      const { from, to } = getPresetRange(rangeKey, customFrom, customTo);
      const tenantId = String(tenant.id);
      const { data: orders, error } = await supabase
        .from('orders')
        .select('id, total, created_at, status')
        .eq('tenant_id', tenantId)
        .gte('created_at', from.toISOString())
        .lte('created_at', to.toISOString())
        .order('created_at', { ascending: false });

      if (error) throw error;

      const header = 'Order ID,Date,Status,Total (INR)\n';
      const rows = (orders ?? [])
        .map(o => `${o.id},${fmtFull(o.created_at)},${o.status},${(o.total ?? 0).toFixed(2)}`)
        .join('\n');
      const csv = header + rows;

      const fileName = `shopgrid_report_${rangeKey}_${Date.now()}.csv`;
      const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: 'utf8' as any });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'text/csv',
          dialogTitle: 'Export Sales Report',
        });
      }
    } catch (e: any) {
      Alert.alert('Export Failed', e.message);
    } finally {
      setExporting(false);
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

  const getRangeLabel = () => {
    if (rangeKey === 'today') return 'Today';
    if (rangeKey === 'week') return 'This Week';
    if (rangeKey === 'month') return 'This Month';
    return `${toDateString(customFrom)} → ${toDateString(customTo)}`;
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>Sales Reports</Text>
          <Text style={styles.headerSub}>{getRangeLabel()}</Text>
        </View>
        <TouchableOpacity
          style={[styles.exportBtn, exporting && { opacity: 0.6 }]}
          onPress={handleExport}
          disabled={exporting}
        >
          {exporting ? <ActivityIndicator size="small" color="#FFF" /> : (
            <Feather name="download" size={18} color="#FFF" />
          )}
        </TouchableOpacity>
      </View>

      {/* Range Selector */}
      <View style={styles.rangeBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>
          {['today', 'week', 'month', 'custom'].map(key => (
            <TouchableOpacity
              key={key}
              style={[styles.rangeChip, rangeKey === key && styles.rangeChipActive]}
              onPress={() => setRangeKey(key as RangeKey)}
            >
              <Text style={[styles.rangeChipText, rangeKey === key && styles.rangeChipTextActive]}>
                {key.charAt(0).toUpperCase() + key.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Custom Date Pickers */}
      {rangeKey === 'custom' && (
        <View style={styles.customDateRow}>
          <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowFromPicker(true)}>
            <Text style={styles.datePickerLabel}>From</Text>
            <Text style={styles.datePickerValue}>{toDateString(customFrom)}</Text>
          </TouchableOpacity>

          <View style={{ paddingBottom: 10 }}><Feather name="arrow-right" size={16} color="#9CA3AF" /></View>

          <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowToPicker(true)}>
            <Text style={styles.datePickerLabel}>To</Text>
            <Text style={styles.datePickerValue}>{toDateString(customTo)}</Text>
          </TouchableOpacity>

          {showFromPicker && (
            <DateTimePicker
              value={customFrom}
              mode="date"
              display="default"
              onChange={(e, d) => { setShowFromPicker(false); if (d) setCustomFrom(d); }}
            />
          )}
          {showToPicker && (
            <DateTimePicker
              value={customTo}
              mode="date"
              display="default"
              onChange={(e, d) => { setShowToPicker(false); if (d) setCustomTo(d); }}
            />
          )}
        </View>
      )}

      {loading ? (
        <View style={styles.loadingWrap}><ActivityIndicator size="large" color="#0EA5E9" /><Text style={styles.loadingText}>Loading report…</Text></View>
      ) : (
        <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
          {/* Stats */}
          <View style={styles.cardRow}>
            <View style={styles.statCard}>
              <View style={[styles.statIconWrap, { backgroundColor: '#E0F2FE' }]}><MaterialIcons name="currency-rupee" size={20} color="#0EA5E9" /></View>
              <Text style={styles.statLabel}>Revenue</Text>
              <Text style={[styles.statValue, { color: '#0EA5E9' }]}>₹{fmt(stats.totalRevenue)}</Text>
            </View>

            <TouchableOpacity
              style={styles.statCard}
              onPress={() => { if (stats.totalOrders > 0) setShowOrders(true); }}
              activeOpacity={stats.totalOrders > 0 ? 0.7 : 1}
            >
              <View style={[styles.statIconWrap, { backgroundColor: '#D1FAE5' }]}><Feather name="shopping-bag" size={18} color="#10B981" /></View>
              <Text style={styles.statLabel}>Orders</Text>
              <Text style={[styles.statValue, { color: '#059669' }]}>{stats.totalOrders}</Text>
              {stats.totalOrders > 0 && <Text style={styles.tapHint}>Tap to view</Text>}
            </TouchableOpacity>

            <View style={styles.statCard}>
              <View style={[styles.statIconWrap, { backgroundColor: '#EDE9FE' }]}><Feather name="trending-up" size={18} color="#7C3AED" /></View>
              <Text style={styles.statLabel}>Avg Order</Text>
              <Text style={[styles.statValue, { color: '#7C3AED' }]}>₹{fmt(stats.avgOrderValue)}</Text>
            </View>
          </View>

          {/* Chart */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Revenue Trend</Text><Feather name="bar-chart-2" size={16} color="#9CA3AF" /></View>
            {dailyData.every(d => d.revenue === 0) ? (
              <View style={styles.emptyChartWrap}><Feather name="bar-chart" size={36} color="#D1D5DB" /><Text style={styles.emptyChartText}>No revenue in this period</Text></View>
            ) : (
              <View style={{ marginTop: 12 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingBottom: 4, gap: 6, paddingHorizontal: 4 }}>
                    {dailyData.map((d, i) => {
                      const h = Math.max(4, (d.revenue / Math.max(...dailyData.map(d => d.revenue), 1)) * 120);
                      return (
                        <View key={i} style={{ alignItems: 'center', width: 38 }}>
                          {d.revenue > 0 && <Text style={{ fontSize: 9, color: '#6B7280', marginBottom: 2 }}>{d.revenue >= 1000 ? `${(d.revenue / 1000).toFixed(1)}k` : d.revenue.toFixed(0)}</Text>}
                          <View style={{ justifyContent: 'flex-end', width: 24, height: 120 }}><View style={{ width: 24, borderRadius: 4, height: h, backgroundColor: d.revenue > 0 ? '#0EA5E9' : '#E5E7EB' }} /></View>
                          <Text style={{ fontSize: 9, color: '#9CA3AF', marginTop: 4 }}>{d.date}</Text>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            )}
          </View>

          {/* Top Products */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Top 5 Products</Text><Feather name="award" size={16} color="#9CA3AF" /></View>
            {topProducts.length === 0 ? (
              <View style={styles.emptyList}><Feather name="package" size={36} color="#D1D5DB" /><Text style={styles.emptyListText}>No sales data</Text></View>
            ) : topProducts.map((p, idx) => (
              <View key={idx} style={[styles.topRow, idx === topProducts.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={[styles.rankBadge, idx === 0 && styles.rankGold]}><Text style={[styles.rankText, idx === 0 && styles.rankTextGold]}>#{idx + 1}</Text></View>
                <View style={{ flex: 1, marginLeft: 12 }}><Text style={styles.productName} numberOfLines={1}>{p.name}</Text><Text style={styles.productMeta}>{p.total_qty} sold</Text></View>
                <Text style={styles.productRevenue}>₹{fmt(p.total_revenue)}</Text>
              </View>
            ))}
          </View>
          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* Orders List Modal */}
      <Modal visible={showOrders} animationType="slide" onRequestClose={() => setShowOrders(false)}>
        <SafeAreaView style={modal.container}>
          <View style={modal.header}>
            <TouchableOpacity style={modal.closeBtn} onPress={() => setShowOrders(false)}><Ionicons name="arrow-back" size={24} color="#111827" /></TouchableOpacity>
            <View style={{ flex: 1 }}><Text style={modal.title}>All Orders</Text><Text style={modal.sub}>{allOrders.length} orders · {getRangeLabel()}</Text></View>
            <View style={modal.totalPill}><Text style={modal.totalPillText}>₹{fmt(stats.totalRevenue)}</Text></View>
          </View>
          <FlatList
            data={allOrders}
            keyExtractor={o => o.id}
            contentContainerStyle={{ padding: 16, gap: 10 }}
            renderItem={({ item: o }) => (
              <TouchableOpacity style={modal.orderCard} onPress={() => fetchOrderDetail(o)}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <View><Text style={modal.orderId}>#{o.id.slice(0, 8).toUpperCase()}</Text><Text style={modal.orderDate}>{fmtFull(o.created_at)}</Text></View>
                  <View style={[styles.badge, { backgroundColor: o.status === 'completed' || o.status === 'Delivered' ? '#D1FAE5' : '#FEF3C7' }]}><Text style={{ color: o.status === 'completed' || o.status === 'Delivered' ? '#059669' : '#D97706', fontSize: 11, fontWeight: '700' }}>{o.status}</Text></View>
                </View>
                <View style={{ height: 1, backgroundColor: '#F3F4F6', marginVertical: 10 }} />
                <Text style={modal.orderTotal}>₹{fmt(o.total ?? 0)}</Text>
              </TouchableOpacity>
            )}
          />
        </SafeAreaView>
      </Modal>

      {/* Order Detail Modal (Receipt View) */}
      <Modal visible={showDetail} animationType="slide" transparent>
        <View style={modal.overlay}>
          <SafeAreaView style={modal.receiptContainer}>
            <View style={modal.receiptHeader}>
              <TouchableOpacity style={modal.receiptClose} onPress={() => setShowDetail(false)}><Feather name="x" size={24} color="#6B7280" /></TouchableOpacity>
              <Text style={modal.receiptTitle}>Order Receipt</Text>
            </View>

            <ScrollView contentContainerStyle={{ padding: 20 }}>
              <ViewShot ref={receiptRef} options={{ format: 'png', quality: 1.0 }} style={{ backgroundColor: '#FFF', padding: 20, borderRadius: 12 }}>
                <View style={{ alignItems: 'center', marginBottom: 20 }}>
                  <Feather name="shopping-bag" size={32} color="#0EA5E9" />
                  <Text style={{ fontSize: 18, fontWeight: '800', marginTop: 8 }}>ShopGrid POS</Text>
                  <Text style={{ fontSize: 12, color: '#6B7280' }}>Order #{selectedOrder?.id?.slice(0, 8).toUpperCase()}</Text>
                  <Text style={{ fontSize: 11, color: '#9CA3AF' }}>{selectedOrder ? fmtFull(selectedOrder.created_at) : ''}</Text>
                </View>

                <View style={{ borderBottomWidth: 1, borderBottomColor: '#E5E7EB', borderStyle: 'dashed', paddingBottom: 12, marginBottom: 12 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', marginBottom: 8, color: '#374151' }}>ITEMS</Text>
                  {orderItems.map((item, i) => {
                    const discPct = item.discount_pct || 0;
                    return (
                      <View key={i} style={{ marginBottom: 10 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 14, color: '#1F2937', fontWeight: '500' }}>{item.products?.name}</Text>
                            <Text style={{ fontSize: 11, color: '#6B7280' }}>
                              {item.quantity} x ₹{fmt(item.price_at_purchase)}
                              {discPct > 0 && <Text style={{ color: '#EF4444' }}> (-{discPct}%)</Text>}
                            </Text>
                          </View>
                          <Text style={{ fontSize: 14, fontWeight: '600' }}>₹{fmt(item.quantity * item.price_at_purchase)}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                  <Text style={{ fontSize: 16, fontWeight: '800' }}>TOTAL PAID</Text>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: '#0EA5E9' }}>₹{selectedOrder ? fmt(selectedOrder.total) : '0'}</Text>
                </View>

                {/* Subtotal breakdown if available */}
                {selectedOrder?.subtotal > 0 && (
                  <View style={{ marginTop: 10 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 12, color: '#6B7280' }}>Subtotal</Text>
                      <Text style={{ fontSize: 12, color: '#374151' }}>₹{fmt(selectedOrder.subtotal)}</Text>
                    </View>
                    {selectedOrder.discount_amount > 0 && (
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
                        <Text style={{ fontSize: 12, color: '#6B7280' }}>
                          Discount {selectedOrder.discount_pct > 0 ? `(${selectedOrder.discount_pct}%)` : ''}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#EF4444' }}>-₹{fmt(selectedOrder.discount_amount)}</Text>
                      </View>
                    )}
                  </View>
                )}

                <Text style={{ textAlign: 'center', fontSize: 11, color: '#9CA3AF', marginTop: 30 }}>Thank you for shopping!</Text>
              </ViewShot>

              <TouchableOpacity style={modal.shareBtn} onPress={handleShareReceipt}>
                <Feather name="share-2" size={18} color="#FFF" style={{ marginRight: 8 }} />
                <Text style={modal.shareBtnText}>Share Bill</Text>
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Loading Detail Overlay */}
      {loadingDetail && (
        <View style={modal.loaderOverlay}><ActivityIndicator size="large" color="#FFF" /></View>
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
  headerSub: { fontSize: 11, color: '#6B7280', marginTop: 1 },
  exportBtn: {
    width: 40,
    height: 40,
    backgroundColor: '#0EA5E9',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeBar: { backgroundColor: '#FFF', paddingHorizontal: 16, paddingBottom: 12, paddingTop: 8, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  rangeChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: '#E5E7EB' },
  rangeChipActive: { backgroundColor: '#0EA5E9', borderColor: '#0EA5E9' },
  rangeChipText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  rangeChipTextActive: { color: '#FFF' },
  customDateRow: { flexDirection: 'row', alignItems: 'flex-end', backgroundColor: '#FFF', paddingHorizontal: 16, paddingBottom: 12, paddingTop: 10, borderBottomWidth: 1, borderBottomColor: '#E5E7EB', gap: 12 },
  datePickerBtn: { flex: 1, backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, padding: 10 },
  datePickerLabel: { fontSize: 10, color: '#6B7280', fontWeight: '600', marginBottom: 2 },
  datePickerValue: { fontSize: 14, color: '#111827', fontWeight: '500' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { fontSize: 14, color: '#6B7280' },
  body: { flex: 1 },
  cardRow: { flexDirection: 'row', padding: 16, gap: 10 },
  statCard: { flex: 1, backgroundColor: '#FFF', borderRadius: 16, padding: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  statIconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  statLabel: { fontSize: 11, color: '#6B7280', fontWeight: '500', marginBottom: 2 },
  statValue: { fontSize: 15, fontWeight: '800' },
  tapHint: { fontSize: 9, color: '#0EA5E9', marginTop: 4, fontWeight: '600' },
  section: { backgroundColor: '#FFF', marginHorizontal: 16, marginBottom: 16, borderRadius: 16, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  emptyChartWrap: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyChartText: { fontSize: 14, color: '#9CA3AF' },
  emptyList: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyListText: { fontSize: 14, color: '#9CA3AF' },
  topRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  rankBadge: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  rankGold: { backgroundColor: '#FEF3C7' },
  rankText: { fontSize: 12, fontWeight: '800', color: '#6B7280' },
  rankTextGold: { color: '#D97706' },
  productName: { fontSize: 14, fontWeight: '600', color: '#1F2937' },
  productMeta: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  productRevenue: { fontSize: 14, fontWeight: '700', color: '#059669' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
});

const modal = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  header: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  closeBtn: { padding: 4, marginRight: 12 },
  title: { fontSize: 18, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  totalPill: { backgroundColor: '#D1FAE5', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  totalPillText: { fontSize: 13, fontWeight: '800', color: '#059669' },
  orderCard: { backgroundColor: '#FFF', borderRadius: 14, padding: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  orderId: { fontSize: 14, fontWeight: '700', color: '#111827' },
  orderDate: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  orderTotal: { fontSize: 16, fontWeight: '800', color: '#0EA5E9' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  receiptContainer: { backgroundColor: '#F3F4F6', borderTopLeftRadius: 24, borderTopRightRadius: 24, height: '80%' },
  receiptHeader: { flexDirection: 'row', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: '#E5E7EB', backgroundColor: '#FFF', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  receiptClose: { padding: 4, marginRight: 12 },
  receiptTitle: { fontSize: 18, fontWeight: '700' },
  shareBtn: { backgroundColor: '#0EA5E9', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 14, borderRadius: 12, marginTop: 20 },
  shareBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  loaderOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
});
