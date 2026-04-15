import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';

export default function DeliveryAgentsList() {
  const router = useRouter();
  const [agents, setAgents] = useState<any[]>([]);
  const [tenants, setTenants] = useState<any[]>([]);
  const [selectedTenant, setSelectedTenant] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showTenantPicker, setShowTenantPicker] = useState(false);

  const fetchData = async () => {
    try {
      if (!refreshing) setLoading(true);
      
      // Fetch Tenants for filter
      const { data: tenantsData } = await supabase.from('tenants').select('id, name').order('name');
      setTenants(tenantsData || []);

      // Fetch Delivery Agents
      let query = supabase
        .from('delivery_agents')
        .select(`
          *,
          tenants ( name )
        `)
        .order('name');
      
      if (selectedTenant) {
        query = query.eq('tenant_id', selectedTenant.id);
      }

      const { data, error } = await query;
      if (error) throw error;
      setAgents(data || []);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedTenant]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.card} 
      onPress={() => router.push(`/(admin)/delivery-agents/${item.id}`)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.infoContainer}>
            <View style={styles.iconContainer}>
               <Ionicons name="speedometer-outline" size={24} color="#0066FF" />
            </View>
            <View style={{ flex: 1 }}>
                <Text style={styles.agentName}>{item.name}</Text>
                <Text style={styles.agentPhone}>{item.phone}</Text>
                <View style={styles.tenantBadge}>
                   <Ionicons name="business" size={12} color="#718096" />
                   <Text style={styles.tenantName} numberOfLines={1}>{item.tenants?.name}</Text>
                </View>
            </View>
        </View>
        <View style={[styles.statusBadge, item.is_active ? styles.activeBadge : styles.inactiveBadge]}>
            <Text style={[styles.statusText, item.is_active ? styles.activeText : styles.inactiveText]}>
                {item.is_active ? 'Active' : 'Inactive'}
            </Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color="#2D3748" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>Delivery Agents</Text>
        </View>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => router.push('/(admin)/delivery-agents/create')}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.filterContainer}>
          <TouchableOpacity 
            style={styles.tenantFilter}
            onPress={() => setShowTenantPicker(true)}
          >
              <Ionicons name="filter" size={16} color="#4A5568" />
              <Text style={styles.filterText} numberOfLines={1}>
                {selectedTenant ? selectedTenant.name : 'Filter by Tenant'}
              </Text>
              {selectedTenant ? (
                  <TouchableOpacity onPress={() => setSelectedTenant(null)}>
                      <Ionicons name="close-circle" size={16} color="#A0AEC0" />
                  </TouchableOpacity>
              ) : (
                  <Ionicons name="chevron-down" size={16} color="#A0AEC0" />
              )}
          </TouchableOpacity>
      </View>

      {loading && !refreshing ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#0066FF" />
        </View>
      ) : (
        <FlatList
          data={agents}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="car-outline" size={64} color="#CBD5E0" />
              <Text style={styles.emptyTitle}>No Agents Found</Text>
              <Text style={styles.emptySub}>Add a delivery agent to get started.</Text>
            </View>
          }
        />
      )}

      {/* Tenant Picker Modal */}
      <Modal visible={showTenantPicker} animationType="fade" transparent>
          <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                  <View style={styles.modalHeader}>
                      <Text style={styles.modalTitle}>Select Tenant</Text>
                      <TouchableOpacity onPress={() => setShowTenantPicker(false)}>
                          <Ionicons name="close" size={24} color="#2D3748" />
                      </TouchableOpacity>
                  </View>
                  <ScrollView>
                      <TouchableOpacity 
                         style={styles.tenantItem}
                         onPress={() => { setSelectedTenant(null); setShowTenantPicker(false); }}
                      >
                          <Text style={styles.tenantItemText}>All Tenants</Text>
                      </TouchableOpacity>
                      {tenants.map((t) => (
                          <TouchableOpacity 
                             key={t.id}
                             style={styles.tenantItem}
                             onPress={() => { setSelectedTenant(t); setShowTenantPicker(false); }}
                          >
                              <Text style={styles.tenantItemText}>{t.name}</Text>
                          </TouchableOpacity>
                      ))}
                  </ScrollView>
              </View>
          </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F9FC' },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#EDF2F7',
  },
  headerBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  titleContainer: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#2D3748' },
  addButton: {
    width: 36, height: 36, backgroundColor: '#0066FF', borderRadius: 10,
    justifyContent: 'center', alignItems: 'center',
  },
  filterContainer: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#EDF2F7' },
  tenantFilter: {
      flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9',
      paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignSelf: 'flex-start',
      maxWidth: '100%',
  },
  filterText: { fontSize: 14, color: '#4A5568', fontWeight: '500', marginHorizontal: 8, flexShrink: 1 },
  listContainer: { padding: 16, paddingBottom: 100 },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoContainer: { flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 8 },
  iconContainer: {
    width: 48, height: 48, borderRadius: 12, backgroundColor: '#EBF4FF',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  agentName: { fontSize: 16, fontWeight: '700', color: '#2D3748' },
  agentPhone: { fontSize: 14, color: '#718096', marginTop: 2 },
  tenantBadge: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  tenantName: { fontSize: 12, color: '#4A5568', marginLeft: 4, flexShrink: 1 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  activeBadge: { backgroundColor: '#C6F6D5' },
  inactiveBadge: { backgroundColor: '#FED7D7' },
  statusText: { fontSize: 12, fontWeight: '600' },
  activeText: { color: '#22543D' },
  inactiveText: { color: '#822727' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 60 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#4A5568', marginTop: 12 },
  emptySub: { fontSize: 14, color: '#A0AEC0', textAlign: 'center', marginTop: 8 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '70%', padding: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#2D3748' },
  tenantItem: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  tenantItemText: { fontSize: 16, color: '#4A5568', fontWeight: '500' },
});
