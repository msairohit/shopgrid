import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';

export default function DeliveryAgentDetail() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [agent, setAgent] = useState<any>(null);
  const [activeDeliveries, setActiveDeliveries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      // Fetch Agent details
      const { data: agentData, error: agentError } = await supabase
        .from('delivery_agents')
        .select(`
          *,
          tenants ( name )
        `)
        .eq('id', id)
        .single();
      
      if (agentError) throw agentError;
      setAgent(agentData);

      // Fetch Active Deliveries
      // We look for orders where this agent is assigned in delivery_tracking
      // and the order status is not 'Delivered'
      const { data: deliveries, error: deliveryError } = await supabase
        .from('delivery_tracking')
        .select(`
            order_id,
            status,
            orders (
                id,
                status,
                total,
                created_at,
                users ( full_name )
            )
        `)
        .eq('agent_id', id);

      if (deliveryError) throw deliveryError;
      
      // Filter out null orders (in case of data inconsistency) and format
      // Also filter for non-delivered orders
      const formattedDeliveries = (deliveries || [])
        .filter((d: any) => d.orders && d.orders.status !== 'Delivered')
        .map((d: any) => d.orders);
        
      setActiveDeliveries(formattedDeliveries);
    } catch (err: any) {
      console.error(err);
      if (err.code !== 'PGRST116') { // Ignore row not found error if deleting
          Alert.alert('Error', 'Could not fetch agent details');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  const toggleStatus = async () => {
    setUpdating(true);
    try {
      const { error } = await supabase
        .from('delivery_agents')
        .update({ is_active: !agent.is_active })
        .eq('id', id);

      if (error) throw error;
      setAgent({ ...agent, is_active: !agent.is_active });
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
      Alert.alert(
          'Delete Agent',
          'Are you sure you want to delete this delivery agent? This action cannot be undone.',
          [
              { text: 'Cancel', style: 'cancel' },
              { 
                  text: 'Delete', 
                  style: 'destructive',
                  onPress: async () => {
                      try {
                          const { error } = await supabase.from('delivery_agents').delete().eq('id', id);
                          if (error) throw error;
                          router.back();
                      } catch (err: any) {
                          Alert.alert('Error', err.message);
                      }
                  }
              }
          ]
      );
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#0066FF" />
      </View>
    );
  }

  if (!agent) {
      return (
          <SafeAreaView style={styles.container}>
              <View style={styles.emptyState}>
                  <Text>Agent not found</Text>
                  <TouchableOpacity onPress={() => router.back()}>
                      <Text style={{ color: '#0066FF', marginTop: 10 }}>Go Back</Text>
                  </TouchableOpacity>
              </View>
          </SafeAreaView>
      );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color="#2D3748" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>Agent Details</Text>
        </View>
        <TouchableOpacity style={styles.headerBtn} onPress={handleDelete}>
          <Ionicons name="trash-outline" size={22} color="#E53E3E" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.profileCard}>
          <View style={styles.avatarContainer}>
            <Ionicons name="speedometer" size={40} color="#0066FF" />
          </View>
          <Text style={styles.nameText}>{agent.name}</Text>
          <Text style={styles.phoneText}>{agent.phone}</Text>
          
          <View style={styles.infoRow}>
            <View style={styles.infoBox}>
              <Text style={styles.infoLabel}>Tenant</Text>
              <Text style={styles.infoValue} numberOfLines={1}>{agent.tenants?.name}</Text>
            </View>
            <View style={styles.infoBox}>
              <Text style={styles.infoLabel}>Deliveries</Text>
              <Text style={styles.infoValue}>{activeDeliveries.length}</Text>
            </View>
          </View>

          <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Availability</Text>
              <View style={styles.statusAction}>
                <Text style={[styles.statusToggleText, { color: agent.is_active ? '#2F855A' : '#718096' }]}>
                    {agent.is_active ? 'Active' : 'Offline'}
                </Text>
                <Switch 
                   value={agent.is_active} 
                   onValueChange={toggleStatus}
                   disabled={updating}
                   trackColor={{ false: '#CBD5E0', true: '#9AE6B4' }}
                   thumbColor={agent.is_active ? '#2F855A' : '#F7FAFC'}
                />
              </View>
          </View>
        </View>

        <View style={styles.deliveriesSection}>
            <Text style={styles.sectionTitle}>Active Deliveries</Text>
            {activeDeliveries.length === 0 ? (
                <View style={styles.emptyDeliveries}>
                    <Ionicons name="cube-outline" size={32} color="#CBD5E0" />
                    <Text style={styles.emptyText}>No active deliveries</Text>
                </View>
            ) : (
                activeDeliveries.map((order) => (
                    <TouchableOpacity 
                        key={order.id} 
                        style={styles.orderCard}
                        onPress={() => router.push(`/(admin)/orders` as any)}
                    >
                        <View style={styles.orderHeader}>
                            <Text style={styles.orderId}>#{order.id.slice(0, 8).toUpperCase()}</Text>
                            <Text style={styles.orderTotal}>₹{order.total.toLocaleString('en-IN')}</Text>
                        </View>
                        <Text style={styles.orderCustomer}>{order.users?.full_name || 'Anonymous'}</Text>
                        <View style={styles.orderFooter}>
                            <Text style={styles.orderDate}>{new Date(order.created_at).toLocaleDateString()}</Text>
                            <View style={styles.orderStatusBadge}>
                                <Text style={styles.orderStatusText}>{order.status}</Text>
                            </View>
                        </View>
                    </TouchableOpacity>
                ))
            )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F9FC' },
  header: {
    height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#EDF2F7',
  },
  headerBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  titleContainer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#2D3748' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: 16, paddingBottom: 40 },
  profileCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 24, alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 4,
  },
  avatarContainer: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: '#EBF4FF',
    justifyContent: 'center', alignItems: 'center', marginBottom: 16,
  },
  nameText: { fontSize: 22, fontWeight: '800', color: '#1A202C' },
  phoneText: { fontSize: 16, color: '#718096', marginTop: 4 },
  infoRow: { flexDirection: 'row', width: '100%', marginTop: 24, gap: 12 },
  infoBox: { flex: 1, backgroundColor: '#F8FAFC', padding: 16, borderRadius: 16, alignItems: 'center' },
  infoLabel: { fontSize: 11, color: '#A0AEC0', fontWeight: '800', textTransform: 'uppercase', marginBottom: 4, letterSpacing: 0.5 },
  infoValue: { fontSize: 16, fontWeight: '700', color: '#2D3748', textAlign: 'center' },
  statusRow: {
      flexDirection: 'row', width: '100%', marginTop: 24, paddingTop: 24,
      borderTopWidth: 1, borderTopColor: '#F1F5F9', justifyContent: 'space-between', alignItems: 'center',
  },
  statusLabel: { fontSize: 16, fontWeight: '700', color: '#1A202C' },
  statusAction: { flexDirection: 'row', alignItems: 'center' },
  statusToggleText: { fontSize: 14, fontWeight: '700', marginRight: 12 },
  deliveriesSection: { marginTop: 32 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#1A202C', marginBottom: 16 },
  emptyDeliveries: { backgroundColor: '#fff', borderRadius: 20, padding: 40, alignItems: 'center', borderStyle: 'dashed', borderWidth: 1, borderColor: '#CBD5E0' },
  emptyText: { color: '#A0AEC0', marginTop: 12, fontSize: 15, fontWeight: '500' },
  orderCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  orderId: { fontSize: 15, fontWeight: '800', color: '#1A202C' },
  orderTotal: { fontSize: 15, fontWeight: '800', color: '#0066FF' },
  orderCustomer: { fontSize: 14, color: '#4A5568', marginBottom: 12 },
  orderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderDate: { fontSize: 12, color: '#A0AEC0', fontWeight: '500' },
  orderStatusBadge: { backgroundColor: '#E0F2FE', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  orderStatusText: { fontSize: 11, fontWeight: '700', color: '#0369A1', textTransform: 'uppercase' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
