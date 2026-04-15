import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Image, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';

export default function SellersList() {
  const router = useRouter();
  const [sellers, setSellers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchSellers = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select(`
          *,
          tenants ( name, logo_url )
        `)
        .eq('role', 'seller')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSellers(data || []);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSellers();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchSellers();
  };

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.card} 
      onPress={() => router.push(`/sellers/${item.id}` as any)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.titleContainer}>
          <View style={[styles.iconContainer, { overflow: 'hidden' }]}>
            {item.avatar_url ? (
              <Image source={{ uri: item.avatar_url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            ) : (
              <Ionicons name="person" size={24} color="#0066FF" />
            )}
          </View>
          <View>
            <Text style={styles.sellerName} numberOfLines={1}>{item.full_name || 'Unnamed Seller'}</Text>
            <Text style={styles.sellerEmail} numberOfLines={1}>{item.email}</Text>
            <View style={styles.tenantPill}>
               <Ionicons name="business" size={12} color="#718096" style={{marginRight: 4}} />
               <Text style={styles.tenantName} numberOfLines={1}>{item.tenants?.name || 'No Tenant Assigned'}</Text>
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
          <Ionicons name="chevron-back" size={24} color="#2D3748" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>Sellers</Text>
        </View>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => router.push('/sellers/create' as any)}
        >
          <Ionicons name="person-add" size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#0066FF" />
        </View>
      ) : sellers.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="people-outline" size={64} color="#CBD5E0" />
          <Text style={styles.emptyTitle}>No Sellers Found</Text>
          <Text style={styles.emptySub}>Add a seller to a tenant to get started.</Text>
        </View>
      ) : (
        <FlatList
          data={sellers}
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
    width: 40,
    height: 40,
    backgroundColor: '#0066FF',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContainer: { padding: 16, paddingBottom: 100 },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
  },
  titleContainer: { flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 10 },
  iconContainer: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: '#EBF4FF',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  sellerName: { fontSize: 16, fontWeight: '700', color: '#2D3748', marginBottom: 2 },
  sellerEmail: { fontSize: 13, color: '#718096', marginBottom: 4 },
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
