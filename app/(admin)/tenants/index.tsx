import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Switch, RefreshControl, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';

interface Tenant {
  id: string;
  name: string;
  category_type: string;
  logo_url: string;
  is_active: boolean;
  seller_count?: number;
}

export default function TenantsIndex() {
  const router = useRouter();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchTenants = async () => {
    try {
      const { data: tenantsData, error: tenantsError } = await supabase
        .from('tenants')
        .select('*')
        .order('created_at', { ascending: false });

      if (tenantsError) throw tenantsError;

      const { data: sellersData, error: sellersError } = await supabase
        .from('users')
        .select('tenant_id')
        .eq('role', 'seller');

      if (sellersError) throw sellersError;

      const sellerCountMap = sellersData.reduce((acc: any, seller: any) => {
        if (seller.tenant_id) {
          acc[seller.tenant_id] = (acc[seller.tenant_id] || 0) + 1;
        }
        return acc;
      }, {});

      const enriched = (tenantsData || []).map((t) => ({
        ...t,
        seller_count: sellerCountMap[t.id] || 0
      }));

      setTenants(enriched);
    } catch (err) {
      console.error('Error fetching tenants:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTenants();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchTenants();
  };

  const toggleStatus = async (id: string, currentStatus: boolean) => {
    try {
      const newStatus = !currentStatus;
      // Optimistic upate
      setTenants(tenants.map(t => t.id === id ? { ...t, is_active: newStatus } : t));
      
      const { error } = await supabase
        .from('tenants')
        .update({ is_active: newStatus })
        .eq('id', id);

      if (error) {
        // Revert on error
        setTenants(tenants.map(t => t.id === id ? { ...t, is_active: currentStatus } : t));
        console.error('Error updating status:', error);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const renderItem = ({ item }: { item: Tenant }) => (
    <TouchableOpacity 
      style={styles.card} 
      onPress={() => router.push(`/(admin)/tenants/${item.id}`)}
      activeOpacity={0.7}
    >
      <View style={styles.cardHeader}>
        <View style={styles.titleContainer}>
          <View style={[styles.iconContainer, { overflow: 'hidden' }]}>
            {item.logo_url ? (
              <Image source={{ uri: item.logo_url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            ) : (
              <Ionicons name="business" size={24} color="#0066FF" />
            )}
          </View>
          <View>
            <Text style={styles.tenantName} numberOfLines={1}>{item.name}</Text>
            <View style={styles.badgeContainer}>
              <View style={[styles.badge, { backgroundColor: '#E2E8F0' }]}>
                <Text style={styles.badgeText}>{item.category_type}</Text>
              </View>
              <View style={[styles.badge, { backgroundColor: item.is_active ? '#C6F6D5' : '#FED7D7' }]}>
                <Text style={[styles.badgeText, { color: item.is_active ? '#22543D' : '#822727' }]}>
                  {item.is_active ? 'Active' : 'Inactive'}
                </Text>
              </View>
            </View>
          </View>
        </View>
        <Switch
          value={item.is_active}
          onValueChange={() => toggleStatus(item.id, item.is_active)}
          trackColor={{ false: '#CBD5E0', true: '#90CDF4' }}
          thumbColor={item.is_active ? '#3182CE' : '#F7FAFC'}
        />
      </View>
      <View style={styles.cardFooter}>
        <Text style={styles.sellerCount}>
          <Ionicons name="people" size={14} color="#718096" /> {item.seller_count} Sellers
        </Text>
        <Ionicons name="chevron-forward" size={20} color="#CBD5E0" />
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
          <Text style={styles.headerTitle}>All Tenants</Text>
        </View>
        <TouchableOpacity 
          style={styles.addButton} 
          onPress={() => router.push('/(admin)/tenants/create')}
        >
          <Ionicons name="add" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#0066FF" style={styles.loader} />
      ) : (
        <FlatList
          data={tenants}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="business-outline" size={48} color="#CBD5E0" />
              <Text style={styles.emptyText}>No tenants found. Create one to get started.</Text>
            </View>
          }
        />
      )}
      </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F9FC',
  },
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
    color: '#2D3748',
  },
  addButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0066FF',
    borderRadius: 10,
  },
  loader: {
    marginTop: 40,
  },
  listContent: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  titleContainer: {
    flexDirection: 'row',
    flex: 1,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#EBF4FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  tenantName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2D3748',
    marginBottom: 6,
    flexShrink: 1,
  },
  badgeContainer: {
    flexDirection: 'row',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#4A5568',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
    paddingTop: 12,
  },
  sellerCount: {
    fontSize: 13,
    color: '#718096',
    fontWeight: '500',
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    color: '#A0AEC0',
    marginTop: 12,
    fontSize: 15,
    textAlign: 'center',
  },
});
