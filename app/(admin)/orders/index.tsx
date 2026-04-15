import { Feather, Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useRef, useState, useEffect } from 'react';
import {
  ActivityIndicator, Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
import DateTimePicker from '@react-native-community/datetimepicker';
import { supabase } from '../../../lib/supabase';

interface Order {
  id: string;
  total: number;
  subtotal: number;
  discount_amount: number;
  discount_pct: number;
  created_at: string;
  status: string;
  tenants: { name: string, id: string } | null;
  users: { full_name: string } | null;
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

export default function AdminOrdersList() {
  const router = useRouter();
  const receiptRef = useRef<ViewShot>(null);

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  // Filters State
  const [tenants, setTenants] = useState<any[]>([]);
  const [sellers, setSellers] = useState<any[]>([]);
  const [selectedTenant, setSelectedTenant] = useState<string>('all');
  const [selectedSeller, setSelectedSeller] = useState<string>('all');
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [showTenantModal, setShowTenantModal] = useState(false);
  const [showSellerModal, setShowSellerModal] = useState(false);

  const [showDetail, setShowDetail] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    fetchMetadata();
    fetchOrders(0, true);
  }, []);

  const fetchMetadata = async () => {
    try {
      const { data: tenantsData } = await supabase.from('tenants').select('id, name').order('name');
      setTenants(tenantsData || []);
    } catch (e) {
      console.error('Error fetching metadata:', e);
    }
  };

  const fetchSellers = async (tenantId: string) => {
    if (tenantId === 'all') {
      setSellers([]);
      setSelectedSeller('all');
      return;
    }
    try {
      const { data: sellersData } = await supabase
        .from('users')
        .select('id, full_name')
        .eq('tenant_id', tenantId)
        .eq('role', 'seller')
        .order('full_name');
      setSellers(sellersData || []);
    } catch (e) {
      console.error('Error fetching sellers:', e);
    }
  };

  useEffect(() => {
    fetchSellers(selectedTenant);
    fetchOrders(0, true);
  }, [selectedTenant, selectedSeller, startDate, endDate]);

  const fetchOrders = async (pageNum: number, refresh = false) => {
    if (refresh) setLoading(true);

    try {
      const pageSize = 20;
      const from = pageNum * pageSize;
      const to = from + pageSize - 1;

      let query = supabase
        .from('orders')
        .select(`
          id, 
          total, 
          subtotal, 
          discount_amount, 
          discount_pct, 
          created_at, 
          status,
          tenants ( id, name ),
          users ( full_name )
        `);

      if (selectedTenant !== 'all') {
        query = query.eq('tenant_id', selectedTenant);
      }

      if (startDate) {
        query = query.gte('created_at', startDate.toISOString());
      }
      if (endDate) {
        const endDay = new Date(endDate);
        endDay.setHours(23, 59, 59, 999);
        query = query.lte('created_at', endDay.toISOString());
      }

      if (selectedSeller !== 'all') {
        const { data: sellerOrderIds } = await supabase
          .from('order_items')
          .select('order_id, products!inner(seller_id)')
          .eq('products.seller_id', selectedSeller);
        
        const ids = [...new Set((sellerOrderIds || []).map(i => i.order_id))];
        if (ids.length > 0) {
          query = query.in('id', ids);
        } else {
          query = query.eq('id', '00000000-0000-0000-0000-000000000000');
        }
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;

      if (refresh) {
        setOrders(data as any || []);
      } else {
        setOrders(prev => [...prev, ...(data as any || [])]);
      }

      setHasMore((data || []).length === pageSize);
      setPage(pageNum);
    } catch (e: any) {
      console.error(e);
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
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>All Orders</Text>
        </View>
        <View style={styles.headerBtn} /> 
      </View>

      {/* Filters Section */}
      <View style={styles.filterSection}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {/* Tenant Filter */}
          <TouchableOpacity 
            style={[styles.filterChip, selectedTenant !== 'all' && styles.filterChipActive]} 
            onPress={() => setShowTenantModal(true)}
          >
            <Text style={[styles.filterChipText, selectedTenant !== 'all' && styles.filterChipTextActive]}>
              Tenant: {selectedTenant === 'all' ? 'All' : tenants.find(t => t.id === selectedTenant)?.name || 'All'}
            </Text>
            <Ionicons name="chevron-down" size={14} color={selectedTenant !== 'all' ? '#fff' : '#6B7280'} style={{ marginLeft: 4 }} />
          </TouchableOpacity>

          {/* Seller Filter */}
          <TouchableOpacity 
            style={[styles.filterChip, selectedSeller !== 'all' && styles.filterChipActive, selectedTenant === 'all' && { opacity: 0.5 }]} 
            onPress={() => selectedTenant !== 'all' && setShowSellerModal(true)}
            disabled={selectedTenant === 'all'}
          >
            <Text style={[styles.filterChipText, selectedSeller !== 'all' && styles.filterChipTextActive]}>
              Seller: {selectedSeller === 'all' ? 'All' : sellers.find(s => s.id === selectedSeller)?.full_name || 'All'}
            </Text>
            <Ionicons name="chevron-down" size={14} color={selectedSeller !== 'all' ? '#fff' : '#6B7280'} style={{ marginLeft: 4 }} />
          </TouchableOpacity>

          {/* Date Range */}
          <TouchableOpacity 
            style={[styles.filterChip, (startDate || endDate) && styles.filterChipActive]} 
            onPress={() => setShowStartPicker(true)}
          >
            <Ionicons name="calendar-outline" size={14} color={(startDate || endDate) ? '#fff' : '#6B7280'} style={{ marginRight: 4 }} />
            <Text style={[styles.filterChipText, (startDate || endDate) && styles.filterChipTextActive]}>
              {startDate ? startDate.toLocaleDateString() : 'Start'} - {endDate ? endDate.toLocaleDateString() : 'End'}
            </Text>
          </TouchableOpacity>

          {/* Reset Filters */}
          {(selectedTenant !== 'all' || startDate || endDate) && (
            <TouchableOpacity 
              style={styles.resetBtn} 
              onPress={() => {
                setSelectedTenant('all');
                setSelectedSeller('all');
                setStartDate(null);
                setEndDate(null);
              }}
            >
              <Text style={styles.resetBtnText}>Reset</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>

      {showStartPicker && (
        <DateTimePicker
          value={startDate || new Date()}
          mode="date"
          display="default"
          onChange={(event, date) => {
            setShowStartPicker(false);
            if (date) {
              setStartDate(date);
              setShowEndPicker(true);
            }
          }}
        />
      )}

      {showEndPicker && (
        <DateTimePicker
          value={endDate || new Date()}
          mode="date"
          display="default"
          onChange={(event, date) => {
            setShowEndPicker(false);
            if (date) setEndDate(date);
          }}
        />
      )}

      {/* Tenant Selection Modal */}
      <Modal visible={showTenantModal} transparent animationType="fade">
        <View style={modalStyles.overlay}>
          <View style={modalStyles.pickerContainer}>
            <Text style={modalStyles.pickerTitle}>Select Tenant</Text>
            <ScrollView>
              <TouchableOpacity 
                style={modalStyles.pickerItem} 
                onPress={() => { setSelectedTenant('all'); setShowTenantModal(false); }}
              >
                <Text style={modalStyles.pickerItemText}>All Tenants</Text>
              </TouchableOpacity>
              {tenants.map(t => (
                <TouchableOpacity 
                  key={t.id} 
                  style={modalStyles.pickerItem} 
                  onPress={() => { setSelectedTenant(t.id); setShowTenantModal(false); }}
                >
                  <Text style={modalStyles.pickerItemText}>{t.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={modalStyles.closeBtn} onPress={() => setShowTenantModal(false)}>
              <Text style={modalStyles.closeBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Seller Selection Modal */}
      <Modal visible={showSellerModal} transparent animationType="fade">
        <View style={modalStyles.overlay}>
          <View style={modalStyles.pickerContainer}>
            <Text style={modalStyles.pickerTitle}>Select Seller</Text>
            <ScrollView>
              <TouchableOpacity 
                style={modalStyles.pickerItem} 
                onPress={() => { setSelectedSeller('all'); setShowSellerModal(false); }}
              >
                <Text style={modalStyles.pickerItemText}>All Sellers</Text>
              </TouchableOpacity>
              {sellers.map(s => (
                <TouchableOpacity 
                  key={s.id} 
                  style={modalStyles.pickerItem} 
                  onPress={() => { setSelectedSeller(s.id); setShowSellerModal(false); }}
                >
                  <Text style={modalStyles.pickerItemText}>{s.full_name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={modalStyles.closeBtn} onPress={() => setShowSellerModal(false)}>
              <Text style={modalStyles.closeBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {loading && orders.length === 0 ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#0066FF" />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item: o }) => (
            <TouchableOpacity style={styles.orderCard} onPress={() => fetchOrderDetail(o)}>
              <View style={styles.orderTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderTenant}>{o.tenants?.name || 'Unknown Tenant'}</Text>
                  <Text style={styles.orderId}>#{o.id.slice(0, 8).toUpperCase()}</Text>
                  <Text style={styles.orderDate}>{fmtFull(o.created_at)}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: o.status === 'completed' || o.status === 'Delivered' ? '#D1FAE5' : '#FEF3C7' }]}>
                  <Text style={[styles.statusText, { color: o.status === 'completed' || o.status === 'Delivered' ? '#059669' : '#D97706' }]}>{o.status}</Text>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.orderFooter}>
                <View>
                  <Text style={styles.totalLabel}>Customer</Text>
                  <Text style={styles.customerName}>{o.users?.full_name || 'Anonymous'}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.totalLabel}>Total Amount</Text>
                  <Text style={styles.orderTotal}>₹{fmt(o.total)}</Text>
                </View>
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
          ListFooterComponent={() => hasMore ? <ActivityIndicator style={{ margin: 20 }} color="#0066FF" /> : null}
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
                    <Feather name="shopping-bag" size={32} color="#0066FF" />
                    <Text style={{ fontSize: 18, fontWeight: '800', marginTop: 8 }}>ShopGrid Admin</Text>
                    <Text style={{ fontSize: 12, color: '#6B7280' }}>Order #{selectedOrder?.id?.slice(0, 8).toUpperCase()}</Text>
                    <Text style={{ fontSize: 11, color: '#9CA3AF' }}>{selectedOrder ? fmtFull(selectedOrder.created_at) : ''}</Text>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#0066FF', marginTop: 4 }}>
                      Tenant: {selectedOrder?.tenants?.name || 'Unknown'}
                    </Text>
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

                  {selectedOrder?.subtotal > 0 && (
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

                  <Text style={modal.footerNote}>Platform Administrative View</Text>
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
  filterSection: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  filterScroll: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  filterChip: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#F3F4F6', 
    paddingHorizontal: 12, 
    paddingVertical: 8, 
    borderRadius: 20, 
    borderWidth: 1, 
    borderColor: '#E5E7EB' 
  },
  filterChipActive: { backgroundColor: '#0066FF', borderColor: '#0066FF' },
  filterChipText: { fontSize: 13, color: '#4B5563', fontWeight: '500' },
  filterChipTextActive: { color: '#fff' },
  resetBtn: { paddingVertical: 8, paddingHorizontal: 4 },
  resetBtnText: { fontSize: 13, color: '#0066FF', fontWeight: '600' },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  orderCard: { backgroundColor: '#FFF', borderRadius: 16, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderTenant: { fontSize: 14, fontWeight: '800', color: '#0066FF', marginBottom: 2 },
  orderId: { fontSize: 15, fontWeight: '700', color: '#111827' },
  orderDate: { fontSize: 12, color: '#6B7280', marginTop: 4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText: { fontSize: 12, fontWeight: '700' },
  divider: { height: 1, backgroundColor: '#F3F4F6', marginVertical: 12 },
  orderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 12, color: '#6B7280', fontWeight: '500' },
  customerName: { fontSize: 14, fontWeight: '600', color: '#374151' },
  orderTotal: { fontSize: 18, fontWeight: '800', color: '#0066FF' },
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
  totalValueText: { fontSize: 20, fontWeight: '800', color: '#0066FF' },
  smallRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  smallLabel: { fontSize: 13, color: '#6B7280' },
  smallValue: { fontSize: 13, color: '#374151', fontWeight: '500' },
  footerNote: { textAlign: 'center', fontSize: 12, color: '#9CA3AF', marginTop: 30 },
  shareBtn: { backgroundColor: '#0066FF', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 16, borderRadius: 14, marginTop: 20 },
  shareBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  loaderOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
});

const modalStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  pickerContainer: { backgroundColor: '#fff', borderRadius: 16, maxHeight: '70%', padding: 20 },
  pickerTitle: { fontSize: 18, fontWeight: '700', marginBottom: 15, color: '#111827' },
  pickerItem: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  pickerItemText: { fontSize: 16, color: '#374151' },
  closeBtn: { marginTop: 15, alignItems: 'center', padding: 10 },
  closeBtnText: { color: '#EF4444', fontWeight: '600', fontSize: 16 },
});
