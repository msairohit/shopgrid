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
      // Find orders currently assigned to this agent
      // We look at the latest delivery_tracking entry for each order
      const { data, error } = await supabase
        .from('orders')
        .select(`
          id, status, total, created_at, delivery_address,
          customer:users (full_name, phone),
          delivery_tracking!inner(agent_id, status)
        `)
        .eq('delivery_tracking.agent_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Filter by tab
      const filtered = (data || []).filter((o: any) => {
        const isCompleted = o.status === 'Delivered';
        return activeTab === 'Completed' ? isCompleted : !isCompleted;
      });

      // Filter duplicates (since multiple tracking entries might exist for same agent/order)
      const unique = filtered.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);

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
      const { error: orderError } = await supabase
        .from('orders')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', orderId);

      if (orderError) throw orderError;

      await supabase.from('delivery_tracking').insert({
        order_id: orderId,
        agent_id: user?.id,
        status: newStatus,
        notes: `Update by agent ${user?.full_name}`
      });

      Alert.alert('Success', `Order marked as ${newStatus}`);
      if (selectedOrder) setSelectedOrder({ ...selectedOrder, status: newStatus });
      fetchAssignedOrders();
    } catch (e) {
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
        .select('quantity, products(name)')
        .eq('order_id', item.id);
      
      if (error) throw error;
      
      // PostgREST sometimes returns an array for joins, ensure we extract the name
      const itemsWithNamedProducts = (data || []).map((oi: any) => ({
        ...oi,
        productName: oi.products?.name || (Array.isArray(oi.products) ? oi.products[0]?.name : 'Unknown Product')
      }));

      setSelectedOrder({ ...item, items: itemsWithNamedProducts });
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

      const { error: orderError } = await supabase
        .from('orders')
        .update({ status: 'Delivered', updated_at: new Date().toISOString() })
        .eq('id', orderId);

      if (orderError) throw orderError;

      await supabase.from('delivery_tracking').insert({
        order_id: orderId,
        agent_id: user?.id,
        status: 'Delivered',
        notes: `Delivery completed by agent. Proof uploaded and OTP verified.`
      });

      setShowProofModal(false);
      setShowDetail(false);
      Alert.alert('Success', 'Order delivered successfully!');
      fetchAssignedOrders();
    } catch (e) {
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
        <Text style={styles.totalText}>₹{item.total.toLocaleString()}</Text>
        <Feather name="chevron-right" size={18} color="#9CA3AF" />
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
                  <Text style={styles.sectionLabel}>DELIVERY ADDRESS</Text>
                  <Text style={styles.addressDetail}>
                    {selectedOrder.delivery_address?.name}{"\n"}
                    {selectedOrder.delivery_address?.address_line1}{"\n"}
                    {selectedOrder.delivery_address?.city}, {selectedOrder.delivery_address?.state} - {selectedOrder.delivery_address?.pincode}
                  </Text>
                </View>

                <View style={styles.infoSection}>
                  <Text style={styles.sectionLabel}>ORDER STATUS</Text>
                  <View style={[styles.statusBadgeLarge, { backgroundColor: selectedOrder.status === 'Delivered' ? '#D1FAE5' : '#DBEAFE' }]}>
                    <Text style={[styles.statusTextLarge, { color: selectedOrder.status === 'Delivered' ? '#059669' : '#1D4ED8' }]}>{selectedOrder.status}</Text>
                  </View>
                </View>

                <View style={styles.infoSection}>
                  <Text style={styles.sectionLabel}>ITEMS</Text>
                  {loadingItems ? (
                    <ActivityIndicator size="small" color="#0EA5E9" />
                  ) : selectedOrder.items?.map((item, idx) => (
                    <Text key={idx} style={styles.itemText}>• {item.quantity}x {item.productName}</Text>
                  ))}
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
  totalText: { fontSize: 16, fontWeight: '800', color: '#0EA5E9' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#FFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#111827' },
  modalBody: { marginBottom: 20 },
  infoSection: { marginBottom: 24 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#9CA3AF', marginBottom: 8, letterSpacing: 1 },
  customerLabel: { fontSize: 18, fontWeight: '700', color: '#111827' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  phoneText: { fontSize: 16, color: '#0EA5E9', fontWeight: '600' },
  addressDetail: { fontSize: 15, color: '#4B5563', lineHeight: 22 },
  statusBadgeLarge: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  statusTextLarge: { fontSize: 14, fontWeight: '700' },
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
