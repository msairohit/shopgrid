import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useOrderStore } from '@/store/orderStore';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';

// Interface now partially managed by orderStore.ts

const TABS = ['Placed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'POS Orders', 'All'];
const TAB_ICONS: any = {
  'Placed': 'time-outline',
  'Packed': 'cube-outline',
  'Shipped': 'paper-plane-outline',
  'Out for Delivery': 'bicycle-outline',
  'Delivered': 'checkmark-done-circle-outline',
  'POS Orders': 'storefront-outline',
  'All': 'apps-outline'
};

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
  const { filter, id } = useLocalSearchParams<{ filter?: string; id?: string }>();
  const { tenant, user } = useAuthStore();
  const receiptRef = useRef<ViewShot>(null);

  const { orders, loading, fetchOrders, lastFetched, updateStatus: storeUpdateStatus } = useOrderStore();
  const [internalLoading, setInternalLoading] = useState(!lastFetched);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const [showDetail, setShowDetail] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeTab, setActiveTab] = useState(filter === 'pending' ? 'Placed' : 'All');
  const [deliveryAgents, setDeliveryAgents] = useState<any[]>([]);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Sync activeTab with filter param if it changes
  useEffect(() => {
    if (filter === 'pending') {
      setActiveTab('Placed');
    } else if (filter === 'all') {
      setActiveTab('All');
    }
  }, [filter]);
  const [pickingAgentForItem, setPickingAgentForItem] = useState<string | null>(null);
  const [showGlobalAgentPicker, setShowGlobalAgentPicker] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchOrdersData(0, true);
      fetchDeliveryAgents();
    }, [tenant, activeTab, filter])
  );

  // Deep link: auto-open order if ID is provided
  useEffect(() => {
    if (id && orders.length > 0) {
      const order = orders.find(o => o.id === id);
      if (order) {
        fetchOrderDetail(order);
      }
    }
  }, [id, orders.length]);

  const fetchDeliveryAgents = async () => {
    if (!tenant?.id || !user?.id) return;

    try {
      // 1. Fetch agents LINKED specifically to this seller via junction table
      const { data, error } = await supabase
        .from('seller_delivery_partners')
        .select(`
          delivery_agents (*)
        `)
        .eq('seller_id', user.id);

      if (!error && data && data.length > 0) {
        setDeliveryAgents(data.map(item => item.delivery_agents).filter(Boolean));
        return;
      }

      // 2. Fallback: Fetch all tenant agents (Transition period or if not using specific partners)
      const { data: tenantAgents } = await supabase
        .from('delivery_agents')
        .select('*')
        .eq('tenant_id', String(tenant.id))
        .eq('is_active', true);

      setDeliveryAgents(tenantAgents || []);
    } catch (e) {
      console.error('Error fetching delivery agents:', e);
    }
  };

  const fetchOrdersData = async (pageNum: number, refresh = false) => {
    if (!tenant?.id) return;
    if (refresh) setRefreshing(true);

    try {
      await fetchOrders({
        tenantId: String(tenant.id),
        sellerId: String(user?.id)
      });
    } catch (e: any) {
      console.error('Error fetching orders:', e);
    } finally {
      setRefreshing(false);
      setInternalLoading(false);
    }
  };

  const fetchOrderDetail = async (order: any) => {
    setLoadingDetail(true);
    try {
      // 1. Fetch fresh order details
      const { data: freshOrder, error: orderErr } = await supabase
        .from('orders')
        .select('*, customer:users(full_name, phone)')
        .eq('id', order.id)
        .single();

      if (orderErr) throw orderErr;

      // 2. Fetch fresh items
      const { data: items, error: itemErr } = await supabase
        .from('order_items')
        .select(`
          id,
          quantity,
          price_at_purchase,
          original_price,
          discount_pct,
          status,
          delivery_agent_id,
          products!inner(name, seller_id)
        `)
        .eq('order_id', order.id)
        .eq('products.seller_id', user?.id);

      if (itemErr) throw itemErr;

      // 3. Fetch assigned agent from delivery_tracking
      const { data: tracker } = await supabase
        .from('delivery_tracking')
        .select('agent:delivery_agents(id, name, phone)')
        .eq('order_id', order.id)
        .not('agent_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      // 4. Update state ONCE to avoid flicker
      setOrderItems(items || []);
      setSelectedOrder({
        ...freshOrder,
        assignedAgent: tracker?.agent ? (tracker.agent as any) : null
      });
      setShowDetail(true);
    } catch (e: any) {
      console.error('Fetch order detail error:', e);
      Alert.alert('Error', 'Could not load order details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const updateItemStatus = async (itemId: string, newStatus: string) => {
    setUpdatingStatus(true);
    
    // 1. Optimistic Update Local State
    const originalItems = [...orderItems];
    const originalOrder = { ...selectedOrder };
    
    setOrderItems(prev => prev.map(i => i.id === itemId ? { ...i, status: newStatus } : i));

    try {
      // 2. Update DB for Item
      const { updateItemStatus: storeUpdateItemStatus, updateStatus: storeUpdateStatus } = useOrderStore.getState();
      await storeUpdateItemStatus(itemId, newStatus);

      // 3. AGGREGATE SYNC: Check ALL items for this order to decide if global status should move
      const { data: allItems } = await supabase
        .from('order_items')
        .select('status')
        .eq('order_id', selectedOrder.id);

      const statusHierarchy: Record<string, number> = {
         'placed': 0, 'packed': 1, 'agent assigned': 1, 'shipped': 2, 'out for delivery': 3, 'delivered': 4
      };
      
      const targetLevel = statusHierarchy[newStatus.toLowerCase()] || 0;
      const allReached = (allItems || []).every(i => {
         const s = (i.status || 'placed').toLowerCase();
         return (statusHierarchy[s] || 0) >= targetLevel;
      });

      if (allReached && (statusHierarchy[selectedOrder.status.toLowerCase()] || 0) < targetLevel) {
        await storeUpdateStatus(selectedOrder.id, newStatus);
      }

      // 4. Create tracking record
      await supabase.from('delivery_tracking').insert({
        order_id: selectedOrder.id,
        order_item_id: itemId,
        status: newStatus,
        agent_id: selectedOrder.assignedAgent?.id || null,
        notes: allReached ? `Item updated to ${newStatus}. All seller items now ${newStatus} or further.` : `Item updated to ${newStatus} by seller.`
      });

      // 5. Final sync from DB to ensure consistency
      await fetchOrderDetail(selectedOrder);
      fetchOrdersData(0); // Refresh list for tab counts
    } catch (e: any) {
      console.error('Update item status error:', e);
      setOrderItems(originalItems); // Rollback
      setSelectedOrder(originalOrder);
      Alert.alert('Error', 'Could not update item status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const updateOrderStatus = async (orderId: string, newStatus: string) => {
    if (!orderItems.length) return;
    setUpdatingStatus(true);
    
    const statusHierarchy: Record<string, number> = {
      'placed': 0, 'packed': 1, 'agent assigned': 1, 'shipped': 2, 'out for delivery': 3, 'delivered': 4
    };
    const targetLevel = statusHierarchy[newStatus.toLowerCase()] || 0;

    // 1. Optimistic Update (Only items with lower status)
    const originalOrder = { ...selectedOrder };
    const originalItems = [...orderItems];
    
    setOrderItems(prev => prev.map(i => {
      const currentLevel = statusHierarchy[(i.status || 'placed').toLowerCase()] || 0;
      if (currentLevel < targetLevel) {
        return { ...i, status: newStatus };
      }
      return i;
    }));
    setSelectedOrder(prev => prev ? { ...prev, status: newStatus } : prev);

    try {
      // 2. Update specific items in DB
      const itemsToUpdate = orderItems.filter(i => {
        const currentLevel = statusHierarchy[(i.status || 'placed').toLowerCase()] || 0;
        return currentLevel < targetLevel;
      });
      const itemIds = itemsToUpdate.map(i => i.id);

      if (itemIds.length > 0) {
        const { error: itemErr } = await supabase
          .from('order_items')
          .update({ status: newStatus, updated_at: new Date().toISOString() })
          .eq('order_id', orderId)
          .in('id', itemIds);

        if (itemErr) throw itemErr;
      }

      // 3. Update global order status ONLY if all items in the entire order have reached this level
      const { data: allOrderItems } = await supabase
        .from('order_items')
        .select('status')
        .eq('order_id', orderId);

      const allReached = (allOrderItems || []).every(i => {
        const currentLevel = statusHierarchy[(i.status || 'placed').toLowerCase()] || 0;
        return currentLevel >= targetLevel;
      });

      if (allReached) {
        const { updateStatus: storeUpdateStatus } = useOrderStore.getState();
        await storeUpdateStatus(orderId, newStatus);
      }

      // 4. Create global tracking record
      await supabase.from('delivery_tracking').insert({
        order_id: orderId,
        status: newStatus,
        agent_id: selectedOrder.assignedAgent?.id || null,
        notes: `Bulk updated ${itemIds.length} items and order to ${newStatus}. Items already further than ${newStatus} were preserved.`
      });

      // 5. Final Sync
      await fetchOrderDetail({ id: orderId });
      fetchOrdersData(0); 
    } catch (e: any) {
      console.error('Update order status error:', e);
      setOrderItems(originalItems); // Rollback
      setSelectedOrder(originalOrder);
      Alert.alert('Error', 'Could not update order status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const assignAgent = async (orderId: string, agentId: string) => {
    setUpdatingStatus(true);
    
    // Optimistic Update
    const agent = deliveryAgents.find(a => a.id === agentId);
    if (agent) {
      setSelectedOrder(prev => prev ? { ...prev, assignedAgent: agent } : prev);
      setOrderItems(prev => prev.map(i => {
        const s = (i.status || '').toLowerCase();
        const shouldUpdateStatus = !s || s === 'placed' || s === 'packed';
        return { 
          ...i, 
          delivery_agent_id: agentId,
          status: shouldUpdateStatus ? 'Agent Assigned' : i.status 
        };
      }));
    }

    try {
      // 1. Update order global tracking
      const { error: trackErr } = await supabase
        .from('delivery_tracking')
        .insert({
          order_id: orderId,
          agent_id: agentId,
          status: selectedOrder.status,
          notes: 'Agent assigned to order globally.'
        });

      if (trackErr) throw trackErr;

      // 2. IMPORTANT: Sync this agent to all items of this seller in this order
      const { error: itemErr } = await supabase
        .from('order_items')
        .update({ delivery_agent_id: agentId })
        .eq('order_id', orderId)
        .in('id', orderItems.map(i => i.id));

      if (itemErr) throw itemErr;

      // 3. Refresh
      fetchOrderDetail(selectedOrder);
      Alert.alert('Success', 'Agent assigned to order and all items.');
    } catch (e: any) {
      console.error('Assign agent error:', e);
      Alert.alert('Error', 'Could not assign agent.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const assignItemAgent = async (itemId: string, agentId: string) => {
    setUpdatingStatus(true);
    try {
      const { assignItemAgent: storeAssignItemAgent } = useOrderStore.getState();
      await storeAssignItemAgent(itemId, agentId);

      // Optimistic Update
      setOrderItems(prev => prev.map(i => {
        if (i.id === itemId) {
          const s = (i.status || '').toLowerCase();
          const shouldUpdateStatus = !s || s === 'placed' || s === 'packed';
          return { 
            ...i, 
            delivery_agent_id: agentId,
            status: shouldUpdateStatus ? 'Agent Assigned' : i.status 
          };
        }
        return i;
      }));

      // Sync global tracking if it's a single item order OR if no agent is assigned globally
      if (orderItems.length === 1 || !selectedOrder.assignedAgent) {
        await supabase.from('delivery_tracking').insert({
          order_id: selectedOrder.id,
          agent_id: agentId,
          status: selectedOrder.status,
          notes: orderItems.length === 1 ? 'Synced global agent for single-item order.' : `Agent assigned starting with item ${itemId}.`
        });
        
        // Update global agent if applicable
        const agent = deliveryAgents.find(a => a.id === agentId);
        if (agent) {
          setSelectedOrder(prev => prev ? { ...prev, assignedAgent: agent } : prev);
        }
      }

      Alert.alert('Success', 'Delivery agent assigned to item.');
      setPickingAgentForItem(null);
      fetchOrderDetail(selectedOrder);
    } catch (e: any) {
      console.error('Assign item agent error:', e);
      Alert.alert('Error', 'Could not assign agent.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <LinearGradient colors={['#ffffff', '#f8fafc']} style={styles.header}>
        {!isSearchOpen ? (
          <>
            <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="chevron-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.titleContainer}>
              <Text style={styles.headerTitle}>
                {filter === 'today' ? "Today's Orders" : filter === 'pending' ? "Placed Orders" : "All Orders"}
              </Text>
            </View>
            <TouchableOpacity style={styles.headerAction} onPress={() => setIsSearchOpen(true)}>
              <Ionicons name="search" size={20} color="#0EA5E9" />
            </TouchableOpacity>
          </>
        ) : (
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#94a3b8" style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by Order ID or Customer Name..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
            />
            <TouchableOpacity onPress={() => { setIsSearchOpen(false); setSearchQuery(''); }}>
              <Ionicons name="close-circle" size={22} color="#94a3b8" />
            </TouchableOpacity>
          </View>
        )}
      </LinearGradient>

      <View style={styles.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsInner}>
          {TABS.map(tab => {
            const count = orders.filter(o => {
              const isPOS = (o as any).order_type === 'pos' || o.status === 'completed';
              if (tab === 'POS Orders') return isPOS;
              if (tab === 'All') return true;
              if (isPOS) return false;
              
              const matchesTab = (status: string) => {
                const s = status?.toLowerCase();
                const t = tab.toLowerCase();
                if (s === t) return true;
                if (t === 'packed' && s === 'agent assigned') return true;
                return false;
              };

              const itemMatch = o.order_items?.some(i => matchesTab(i.status));
              return matchesTab(o.status) || itemMatch;
            }).length;

            return (
              <TouchableOpacity
                key={tab}
                style={[styles.tabItem, activeTab === tab && styles.activeTabItem]}
                onPress={() => setActiveTab(tab)}
              >
                <Ionicons 
                  name={TAB_ICONS[tab] || 'help-circle-outline'} 
                  size={16} 
                  color={activeTab === tab ? '#ffffff' : '#94a3b8'} 
                  style={{ marginRight: 6 }} 
                />
                <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>{tab}</Text>
                {count > 0 && (
                  <View style={[styles.countBadge, activeTab === tab && styles.activeCountBadge]}>
                    <Text style={[styles.countText, activeTab === tab && styles.activeCountText]}>{count}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {internalLoading && orders.length === 0 ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#0EA5E9" />
        </View>
      ) : (
        <FlatList
          data={orders.filter(o => {
            // 1. Search Filter
            if (searchQuery) {
              const q = searchQuery.toLowerCase();
              const orderIdMatch = o.id.toLowerCase().includes(q);
              const customerMatch = o.customer?.full_name?.toLowerCase().includes(q);
              if (!orderIdMatch && !customerMatch) return false;
            }

            const isPOS = (o as any).order_type === 'pos' || o.status === 'completed';

            // 2. Tab-specific logical isolation (Skip if searching to allow "Search in all orders")
            if (!searchQuery) {
              if (activeTab === 'POS Orders') return isPOS;
              if (activeTab === 'All') return true;
              if (isPOS) return false;
              
              const matchesTab = (status: string) => {
                const s = status?.toLowerCase();
                const t = activeTab.toLowerCase();
                if (s === t) return true;
                if (t === 'packed' && s === 'agent assigned') return true;
                return false;
              };

              const itemMatch = o.order_items?.some(i => matchesTab(i.status));
              if (!matchesTab(o.status) && !itemMatch) return false;
            }

            // 3. Date Filter (If coming from "Today's Stats")
            if (filter === 'today') {
              const today = new Date().toISOString().split('T')[0];
              const orderDate = new Date(o.created_at).toISOString().split('T')[0];
              if (orderDate !== today) return false;
            }

            return true;
          })}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item: o }) => {
            const isPOS = (o as any).order_type === 'pos' || o.status === 'completed';
            const statusColors: any = {
              'Delivered': { bg: '#dcfce7', text: '#16a34a', icon: 'checkmark-circle' },
              'completed': { bg: '#dcfce7', text: '#16a34a', icon: 'checkmark-circle' },
              'Placed': { bg: '#eff6ff', text: '#2563eb', icon: 'time' },
              'Packed': { bg: '#fef9c3', text: '#ca8a04', icon: 'cube' },
              'Shipped': { bg: '#f3e8ff', text: '#9333ea', icon: 'airplane' },
              'Out for Delivery': { bg: '#ffedd5', text: '#ea580c', icon: 'bicycle' },
            };
            const config = statusColors[o.status] || { bg: '#f1f5f9', text: '#64748b', icon: 'help-circle' };

            return (
              <TouchableOpacity style={styles.orderCard} onPress={() => fetchOrderDetail(o)}>
                <View style={styles.orderTop}>
                  <View style={styles.idContainer}>
                    <View style={[styles.typeIcon, { backgroundColor: isPOS ? '#f0fdf4' : '#eff6ff' }]}>
                      <Ionicons name={isPOS ? "storefront-outline" : "globe-outline"} size={16} color={isPOS ? "#16a34a" : "#2563eb"} />
                    </View>
                    <View>
                      <Text style={styles.orderId}>#{o.id.slice(0, 8).toUpperCase()}</Text>
                      <Text style={styles.orderDate}>{fmtFull(o.created_at)}</Text>
                    </View>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: config.bg }]}>
                    <Ionicons name={config.icon} size={12} color={config.text} style={{ marginRight: 4 }} />
                    <Text style={[styles.statusText, { color: config.text }]}>{o.status}</Text>
                  </View>
                </View>

                <View style={styles.cardMid}>
                  <View style={styles.customerShort}>
                    <Ionicons name="person-outline" size={14} color="#94a3b8" />
                    <Text style={styles.customerNameSmall}>{isPOS ? 'Walk-in Customer' : (o.customer?.full_name || 'Guest Customer')}</Text>
                  </View>
                  <View style={styles.orderValueContainer}>
                    <Text style={styles.totalLabel}>Total Amount</Text>
                    <Text style={styles.orderTotal}>₹{fmt(o.total)}</Text>
                  </View>
                </View>

                <View style={styles.cardFooter}>
                  <View style={styles.itemCount}>
                    <Ionicons name="list-outline" size={14} color="#64748b" />
                    <Text style={styles.itemCountText}>Details · View Receipt</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#cbd5e1" />
                </View>
              </TouchableOpacity>
            );
          }}
          onEndReached={() => { if (hasMore) fetchOrders(page + 1); }}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={() => (
            <View style={styles.emptyWrap}>
              <Feather name="inbox" size={48} color="#D1D5DB" />
              <Text style={styles.emptyText}>No orders found</Text>
            </View>
          )}
          ListFooterComponent={() => hasMore ? <ActivityIndicator style={{ margin: 20 }} color="#0EA5E9" /> : null}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => fetchOrdersData(0, true)} tintColor="#0EA5E9" />
          }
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

                  {selectedOrder?.order_type === 'pos' ? (
                    <View style={modal.customerSection}>
                      <Text style={modal.sectionTitle}>WALK-IN CUSTOMER</Text>
                      <Text style={modal.customerName}>Walk-in Customer</Text>
                      <Text style={modal.customerPhone}>Retail Sale</Text>
                    </View>
                  ) : selectedOrder?.customer ? (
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
                  ) : null}

                  <View style={modal.itemsSection}>
                    <Text style={modal.sectionTitle}>ITEMS</Text>
                        {orderItems.map((item, i) => {
                          const discPct = item.discount_pct || 0;
                          const currentStatus = (item.status || selectedOrder?.status || 'Placed').toLowerCase();
                          
                          return (
                            <View key={i} style={modal.itemCard}>
                              <View style={modal.itemRow}>
                                <View style={{ flex: 1 }}>
                                  <Text style={modal.itemName}>{item.products?.name}</Text>
                                  <Text style={modal.itemQty}>
                                    {item.quantity} x ₹{fmt(item.price_at_purchase)}
                                    {discPct > 0 && <Text style={{ color: '#EF4444' }}> (-{discPct}%)</Text>}
                                  </Text>
                                </View>
                                <View style={modal.itemStatusBadge}>
                                  <Text style={modal.itemStatusText}>{(item.status || selectedOrder?.status || 'PLACED').toUpperCase()}</Text>
                                </View>
                              </View>

                              {/* Item Actions */}
                              <View style={modal.itemActions}>
                                <View style={modal.statusButtons}>
                                  {(() => {
                                    if (currentStatus === 'placed') {
                                      return (
                                        <TouchableOpacity style={[modal.miniBtn, { backgroundColor: '#8B5CF6' }]} onPress={() => updateItemStatus(item.id, 'Packed')}>
                                          <Text style={modal.miniBtnText}>Pack</Text>
                                        </TouchableOpacity>
                                      );
                                    }
                                    if (currentStatus === 'packed' || currentStatus === 'agent assigned') {
                                      return (
                                        <TouchableOpacity style={[modal.miniBtn, { backgroundColor: '#3B82F6' }]} onPress={() => updateItemStatus(item.id, 'Shipped')}>
                                          <Text style={modal.miniBtnText}>Ship</Text>
                                        </TouchableOpacity>
                                      );
                                    }
                                    if (currentStatus === 'shipped') {
                                      return (
                                        <TouchableOpacity 
                                          style={[modal.miniBtn, { backgroundColor: item.delivery_agent_id ? '#F59E0B' : '#CBD5E1' }]} 
                                          onPress={() => {
                                            if (!item.delivery_agent_id) {
                                              Alert.alert('Agent Required', 'Please assign a delivery agent before dispatching this item.');
                                              return;
                                            }
                                            updateItemStatus(item.id, 'Out for Delivery');
                                          }}
                                        >
                                          <Text style={modal.miniBtnText}>Dispatch</Text>
                                        </TouchableOpacity>
                                      );
                                    }
                                    return null;
                                  })()}
                                </View>

                                {/* Agent Selector for Item */}
                                {currentStatus !== 'delivered' && deliveryAgents.length > 0 && (
                              <View style={modal.agentSelector}>
                                <TouchableOpacity 
                                  style={modal.pickAgentBtn}
                                  onPress={() => setPickingAgentForItem(pickingAgentForItem === item.id ? null : item.id)}
                                >
                                  <Ionicons name="bicycle-outline" size={14} color="#0EA5E9" style={{ marginRight: 6 }} />
                                  <Text style={modal.pickAgentBtnText}>
                                    {item.delivery_agent_id ? 'Change Agent' : 'Pick Agent'}
                                  </Text>
                                  <Ionicons name={pickingAgentForItem === item.id ? "chevron-up" : "chevron-down"} size={14} color="#94a3b8" style={{ marginLeft: 'auto' }} />
                                </TouchableOpacity>

                                {pickingAgentForItem === item.id && (
                                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                                    {deliveryAgents.map(agent => (
                                      <TouchableOpacity
                                        key={agent.id}
                                        onPress={() => assignItemAgent(item.id, agent.id)}
                                        style={[modal.miniAgentChip, item.delivery_agent_id === agent.id && modal.activeMiniAgent]}
                                      >
                                        <Text style={[modal.miniAgentText, item.delivery_agent_id === agent.id && modal.activeMiniAgentText]}>{agent.name}</Text>
                                      </TouchableOpacity>
                                    ))}
                                  </ScrollView>
                                )}
                              </View>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>

                  <View style={modal.totalRow}>
                    <Text style={modal.totalLabelText}>SELLER TOTAL</Text>
                    <Text style={modal.totalValueText}>
                      ₹{fmt(orderItems.reduce((sum, item) => sum + (item.quantity * item.price_at_purchase), 0))}
                    </Text>
                  </View>

                  <View style={{ marginTop: 10 }}>
                    <View style={modal.smallRow}>
                      <Text style={modal.smallLabel}>Order ID (Global)</Text>
                      <Text style={modal.smallValue}>#{selectedOrder?.id?.slice(0, 8).toUpperCase()}</Text>
                    </View>
                    <View style={modal.smallRow}>
                      <Text style={modal.smallLabel}>Global Order Total</Text>
                      <Text style={modal.smallValue}>₹{selectedOrder ? fmt(selectedOrder.total) : '0'}</Text>
                    </View>
                  </View>
                </View>
              </ViewShot>

              {/* Status Actions */}
              <View style={modal.actionsSection}>
                <Text style={modal.sectionTitle}>UPDATE STATUS</Text>
                <View style={modal.statusBtnGrid}>
                  {/* Show "Mark as Packed" if the order is Placed OR if some items are still Placed */}
                  {(selectedOrder?.status === 'Placed' || orderItems.some(i => (i.status || '').toLowerCase() === 'placed')) && (
                    <TouchableOpacity style={[modal.actionBtn, { backgroundColor: '#8B5CF6' }]} onPress={() => updateOrderStatus(selectedOrder.id, 'Packed')} disabled={updatingStatus}>
                      <Text style={modal.actionBtnText}>Mark as Packed</Text>
                    </TouchableOpacity>
                  )}
                  {selectedOrder?.status === 'Packed' && !orderItems.some(i => (i.status || '').toLowerCase() === 'placed') && (
                    <TouchableOpacity style={[modal.actionBtn, { backgroundColor: '#3B82F6' }]} onPress={() => updateOrderStatus(selectedOrder.id, 'Shipped')} disabled={updatingStatus}>
                      <Text style={modal.actionBtnText}>Mark as Shipped</Text>
                    </TouchableOpacity>
                  )}
                  {selectedOrder?.status === 'Shipped' && (
                    <TouchableOpacity 
                      style={[
                        modal.actionBtn, 
                        { backgroundColor: (selectedOrder?.assignedAgent || orderItems.some(i => i.delivery_agent_id)) ? '#F59E0B' : '#CBD5E1' }
                      ]} 
                      onPress={() => {
                        if (!selectedOrder?.assignedAgent && !orderItems.some(i => i.delivery_agent_id)) {
                          Alert.alert('Agent Required', 'Please assign a delivery agent to the order before dispatching.');
                          return;
                        }
                        updateOrderStatus(selectedOrder.id, 'Out for Delivery');
                      }} 
                      disabled={updatingStatus}
                    >
                      <Text style={modal.actionBtnText}>Mark as Out for Delivery</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Delivery Agent Assignment (Global) */}
              {(selectedOrder?.status === 'Packed' || selectedOrder?.status === 'Shipped' || selectedOrder?.status === 'Out for Delivery') && deliveryAgents.length > 0 && (
                <View style={[modal.actionsSection, { marginTop: 12 }]}>
                  <TouchableOpacity 
                    style={modal.pickAgentBtn}
                    onPress={() => setShowGlobalAgentPicker(!showGlobalAgentPicker)}
                  >
                    <Ionicons name="people-outline" size={16} color="#0EA5E9" style={{ marginRight: 8 }} />
                    <Text style={modal.pickAgentBtnText}>
                      {selectedOrder?.assignedAgent ? 'UPDATE ORDER AGENT' : 'ASSIGN ORDER AGENT'}
                    </Text>
                    <Ionicons name={showGlobalAgentPicker ? "chevron-up" : "chevron-down"} size={16} color="#94a3b8" style={{ marginLeft: 'auto' }} />
                  </TouchableOpacity>

                  {showGlobalAgentPicker && (
                    <View style={{ marginTop: 12 }}>
                      {deliveryAgents.map(agent => (
                        <TouchableOpacity
                          key={agent.id}
                          style={[
                            modal.agentItem,
                            selectedOrder?.assignedAgent?.id === agent.id && { borderColor: '#0EA5E9', backgroundColor: '#F0F9FF' }
                          ]}
                          onPress={() => {
                            assignAgent(selectedOrder.id, agent.id);
                            setShowGlobalAgentPicker(false);
                          }}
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
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    height: 70, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#f1f5f9'
  },
  backBtn: { padding: 8, borderRadius: 12, backgroundColor: '#f1f5f9' },
  headerAction: { padding: 8, borderRadius: 12, backgroundColor: '#f8fafc' },
  titleContainer: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '950', color: '#0f172a', letterSpacing: -0.5 },

  tabBar: { backgroundColor: '#fff', paddingVertical: 4 },
  tabsInner: { paddingHorizontal: 20, paddingVertical: 12, gap: 10, alignItems: 'center' },
  tabItem: { 
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, 
    borderRadius: 16, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#f1f5f9' 
  },
  activeTabItem: { 
    backgroundColor: '#0f172a', borderColor: '#0f172a',
    shadowColor: '#0f172a', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4
  },
  tabText: { fontSize: 13, fontWeight: '700', color: '#64748b' },
  activeTabText: { color: '#ffffff' },
  countBadge: { 
    marginLeft: 8, backgroundColor: '#e2e8f0', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, minWidth: 20, alignItems: 'center' 
  },
  activeCountBadge: { backgroundColor: '#334155' },
  countText: { fontSize: 10, fontWeight: '800', color: '#64748b' },
  activeCountText: { color: '#ffffff' },

  searchContainer: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 14, paddingHorizontal: 16, height: 48 },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '600', color: '#0f172a', padding: 0 },

  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  orderCard: {
    backgroundColor: '#FFF', borderRadius: 24, padding: 20, marginBottom: 16,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 15, elevation: 2,
    borderWidth: 1, borderColor: '#f1f5f9'
  },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  idContainer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  typeIcon: { width: 36, height: 36, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  orderId: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  orderDate: { fontSize: 11, color: '#94a3b8', marginTop: 2, fontWeight: '600' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  statusText: { fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },

  cardMid: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#f8fafc' },
  customerShort: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  customerNameSmall: { fontSize: 14, fontWeight: '700', color: '#475569' },
  orderValueContainer: { alignItems: 'flex-end' },
  totalLabel: { fontSize: 11, color: '#94a3b8', fontWeight: '700', textTransform: 'uppercase' },
  orderTotal: { fontSize: 20, fontWeight: '900', color: '#0f172a', marginTop: 2 },

  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  itemCount: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemCountText: { fontSize: 12, fontWeight: '700', color: '#64748b' },

  emptyWrap: { alignItems: 'center', paddingVertical: 120, gap: 16 },
  emptyText: { fontSize: 17, color: '#94a3b8', fontWeight: '700' },
});

const modal = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.4)', justifyContent: 'flex-end' },
  receiptContainer: { backgroundColor: '#f8fafc', borderTopLeftRadius: 32, borderTopRightRadius: 32, height: '90%', overflow: 'hidden' },
  receiptHeader: { flexDirection: 'row', alignItems: 'center', padding: 24, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  receiptClose: { padding: 8, marginRight: 12, backgroundColor: '#f1f5f9', borderRadius: 12 },
  receiptTitle: { fontSize: 18, fontWeight: '900', color: '#0f172a' },
  receiptCapture: { backgroundColor: '#fff', borderRadius: 24, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 20, elevation: 2 },
  receiptInner: { padding: 24 },
  customerSection: { marginBottom: 24, paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  agentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#f0f9ff', padding: 12, borderRadius: 16 },
  agentIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  customerName: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  customerPhone: { fontSize: 14, color: '#64748b', marginTop: 2, fontWeight: '600' },
  addressLabel: { fontSize: 11, fontWeight: '800', color: '#94a3b8', marginTop: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  addressText: { fontSize: 14, color: '#475569', marginTop: 6, lineHeight: 22, fontWeight: '500' },
  itemsSection: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#f1f5f9', borderStyle: 'dashed', paddingVertical: 20, marginBottom: 20 },
  sectionTitle: { fontSize: 12, fontWeight: '900', color: '#475569', letterSpacing: 1, marginBottom: 16, textTransform: 'uppercase' },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  itemName: { fontSize: 15, color: '#0f172a', fontWeight: '700' },
  itemQty: { fontSize: 13, color: '#64748b', marginTop: 4, fontWeight: '600' },
  itemTotal: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  totalLabelText: { fontSize: 14, fontWeight: '700', color: '#64748b' },
  totalValueText: { fontSize: 24, fontWeight: '900', color: '#0f172a' },
  smallRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  smallLabel: { fontSize: 12, color: '#94a3b8', fontWeight: '600' },
  smallValue: { fontSize: 13, color: '#475569', fontWeight: '700' },
  actionsSection: { marginTop: 24, padding: 4 },
  statusBtnGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  actionBtn: { flex: 1, minWidth: '45%', paddingVertical: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  actionBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  agentItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', padding: 16, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: '#f1f5f9' },
  agentName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  agentPhone: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  footerNote: { textAlign: 'center', fontSize: 12, color: '#94a3b8', marginTop: 30, fontWeight: '600' },
  shareBtn: { backgroundColor: '#0f172a', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 18, borderRadius: 20, marginTop: 24, marginBottom: 40 },
  shareBtnText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  itemCard: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#f1f5f9', shadowColor: '#000', shadowOpacity: 0.02, shadowRadius: 10 },
  itemStatusBadge: { backgroundColor: '#f1f5f9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  itemStatusText: { fontSize: 10, fontWeight: '900', color: '#64748b' },
  itemActions: { marginTop: 16, gap: 12 },
  statusButtons: { flexDirection: 'row', gap: 10 },
  miniBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, alignItems: 'center', minWidth: 80 },
  miniBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  agentSelector: { borderTopWidth: 1, borderTopColor: '#f8fafc', paddingTop: 12 },
  agentLabel: { fontSize: 11, fontWeight: '900', color: '#94a3b8', marginBottom: 8, textTransform: 'uppercase' },
  miniAgentChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: '#f1f5f9', marginRight: 10, borderWidth: 1, borderColor: 'transparent' },
  activeMiniAgent: { backgroundColor: '#f0f9ff', borderColor: '#3b82f6' },
  miniAgentText: { fontSize: 12, color: '#64748b', fontWeight: '700' },
  activeMiniAgentText: { color: '#3b82f6', fontWeight: '800' },
  loaderOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15, 23, 42, 0.4)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  pickAgentBtn: { 
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', 
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' 
  },
  pickAgentBtnText: { fontSize: 13, fontWeight: '700', color: '#0EA5E9' },
});
