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
  subtotal: number;
  discount_amount: number;
  discount_pct: number;
  created_at: string;
  status: string;
  customer_id: string;
  delivery_address: any;
  customer?: {
    full_name: string;
    phone: string;
  };
  assignedAgent?: {
    id: string;
    name: string;
    phone: string;
  } | null;
}

const TABS = ['Pending', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'POS Orders', 'All'];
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
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeTab, setActiveTab] = useState(filter === 'pending' ? 'Pending' : 'All');
  const [deliveryAgents, setDeliveryAgents] = useState<any[]>([]);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchOrders(0, true);
      fetchDeliveryAgents();
    }, [tenant, activeTab, filter])
  );

  const fetchDeliveryAgents = async () => {
    if (!tenant?.id) return;
    const { data } = await supabase
      .from('delivery_agents')
      .select('*')
      .eq('tenant_id', String(tenant.id))
      .eq('is_active', true);
    setDeliveryAgents(data || []);
  };

  const fetchOrders = async (pageNum: number, refresh = false) => {
    if (!tenant?.id) return;
    if (refresh) setLoading(true);

    try {
      const pageSize = 20;
      const from = pageNum * pageSize;
      const to = from + pageSize - 1;
      const tenantId = String(tenant.id);

      let query = supabase
        .from('orders')
        .select(`
          id, total, subtotal, discount_amount, discount_pct, created_at, status, customer_id, delivery_address,
          customer:users (full_name, phone)
        `)
        .eq('tenant_id', tenantId);

      if (filter === 'today') {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        query = query.gte('created_at', startOfToday.toISOString());
      }

      if (activeTab === 'Pending') {
        query = query.eq('status', 'Placed');
      } else if (activeTab === 'POS Orders') {
        query = query.eq('status', 'completed');
      } else if (activeTab === 'Out for Delivery') {
        query = query.eq('status', 'Out for Delivery');
      } else if (activeTab !== 'All') {
        query = query.eq('status', activeTab);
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

      // Fetch assigned agent from delivery_tracking
      const { data: tracker } = await supabase
        .from('delivery_tracking')
        .select('agent:delivery_agents(id, name, phone)')
        .eq('order_id', order.id)
        .not('agent_id', 'is', null)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      setSelectedOrder({
        ...order,
        assignedAgent: tracker?.agent ? (tracker.agent as any) : null
      });
      setShowDetail(true);
    } catch (e: any) {
      Alert.alert('Error', 'Could not load order details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const updateOrderStatus = async (orderId: string, newStatus: string) => {
    setUpdatingStatus(true);
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', orderId);

      if (error) throw error;

      // Also create a tracking record
      await supabase.from('delivery_tracking').insert({
        order_id: orderId,
        status: newStatus,
        notes: `Order status updated to ${newStatus} by seller.`
      });

      Alert.alert('Success', `Order status updated to ${newStatus}`);
      if (selectedOrder) {
        setSelectedOrder({ ...selectedOrder, status: newStatus });
      }
      fetchOrders(0, true);
    } catch (e: any) {
      Alert.alert('Error', 'Could not update order status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const assignAgent = async (orderId: string, agentId: string) => {
    setUpdatingStatus(true);
    try {
      // Create/Update tracking record with agent
      const { error } = await supabase
        .from('delivery_tracking')
        .insert({
          order_id: orderId,
          agent_id: agentId,
          status: 'Agent Assigned',
          notes: 'Agent assigned by seller'
        });

      if (error) throw error;
      Alert.alert('Success', 'Delivery agent assigned.');
    } catch (e: any) {
      Alert.alert('Error', 'Could not assign agent.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>
            {filter === 'today' ? "Today's Orders" : filter === 'pending' ? "Pending Orders" : "All Orders"}
          </Text>
        </View>
        <View style={styles.headerBtn} />
      </View>

      <View style={styles.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsInner}>
          {TABS.map(tab => (
            <TouchableOpacity
              key={tab}
              style={[styles.tabItem, activeTab === tab && styles.activeTabItem]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>{tab}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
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
                <View style={[styles.statusBadge, { backgroundColor: o.status === 'Delivered' ? '#D1FAE5' : o.status === 'Placed' ? '#DBEAFE' : '#FEF3C7' }]}>
                  <Text style={[styles.statusText, { color: o.status === 'Delivered' ? '#059669' : o.status === 'Placed' ? '#2563EB' : '#D97706' }]}>{o.status}</Text>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.orderFooter}>
                <View>
                  <Text style={styles.totalLabel}>Total Amount</Text>
                  <Text style={styles.orderTotal}>₹{fmt(o.total)}</Text>
                </View>
                {o.customer && (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.customerName}>{o.customer.full_name}</Text>
                    <Text style={styles.customerPhone}>{o.customer.phone}</Text>
                  </View>
                )}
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
                    <Text style={{ fontSize: 18, fontWeight: '800', marginTop: 8 }}>Order Details</Text>
                    <Text style={{ fontSize: 12, color: '#6B7280' }}>Order #{selectedOrder?.id?.slice(0, 8).toUpperCase()}</Text>
                    <Text style={{ fontSize: 11, color: '#9CA3AF' }}>{selectedOrder ? fmtFull(selectedOrder.created_at) : ''}</Text>
                    <View style={[styles.statusBadge, { marginTop: 8, backgroundColor: selectedOrder?.status === 'Delivered' ? '#D1FAE5' : selectedOrder?.status === 'Placed' ? '#DBEAFE' : selectedOrder?.status === 'Out for Delivery' ? '#FFEDD5' : '#FEF3C7' }]}>
                      <Text style={[styles.statusText, { color: selectedOrder?.status === 'Delivered' ? '#059669' : selectedOrder?.status === 'Placed' ? '#2563EB' : selectedOrder?.status === 'Out for Delivery' ? '#EA580C' : '#D97706' }]}>{selectedOrder?.status}</Text>
                    </View>
                  </View>

                  {selectedOrder?.assignedAgent && (
                    <View style={modal.customerSection}>
                      <Text style={modal.sectionTitle}>ASSIGNED AGENT</Text>
                      <View style={modal.agentRow}>
                        <View style={modal.agentIcon}>
                          <Feather name="truck" size={16} color="#0EA5E9" />
                        </View>
                        <View>
                          <Text style={modal.customerName}>{selectedOrder.assignedAgent.name}</Text>
                          <Text style={modal.customerPhone}>{selectedOrder.assignedAgent.phone}</Text>
                        </View>
                      </View>
                    </View>
                  )}

                  {selectedOrder?.customer && (
                    <View style={modal.customerSection}>
                      <Text style={modal.sectionTitle}>CUSTOMER INFO</Text>
                      <Text style={modal.customerName}>{selectedOrder.customer.full_name}</Text>
                      <Text style={modal.customerPhone}>{selectedOrder.customer.phone}</Text>
                      {selectedOrder.delivery_address && (
                        <View style={{ marginTop: 8 }}>
                          <Text style={modal.addressLabel}>Delivery Address:</Text>
                          <Text style={modal.addressText}>
                            {selectedOrder.delivery_address.name}, {selectedOrder.delivery_address.phone}{'\n'}
                            {selectedOrder.delivery_address.address_line1}, {selectedOrder.delivery_address.address_line2}{'\n'}
                            {selectedOrder.delivery_address.city}, {selectedOrder.delivery_address.state} - {selectedOrder.delivery_address.pincode}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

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
                    <Text style={modal.totalLabelText}>TOTAL</Text>
                    <Text style={modal.totalValueText}>₹{selectedOrder ? fmt(selectedOrder.total) : '0'}</Text>
                  </View>

                  {/* Show subtotal/discounts breakdown */}
                  {selectedOrder && selectedOrder.subtotal > 0 && (
                    <View style={{ marginTop: 10 }}>
                      <View style={modal.smallRow}>
                        <Text style={modal.smallLabel}>Subtotal</Text>
                        <Text style={modal.smallValue}>₹{fmt(selectedOrder.subtotal)}</Text>
                      </View>
                      {selectedOrder.discount_amount > 0 && (
                        <View style={modal.smallRow}>
                          <Text style={modal.smallLabel}>
                            Discount {selectedOrder.discount_pct > 0 ? `(${selectedOrder.discount_pct}%)` : ''}
                          </Text>
                          <Text style={[modal.smallValue, { color: '#EF4444' }]}>-₹{fmt(selectedOrder.discount_amount)}</Text>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              </ViewShot>

              {/* Status Actions */}
              <View style={modal.actionsSection}>
                <Text style={modal.sectionTitle}>UPDATE STATUS</Text>
                <View style={modal.statusBtnGrid}>
                  {selectedOrder?.status === 'Placed' && (
                    <TouchableOpacity style={[modal.actionBtn, { backgroundColor: '#8B5CF6' }]} onPress={() => updateOrderStatus(selectedOrder.id, 'Packed')} disabled={updatingStatus}>
                      <Text style={modal.actionBtnText}>Mark as Packed</Text>
                    </TouchableOpacity>
                  )}
                  {selectedOrder?.status === 'Packed' && (
                    <TouchableOpacity style={[modal.actionBtn, { backgroundColor: '#3B82F6' }]} onPress={() => updateOrderStatus(selectedOrder.id, 'Shipped')} disabled={updatingStatus}>
                      <Text style={modal.actionBtnText}>Mark as Shipped</Text>
                    </TouchableOpacity>
                  )}
                  {selectedOrder?.status === 'Shipped' && (
                    <TouchableOpacity style={[modal.actionBtn, { backgroundColor: '#F59E0B' }]} onPress={() => updateOrderStatus(selectedOrder.id, 'Out for Delivery')} disabled={updatingStatus}>
                      <Text style={modal.actionBtnText}>Mark as Out for Delivery</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Delivery Agent Assignment */}
              {(selectedOrder?.status === 'Packed' || selectedOrder?.status === 'Shipped' || selectedOrder?.status === 'Out for Delivery') && deliveryAgents.length > 0 && (
                <View style={modal.actionsSection}>
                  <Text style={modal.sectionTitle}>
                    {selectedOrder?.assignedAgent ? 'UPDATE DELIVERY AGENT' : 'ASSIGN DELIVERY AGENT'}
                  </Text>
                  {deliveryAgents.map(agent => (
                    <TouchableOpacity
                      key={agent.id}
                      style={[
                        modal.agentItem,
                        selectedOrder?.assignedAgent?.id === agent.id && { borderColor: '#0EA5E9', backgroundColor: '#F0F9FF' }
                      ]}
                      onPress={() => assignAgent(selectedOrder.id, agent.id)}
                    >
                      <View>
                        <Text style={modal.agentName}>{agent.name}</Text>
                        <Text style={modal.agentPhone}>{agent.phone}</Text>
                      </View>
                      <Feather 
                        name={selectedOrder?.assignedAgent?.id === agent.id ? "check-circle" : "user-plus"} 
                        size={18} 
                        color={selectedOrder?.assignedAgent?.id === agent.id ? "#059669" : "#0EA5E9"} 
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <TouchableOpacity style={modal.shareBtn} onPress={() => {
                 try {
                   if (!receiptRef.current) return;
                   (receiptRef.current as any).capture().then((uri: string) => {
                     Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share Receipt' });
                   });
                 } catch (e) {
                   Alert.alert('Error', 'Could not share receipt.');
                 }
              }}>
                <Feather name="share-2" size={18} color="#FFF" style={{ marginRight: 8 }} />
                <Text style={modal.shareBtnText}>Share Bill Receipt</Text>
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
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  tabBar: { backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  tabsInner: { paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  tabItem: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F3F4F6' },
  activeTabItem: { backgroundColor: '#0EA5E9' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  activeTabText: { color: '#FFF' },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  orderCard: { backgroundColor: '#FFF', borderRadius: 16, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderId: { fontSize: 15, fontWeight: '700', color: '#111827' },
  orderDate: { fontSize: 12, color: '#6B7280', marginTop: 4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText: { fontSize: 12, fontWeight: '700' },
  divider: { height: 1, backgroundColor: '#F3F4F6', marginVertical: 12 },
  orderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  totalLabel: { fontSize: 12, color: '#6B7280', fontWeight: '500' },
  orderTotal: { fontSize: 18, fontWeight: '800', color: '#0EA5E9' },
  customerName: { fontSize: 14, fontWeight: '700', color: '#1F2937' },
  customerPhone: { fontSize: 12, color: '#6B7280' },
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
  customerSection: { marginBottom: 20, paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  agentRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  agentIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F0F9FF', alignItems: 'center', justifyContent: 'center' },
  customerName: { fontSize: 16, fontWeight: '700', color: '#111827' },
  customerPhone: { fontSize: 14, color: '#6B7280', marginTop: 2 },
  addressLabel: { fontSize: 12, fontWeight: '700', color: '#9CA3AF', marginTop: 8, textTransform: 'uppercase' },
  addressText: { fontSize: 13, color: '#374151', marginTop: 4, lineHeight: 18 },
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
  actionsSection: { marginTop: 24 },
  statusBtnGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionBtn: { flex: 1, minWidth: '45%', paddingVertical: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actionBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  agentItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', padding: 12, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: '#E5E7EB' },
  agentName: { fontSize: 14, fontWeight: '600', color: '#111827' },
  agentPhone: { fontSize: 12, color: '#6B7280' },
  footerNote: { textAlign: 'center', fontSize: 12, color: '#9CA3AF', marginTop: 30 },
  shareBtn: { backgroundColor: '#374151', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 16, borderRadius: 14, marginTop: 20, marginBottom: 40 },
  shareBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  loaderOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
});
