import { Feather, Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../store/authStore';

interface Order {
  id: string;
  status: string;
  total: number;
  created_at: string;
  delivery_address: any;
  customer?: {
    full_name: string;
    phone: string;
  };
  items?: any[];
}

export default function AgentDashboard() {
  const { user, tenant, logout } = useAuthStore();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<'Active' | 'Completed'>('Active');
  const [loadingItems, setLoadingItems] = useState(false);
  
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [showProofModal, setShowProofModal] = useState(false);
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchAssignedOrders();
    }, [user, activeTab])
  );

  const fetchAssignedOrders = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      // 1. Find orders where this agent is assigned to at least one item
      const { data, error } = await supabase
        .from('orders')
        .select(`
          id, status, total, created_at, delivery_address,
          customer:users (full_name, phone),
          order_items!inner(id, delivery_agent_id, status)
        `)
        .eq('order_items.delivery_agent_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // 2. Filter by tab
      const filtered = (data || []).filter((o: any) => {
        const isCompleted = o.status === 'Delivered';
        return activeTab === 'Completed' ? isCompleted : !isCompleted;
      });

      // 3. Deduplicate (PostgreSQL join might return multiple rows per order)
      const unique = Array.from(new Map(filtered.map(item => [item.id, item])).values());

      setOrders(unique as any);
    } catch (e: any) {
      console.error('Error fetching agent orders:', e);
      Alert.alert('Error', 'Could not load your deliveries.');
    } finally {
      setLoading(false);
    }
  };

  const getCustomerName = (c: any) => {
    if (!c) return 'Guest Customer';
    if (Array.isArray(c)) return c[0]?.full_name || 'Guest Customer';
    return c.full_name || 'Guest Customer';
  };

  const getCustomerPhone = (c: any) => {
    if (!c) return '';
    if (Array.isArray(c)) return c[0]?.phone || '';
    return c.phone || '';
  };

  const handleUpdateStatus = async (orderId: string, newStatus: string) => {
    try {
      setSubmitting(true);
      
      // 1. Update status for all items assigned to THIS agent in this order
      const { error: itemError } = await supabase
        .from('order_items')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('order_id', orderId)
        .eq('delivery_agent_id', user?.id);

      if (itemError) throw itemError;

      // 2. Check if ALL items in the order have reached this level to update global status
      const { data: allItems } = await supabase
        .from('order_items')
        .select('status')
        .eq('order_id', orderId);

      const statusHierarchy: Record<string, number> = {
        'placed': 0, 'packed': 1, 'agent assigned': 1, 'shipped': 2, 'out for delivery': 3, 'delivered': 4
      };
      const targetLevel = statusHierarchy[newStatus.toLowerCase()] || 0;
      const allReached = (allItems || []).every(i => {
        const s = (i.status || 'placed').toLowerCase();
        return (statusHierarchy[s] || 0) >= targetLevel;
      });

      if (allReached) {
        const { error: orderError } = await supabase
          .from('orders')
          .update({ status: newStatus, updated_at: new Date().toISOString() })
          .eq('id', orderId);
        if (orderError) throw orderError;
      }

      // 3. Insert tracking record
      await supabase.from('delivery_tracking').insert({
        order_id: orderId,
        agent_id: user?.id,
        status: newStatus,
        notes: allReached 
          ? `Status updated to ${newStatus} by agent ${user?.full_name}. Global status synced.`
          : `Items updated to ${newStatus} by agent ${user?.full_name}. Waiting for other items.`
      });

      Alert.alert('Success', `Items marked as ${newStatus}`);
      if (selectedOrder) {
        setSelectedOrder({ 
          ...selectedOrder, 
          status: allReached ? newStatus : selectedOrder.status 
        });
      }
      fetchAssignedOrders();
    } catch (e) {
      console.error('Error updating status:', e);
      Alert.alert('Error', 'Failed to update status');
    } finally {
      setSubmitting(false);
    }
  };

  const fetchOrderItems = async (item: Order) => {
    setLoadingItems(true);
    try {
      const { data, error } = await supabase
        .from('order_items')
        .select('quantity, price_at_purchase, products(name)')
        .eq('order_id', item.id);
      
      if (error) throw error;
      
      const itemsWithDetails = (data || []).map((oi: any) => ({
        ...oi,
        productName: oi.products?.name || (Array.isArray(oi.products) ? oi.products[0]?.name : 'Unknown Product'),
        price: oi.price_at_purchase || 0
      }));

      setSelectedOrder({ ...item, items: itemsWithDetails });
    } catch (e) {
      console.error('Error fetching items:', e);
    } finally {
      setLoadingItems(false);
    }
  };

  const handleCompleteDelivery = async () => {
    if (otp !== '1234') { // Mock OTP check
      Alert.alert('Invalid OTP', 'Please enter the correct delivery OTP (Try 1234)');
      return;
    }

    setSubmitting(true);
    try {
      const orderId = selectedOrder?.id;
      if (!orderId) return;

      // 1. Update status for all items assigned to THIS agent in this order
      const { error: itemError } = await supabase
        .from('order_items')
        .update({ status: 'Delivered', updated_at: new Date().toISOString() })
        .eq('order_id', orderId)
        .eq('delivery_agent_id', user?.id);

      if (itemError) throw itemError;

      // 2. Check if ALL items in the order are delivered
      const { data: allItems } = await supabase
        .from('order_items')
        .select('status')
        .eq('order_id', orderId);
      
      const statusHierarchy: Record<string, number> = {
        'placed': 0, 'packed': 1, 'agent assigned': 1, 'shipped': 2, 'out for delivery': 3, 'delivered': 4
      };

      const minStatus = Math.min(...(allItems || []).map(i => statusHierarchy[(i.status || 'placed').toLowerCase()] || 0));
      
      if (minStatus >= 4) {
        const { error: orderError } = await supabase
          .from('orders')
          .update({ status: 'Delivered', updated_at: new Date().toISOString() })
          .eq('id', orderId);
        if (orderError) throw orderError;
      }

      // 3. Insert tracking record
      await supabase.from('delivery_tracking').insert({
        order_id: orderId,
        agent_id: user?.id,
        status: 'Delivered',
        notes: minStatus >= 4
          ? `Delivery completed by agent ${user?.full_name}. OTP verified. Global status set to Delivered.`
          : `Items delivered by agent ${user?.full_name}. OTP verified. Waiting for other items in order.`
      });

      setShowProofModal(false);
      setShowDetail(false);
      Alert.alert('Success', 'Delivery recorded successfully!');
      fetchAssignedOrders();
    } catch (e) {
      console.error('Error completing delivery:', e);
      Alert.alert('Error', 'Failed to complete delivery');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    logout();
    router.replace('/');
  };

  const fmtDate = (iso: string) => {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
    });
  };

  const renderOrder = ({ item }: { item: Order }) => (
    <TouchableOpacity 
      style={styles.orderCard} 
      onPress={() => { 
        setSelectedOrder(item); 
        setShowDetail(true); 
        fetchOrderItems(item);
      }}
    >
      <View style={styles.orderHeader}>
        <View>
          <Text style={styles.orderId}>Order #{item.id.slice(0, 8).toUpperCase()}</Text>
          <Text style={styles.orderDate}>{fmtDate(item.created_at)}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: item.status === 'Delivered' ? '#D1FAE5' : '#DBEAFE' }]}>
          <Text style={[styles.statusText, { color: item.status === 'Delivered' ? '#059669' : '#1D4ED8' }]}>{item.status}</Text>
        </View>
      </View>
      
      <View style={styles.customerInfo}>
        <Feather name="user" size={14} color="#6B7280" />
        <Text style={styles.customerName}>{getCustomerName(item.customer)}</Text>
      </View>
      
      <View style={styles.addressInfo}>
        <Feather name="map-pin" size={14} color="#6B7280" />
        <Text style={styles.addressText} numberOfLines={1}>{item.delivery_address?.address_line1 || 'N/A'}</Text>
      </View>

      <View style={styles.orderFooter}>
        <View>
          <Text style={styles.collectLabel}>CASH TO COLLECT</Text>
          <Text style={styles.totalText}>₹{item.total.toLocaleString()}</Text>
        </View>
        <View style={styles.viewDetailsBtn}>
          <Text style={styles.viewDetailsText}>Details</Text>
          <Feather name="chevron-right" size={16} color="#0EA5E9" />
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.welcome}>Delivery Partner</Text>
          <Text style={styles.name}>{user?.full_name}</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
          <Feather name="log-out" size={18} color="#EF4444" />
        </TouchableOpacity>
      </View>

      <View style={styles.tabContainer}>
        {['Active', 'Completed'].map((tab: any) => (
          <TouchableOpacity 
            key={tab} 
            onPress={() => setActiveTab(tab)}
            style={[styles.tab, activeTab === tab && styles.activeTab]}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0EA5E9" />
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.center}>
          <Feather name="package" size={48} color="#D1D5DB" />
          <Text style={styles.emptyText}>No {activeTab.toLowerCase()} orders</Text>
        </View>
      ) : (
        <FlatList
          data={orders}
          renderItem={renderOrder}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          refreshing={loading}
          onRefresh={fetchAssignedOrders}
        />
      )}

      {/* Order Detail Modal */}
      <Modal visible={showDetail} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Delivery Details</Text>
              <TouchableOpacity onPress={() => setShowDetail(false)}>
                <Feather name="x" size={24} color="#374151" />
              </TouchableOpacity>
            </View>

            {selectedOrder && (
              <ScrollView style={styles.modalBody}>
                <View style={styles.infoSection}>
                  <Text style={styles.sectionLabel}>CUSTOMER</Text>
                  <Text style={styles.customerLabel}>{getCustomerName(selectedOrder.customer)}</Text>
                  <TouchableOpacity style={styles.phoneRow} onPress={() => Alert.alert('Call', 'Dialing ' + getCustomerPhone(selectedOrder.customer))}>
                    <Feather name="phone" size={16} color="#0EA5E9" />
                    <Text style={styles.phoneText}>{getCustomerPhone(selectedOrder.customer)}</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.infoSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionLabel}>DELIVERY ADDRESS</Text>
                    <TouchableOpacity 
                      style={styles.navBtn} 
                      onPress={() => Alert.alert('Navigate', 'Opening Maps for ' + selectedOrder.delivery_address?.pincode)}
                    >
                      <Feather name="navigation" size={14} color="#0EA5E9" />
                      <Text style={styles.navBtnText}>Navigate</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.addressDetail}>
                    {selectedOrder.delivery_address?.name}{"\n"}
                    {selectedOrder.delivery_address?.address_line1}{"\n"}
                    {selectedOrder.delivery_address?.city}, {selectedOrder.delivery_address?.state} - {selectedOrder.delivery_address?.pincode}
                  </Text>
                </View>

                <View style={styles.infoSection}>
                  <Text style={styles.sectionLabel}>ORDER STATUS</Text>
                  <View style={styles.statusRow}>
                    <View style={[styles.statusBadgeLarge, { backgroundColor: selectedOrder.status === 'Delivered' ? '#D1FAE5' : '#DBEAFE' }]}>
                      <Text style={[styles.statusTextLarge, { color: selectedOrder.status === 'Delivered' ? '#059669' : '#1D4ED8' }]}>{selectedOrder.status}</Text>
                    </View>
                    <View style={styles.paymentBadge}>
                      <MaterialIcons name="payments" size={16} color="#059669" />
                      <Text style={styles.paymentBadgeText}>Cash on Delivery</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.infoSection}>
                  <Text style={styles.sectionLabel}>ITEMS TO DELIVER</Text>
                  {loadingItems ? (
                    <ActivityIndicator size="small" color="#0EA5E9" />
                  ) : (
                    <View style={styles.itemsList}>
                      {selectedOrder.items?.map((item, idx) => (
                        <View key={idx} style={styles.itemRowDetail}>
                          <View style={styles.itemInfoCol}>
                            <Text style={styles.itemTitleDetail}>{item.productName}</Text>
                            <Text style={styles.itemSubDetail}>{item.quantity} units x ₹{item.price.toLocaleString()}</Text>
                          </View>
                          <Text style={styles.itemTotalDetail}>₹{(item.quantity * item.price).toLocaleString()}</Text>
                        </View>
                      ))}
                      <View style={styles.itemDivider} />
                      <View style={styles.collectionSummary}>
                        <View>
                          <Text style={styles.collectionLabel}>TOTAL AMOUNT TO COLLECT</Text>
                          <Text style={styles.collectionValue}>₹{selectedOrder.total.toLocaleString()}</Text>
                        </View>
                        <View style={styles.cashIconWrap}>
                          <MaterialIcons name="account-balance-wallet" size={24} color="#059669" />
                        </View>
                      </View>
                    </View>
                  )}
                </View>

                {activeTab === 'Active' && (
                  <View style={styles.actionSection}>
                    {selectedOrder.status === 'Shipped' ? (
                      <TouchableOpacity 
                        style={styles.primaryBtn} 
                        onPress={() => handleUpdateStatus(selectedOrder.id, 'Out for Delivery')}
                        disabled={submitting}
                      >
                        {submitting ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryBtnText}>Start Delivery</Text>}
                      </TouchableOpacity>
                    ) : selectedOrder.status === 'Out for Delivery' ? (
                      <TouchableOpacity 
                        style={[styles.primaryBtn, { backgroundColor: '#10B981' }]} 
                        onPress={() => { setOtp(''); setShowProofModal(true); }}
                      >
                        <Text style={styles.primaryBtnText}>Mark as Delivered</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.infoNote}>
                        <Feather name="info" size={16} color="#6B7280" />
                        <Text style={styles.infoNoteText}>
                          You can start delivery once the seller marks the order as Shipped.
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* OTP / Proof Modal */}
      <Modal visible={showProofModal} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.otpCard}>
            <Text style={styles.otpTitle}>Complete Delivery</Text>
            <Text style={styles.otpSubtitle}>Ask the customer for the 4-digit OTP to verify delivery.</Text>
            
            <TextInput
              style={styles.otpInput}
              placeholder="Enter OTP (e.g. 1234)"
              keyboardType="numeric"
              maxLength={4}
              value={otp}
              onChangeText={setOtp}
            />

            <TouchableOpacity style={styles.proofBtn}>
              <Feather name="camera" size={20} color="#0EA5E9" />
              <Text style={styles.proofText}>Take Photo Proof</Text>
            </TouchableOpacity>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowProofModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.confirmBtn, otp.length !== 4 && { opacity: 0.5 }]} 
                onPress={handleCompleteDelivery}
                disabled={otp.length !== 4 || submitting}
              >
                {submitting ? <ActivityIndicator color="#FFF" /> : <Text style={styles.confirmBtnText}>Verify & Deliver</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    padding: 20, 
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB'
  },
  welcome: { fontSize: 12, color: '#6B7280', textTransform: 'uppercase', letterSpacing: 1 },
  name: { fontSize: 18, fontWeight: '800', color: '#111827' },
  logoutBtn: { padding: 8, backgroundColor: '#FEE2E2', borderRadius: 10 },
  
  tabContainer: { flexDirection: 'row', backgroundColor: '#FFF', padding: 4, margin: 16, borderRadius: 12 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  activeTab: { backgroundColor: '#0EA5E9' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  activeTabText: { color: '#FFF' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyText: { marginTop: 12, color: '#9CA3AF', fontSize: 16 },

  list: { padding: 16 },
  orderCard: { 
    backgroundColor: '#FFF', 
    borderRadius: 16, 
    padding: 16, 
    marginBottom: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2
  },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  orderId: { fontSize: 14, fontWeight: '700', color: '#111827' },
  orderDate: { fontSize: 12, color: '#9CA3AF', marginTop: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusText: { fontSize: 11, fontWeight: '700' },
  customerInfo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  customerName: { fontSize: 14, color: '#374151', fontWeight: '500' },
  addressInfo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  addressText: { fontSize: 13, color: '#6B7280', flex: 1 },
  orderFooter: { borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  collectLabel: { fontSize: 10, color: '#9CA3AF', fontWeight: '700', marginBottom: 2 },
  totalText: { fontSize: 18, fontWeight: '800', color: '#111827' },
  viewDetailsBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F0F9FF', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  viewDetailsText: { fontSize: 13, color: '#0EA5E9', fontWeight: '700' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#FFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#111827' },
  modalBody: { marginBottom: 20 },
  infoSection: { marginBottom: 24 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#9CA3AF', marginBottom: 8, letterSpacing: 1 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  navBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F0F9FF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  navBtnText: { fontSize: 12, fontWeight: '700', color: '#0EA5E9' },
  customerLabel: { fontSize: 18, fontWeight: '700', color: '#111827' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  phoneText: { fontSize: 16, color: '#0EA5E9', fontWeight: '600' },
  addressDetail: { fontSize: 15, color: '#4B5563', lineHeight: 22 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusBadgeLarge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  statusTextLarge: { fontSize: 14, fontWeight: '700' },
  paymentBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#D1FAE5', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  paymentBadgeText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  
  itemsList: { backgroundColor: '#F9FAFB', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#F3F4F6' },
  itemRowDetail: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  itemInfoCol: { flex: 1 },
  itemTitleDetail: { fontSize: 14, fontWeight: '600', color: '#374151' },
  itemSubDetail: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  itemTotalDetail: { fontSize: 14, fontWeight: '700', color: '#111827' },
  itemDivider: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 12, borderStyle: 'dashed' },
  collectionSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  collectionLabel: { fontSize: 10, fontWeight: '700', color: '#6B7280', marginBottom: 4 },
  collectionValue: { fontSize: 20, fontWeight: '900', color: '#059669' },
  cashIconWrap: { backgroundColor: '#D1FAE5', padding: 10, borderRadius: 12 },

  itemText: { fontSize: 14, color: '#4B5563', marginBottom: 4 },
  actionSection: { marginTop: 10 },
  infoNote: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F9FAFB', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB' },
  infoNoteText: { flex: 1, fontSize: 13, color: '#6B7280', lineHeight: 18 },
  primaryBtn: { backgroundColor: '#0EA5E9', paddingVertical: 16, borderRadius: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },

  otpCard: { backgroundColor: '#FFF', margin: 20, borderRadius: 20, padding: 24, alignItems: 'center' },
  otpTitle: { fontSize: 20, fontWeight: '800', color: '#111827', marginBottom: 8 },
  otpSubtitle: { fontSize: 14, color: '#6B7280', textAlign: 'center', marginBottom: 24 },
  otpInput: { width: '100%', backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, fontSize: 24, fontWeight: 'bold', textAlign: 'center', marginBottom: 16 },
  proofBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderWidth: 1, borderColor: '#0EA5E9', borderRadius: 10, width: '100%', justifyContent: 'center', marginBottom: 20 },
  proofText: { color: '#0EA5E9', fontWeight: '600' },
  modalActions: { flexDirection: 'row', gap: 12, width: '100%' },
  cancelBtn: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  cancelBtnText: { color: '#6B7280', fontWeight: '600' },
  confirmBtn: { flex: 2, backgroundColor: '#10B981', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  confirmBtnText: { color: '#FFF', fontWeight: '700' },
});
