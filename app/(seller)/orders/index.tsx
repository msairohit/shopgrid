import { Feather, Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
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

interface Order {
  id: string;
  total: number;
  created_at: string;
  status: string;
}

function fmt(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function fmtFull(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });
}

export default function OrdersList() {
  const router = useRouter();
  const { filter } = useLocalSearchParams<{ filter?: string }>();
  const { tenant } = useAuthStore();
  const receiptRef = useRef<ViewShot>(null);

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  const [showDetail, setShowDetail] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchOrders(0, true);
    }, [tenant, filter])
  );

  const fetchOrders = async (pageNum: number, refresh = false) => {
    if (!tenant) return;
    if (refresh) setLoading(true);

    try {
      const pageSize = 20;
      const from = pageNum * pageSize;
      const to = from + pageSize - 1;

      let query = supabase
        .from('orders')
        .select('id, total, subtotal, discount_amount, discount_pct, created_at, status')
        .eq('tenant_id', tenant);

      if (filter === 'today') {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        query = query.gte('created_at', startOfToday.toISOString());
      } else if (filter === 'pending') {
        query = query.in('status', ['Placed', 'Packed', 'Shipped']);
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;

      if (refresh) {
        setOrders(data || []);
      } else {
        setOrders(prev => [...prev, ...(data || [])]);
      }

      setHasMore((data || []).length === pageSize);
      setPage(pageNum);
    } catch (e: any) {
      Alert.alert('Error', 'Could not load orders.');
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

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {filter === 'today' ? "Today's Orders" : filter === 'pending' ? "Pending Orders" : "All Orders"}
        </Text>
      </View>

      {loading && orders.length === 0 ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#0EA5E9" />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item: o }) => (
            <TouchableOpacity style={styles.orderCard} onPress={() => fetchOrderDetail(o)}>
              <View style={styles.orderTop}>
                <View>
                  <Text style={styles.orderId}>#{o.id.slice(0, 8).toUpperCase()}</Text>
                  <Text style={styles.orderDate}>{fmtFull(o.created_at)}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: o.status === 'completed' || o.status === 'Delivered' ? '#D1FAE5' : '#FEF3C7' }]}>
                  <Text style={[styles.statusText, { color: o.status === 'completed' || o.status === 'Delivered' ? '#059669' : '#D97706' }]}>{o.status}</Text>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.orderFooter}>
                <Text style={styles.totalLabel}>Total Amount</Text>
                <Text style={styles.orderTotal}>₹{fmt(o.total)}</Text>
              </View>
            </TouchableOpacity>
          )}
          onEndReached={() => { if (hasMore) fetchOrders(page + 1); }}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={() => (
            <View style={styles.emptyWrap}>
              <Feather name="inbox" size={48} color="#D1D5DB" />
              <Text style={styles.emptyText}>No orders found</Text>
            </View>
          )}
          ListFooterComponent={() => hasMore ? <ActivityIndicator style={{ margin: 20 }} color="#0EA5E9" /> : null}
          refreshing={loading}
          onRefresh={() => fetchOrders(0, true)}
        />
      )}

      {/* Order Detail Modal */}
      <Modal visible={showDetail} animationType="slide" transparent>
        <View style={modal.overlay}>
          <SafeAreaView style={modal.receiptContainer}>
            <View style={modal.receiptHeader}>
              <TouchableOpacity style={modal.receiptClose} onPress={() => setShowDetail(false)}>
                <Feather name="x" size={24} color="#6B7280" />
              </TouchableOpacity>
              <Text style={modal.receiptTitle}>Order Receipt</Text>
            </View>

            <ScrollView contentContainerStyle={{ padding: 20 }}>
              <ViewShot ref={receiptRef} options={{ format: 'png', quality: 1.0 }} style={modal.receiptCapture}>
                <View style={modal.receiptInner}>
                  <View style={{ alignItems: 'center', marginBottom: 20 }}>
                    <Feather name="shopping-bag" size={32} color="#0EA5E9" />
                    <Text style={{ fontSize: 18, fontWeight: '800', marginTop: 8 }}>ShopGrid POS</Text>
                    <Text style={{ fontSize: 12, color: '#6B7280' }}>Order #{selectedOrder?.id?.slice(0, 8).toUpperCase()}</Text>
                    <Text style={{ fontSize: 11, color: '#9CA3AF' }}>{selectedOrder ? fmtFull(selectedOrder.created_at) : ''}</Text>
                  </View>

                  <View style={modal.itemsSection}>
                    <Text style={modal.sectionTitle}>ITEMS</Text>
                    {orderItems.map((item, i) => {
                      const discPct = item.discount_pct || 0;
                      return (
                        <View key={i} style={modal.itemRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={modal.itemName}>{item.products?.name}</Text>
                            <Text style={modal.itemQty}>
                              {item.quantity} x ₹{fmt(item.price_at_purchase)}
                              {discPct > 0 && <Text style={{ color: '#EF4444' }}> (-{discPct}%)</Text>}
                            </Text>
                          </View>
                          <Text style={modal.itemTotal}>₹{fmt(item.quantity * item.price_at_purchase)}</Text>
                        </View>
                      );
                    })}
                  </View>

                  <View style={modal.totalRow}>
                    <Text style={modal.totalLabelText}>TOTAL PAID</Text>
                    <Text style={modal.totalValueText}>₹{selectedOrder ? fmt(selectedOrder.total) : '0'}</Text>
                  </View>

                  {/* Show subtotal/discounts breakdown */}
                  {selectedOrder?.subtotal > 0 && (
                    <View style={{ marginTop: 10 }}>
                      <View style={modal.smallRow}>
                        <Text style={modal.smallLabel}>Subtotal</Text>
                        <Text style={modal.smallValue}>₹{fmt(selectedOrder.subtotal)}</Text>
                      </View>
                      {selectedOrder.discount_amount > 0 && (
                        <View style={modal.smallRow}>
                          <Text style={modal.smallLabel}>
                            Additional global Discount {selectedOrder.discount_pct > 0 ? `(${selectedOrder.discount_pct}%)` : ''}
                          </Text>
                          <Text style={[modal.smallValue, { color: '#EF4444' }]}>-₹{fmt(selectedOrder.discount_amount)}</Text>
                        </View>
                      )}
                    </View>
                  )}

                  <Text style={modal.footerNote}>Thank you for shopping with us!</Text>
                </View>
              </ViewShot>

              <TouchableOpacity style={modal.shareBtn} onPress={handleShareReceipt}>
                <Feather name="share-2" size={18} color="#FFF" style={{ marginRight: 8 }} />
                <Text style={modal.shareBtnText}>Share Bill</Text>
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      {loadingDetail && (
        <View style={modal.loaderOverlay}><ActivityIndicator size="large" color="#FFF" /></View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  header: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  backBtn: { padding: 4, marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  orderCard: { backgroundColor: '#FFF', borderRadius: 16, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderId: { fontSize: 15, fontWeight: '700', color: '#111827' },
  orderDate: { fontSize: 12, color: '#6B7280', marginTop: 4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText: { fontSize: 12, fontWeight: '700' },
  divider: { height: 1, backgroundColor: '#F3F4F6', marginVertical: 12 },
  orderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  orderTotal: { fontSize: 18, fontWeight: '800', color: '#0EA5E9' },
  emptyWrap: { alignItems: 'center', paddingVertical: 100, gap: 12 },
  emptyText: { fontSize: 16, color: '#9CA3AF', fontWeight: '500' },
});

const modal = StyleSheet.create({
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
  totalValueText: { fontSize: 20, fontWeight: '800', color: '#0EA5E9' },
  smallRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  smallLabel: { fontSize: 13, color: '#6B7280' },
  smallValue: { fontSize: 13, color: '#374151', fontWeight: '500' },
  footerNote: { textAlign: 'center', fontSize: 12, color: '#9CA3AF', marginTop: 30 },
  shareBtn: { backgroundColor: '#0EA5E9', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 16, borderRadius: 14, marginTop: 20 },
  shareBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  loaderOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
});
