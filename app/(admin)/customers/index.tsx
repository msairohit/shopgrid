import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Image, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';

export default function CustomersList() {
  const router = useRouter();
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchCustomers = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select(`
          *,
          tenants ( name, logo_url )
        `)
        .eq('role', 'customer')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setCustomers(data || []);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchCustomers();
  };

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.card} 
      onPress={() => router.push(`/customers/${item.id}` as any)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.titleContainer}>
          <View style={[styles.iconContainer, { overflow: 'hidden' }]}>
            {item.avatar_url ? (
              <Image source={{ uri: item.avatar_url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            ) : (
              <Ionicons name="person-circle" size={32} color="#FF9100" />
            )}
          </View>
          <View>
            <Text style={styles.customerName} numberOfLines={1}>{item.full_name || 'Anonymous Customer'}</Text>
            <Text style={styles.customerEmail} numberOfLines={1}>{item.email}</Text>
            <View style={styles.tenantPill}>
               <Ionicons name="business" size={12} color="#718096" style={{marginRight: 4}} />
               <Text style={styles.tenantName} numberOfLines={1}>{item.tenants?.name || 'No Associated Tenant'}</Text>
            </View>
          </View>
        </View>
        
        <View style={[styles.statusBadge, item.is_active ? styles.statusActive : styles.statusInactive]}>
           <Text style={[styles.statusText, item.is_active ? styles.statusTextActive : styles.statusTextInactive]}>
             {item.is_active ? 'Active' : 'Locked'}
           </Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#2D3748" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>All Customers</Text>
        </View>
        <View style={styles.headerBtn} />
      </View>

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#FF9100" />
        </View>
      ) : customers.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="people-outline" size={64} color="#CBD5E0" />
          <Text style={styles.emptyTitle}>No Customers Found</Text>
          <Text style={styles.emptySub}>Customers will appear here when they register in the app.</Text>
        </View>
      ) : (
        <FlatList
          data={customers}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF5F0' }, // slight orange tint for customers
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
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContainer: { padding: 16, paddingBottom: 100 },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12,
    shadowColor: '#FF9100', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 2,
    borderWidth: 1, borderColor: '#FFEDD5'
  },
  cardHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
  },
  titleContainer: { flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 10 },
  iconContainer: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFEDD5',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  customerName: { fontSize: 16, fontWeight: '700', color: '#2D3748', marginBottom: 2 },
  customerEmail: { fontSize: 13, color: '#718096', marginBottom: 4 },
  tenantPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EDF2F7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, alignSelf: 'flex-start' },
  tenantName: { fontSize: 12, color: '#4A5568', fontWeight: '500' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  statusActive: { backgroundColor: '#C6F6D5' },
  statusInactive: { backgroundColor: '#FED7D7' },
  statusText: { fontSize: 12, fontWeight: '600' },
  statusTextActive: { color: '#22543D' },
  statusTextInactive: { color: '#822727' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#4A5568', marginTop: 12 },
  emptySub: { fontSize: 14, color: '#A0AEC0', textAlign: 'center', marginTop: 8 },
});
