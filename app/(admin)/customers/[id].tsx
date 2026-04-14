import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Switch, KeyboardAvoidingView, Platform, FlatList } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';

export default function EditCustomer() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [email, setEmail] = useState('');
  const [joinedDate, setJoinedDate] = useState('');
  
  const [orders, setOrders] = useState<any[]>([]);

  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    if (!id) return;
    try {
      // Fetch Customer Data
      const { data: cData, error: cError } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .single();
        
      if (cError) throw cError;
      if (cData) {
        setFullName(cData.full_name || '');
        setPhone(cData.phone || '');
        setIsActive(cData.is_active);
        setEmail(cData.email || '');
        setJoinedDate(new Date(cData.created_at).toLocaleDateString() || 'Unknown');
      }

      // Fetch Customer Order History
      const { data: oData, error: oError } = await supabase
        .from('orders')
        .select('*, tenants(name)')
        .eq('customer_id', id)
        .order('created_at', { ascending: false });

      if (oError) {
          console.error("Orders Error:", oError);
      } else {
          setOrders(oData || []);
      }

    } catch (err: any) {
      Alert.alert('Error', 'Could not load customer profile structure');
    } finally {
      setInitialLoading(false);
    }
  };

  const handleUpdate = async () => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('users')
        .update({
          full_name: fullName,
          phone,
          is_active: isActive
        })
        .eq('id', id);

      if (error) throw error;
      
      Alert.alert('Success', 'Customer profile updated.', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update customer');
    } finally {
      setLoading(false);
    }
  };

  const totalSpent = orders.reduce((sum, order) => sum + (Number(order.total) || 0), 0);

  if (initialLoading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#FF9100" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView 
        style={styles.container} 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#2D3748" />
        </TouchableOpacity>
        <Text style={styles.title}>Customer Detail</Text>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
        
        {/* Customer Header summary */}
        <View style={styles.profileHero}>
            <View style={styles.avatar}>
                <Ionicons name="person" size={40} color="#FF9100" />
            </View>
            <Text style={styles.heroName}>{fullName || 'Unnamed Customer'}</Text>
            <Text style={styles.heroEmail}>{email}</Text>
            <Text style={styles.heroDate}>Joined: {joinedDate}</Text>
        </View>

        {/* Edit Form */}
        <View style={styles.section}>
            <Text style={styles.sectionTitle}>Profile Details</Text>
            
            <View style={styles.inputGroup}>
            <Text style={styles.label}>Full Name</Text>
            <TextInput style={styles.input} value={fullName} onChangeText={setFullName} />
            </View>

            <View style={styles.inputGroup}>
            <Text style={styles.label}>Phone Number</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            </View>

            <View style={styles.switchGroup}>
            <View>
                <Text style={styles.label}>Account Active</Text>
                <Text style={styles.subLabel}>Allows this customer to place new orders and login.</Text>
            </View>
            <Switch value={isActive} onValueChange={setIsActive} trackColor={{ false: '#CBD5E0', true: '#FBD38D' }} thumbColor={isActive ? '#FF9100' : '#FFF'} />
            </View>

            <TouchableOpacity 
            style={[styles.submitButton, loading && styles.submitButtonDisabled]} 
            onPress={handleUpdate}
            disabled={loading}
            >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitButtonText}>Update Customer</Text>}
            </TouchableOpacity>
        </View>

        {/* Orders Read Only */}
        <View style={styles.section}>
            <View style={styles.ordersHeaderRow}>
                <Text style={styles.sectionTitle}>Order History ({orders.length})</Text>
                <Text style={styles.totalSpentText}>Lifetime: ₹{totalSpent.toLocaleString()}</Text>
            </View>
            
            {orders.length === 0 ? (
                <View style={styles.emptyOrders}>
                    <Text style={styles.emptyOrdersText}>No orders placed yet.</Text>
                </View>
            ) : (
                orders.map((order, i) => (
                    <View key={order.id || i.toString()} style={styles.orderCard}>
                        <View style={styles.orderHeader}>
                          <Text style={styles.orderTenant}>Store: {order.tenants?.name || 'N/A'}</Text>
                          <Text style={styles.orderPrice}>₹{order.total}</Text>
                        </View>
                        <View style={styles.orderBody}>
                          <Text style={styles.orderDate}>{new Date(order.created_at).toLocaleString()}</Text>
                          <View style={styles.statusBadge}>
                              <Text style={styles.statusText}>{order.status}</Text>
                          </View>
                        </View>
                    </View>
                ))
            )}
        </View>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F9FC' },
  centered: { justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 16,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#EDF2F7',
  },
  backButton: { padding: 4, marginRight: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#2D3748' },
  profileHero: {
      backgroundColor: '#fff', padding: 24, paddingBottom: 32, alignItems: 'center', 
      borderBottomWidth: 1, borderBottomColor: '#EDF2F7'
  },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#FFEDD5', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  heroName: { fontSize: 22, fontWeight: '800', color: '#2D3748' },
  heroEmail: { fontSize: 14, color: '#718096', marginTop: 4 },
  heroDate: { fontSize: 12, color: '#A0AEC0', marginTop: 8, fontWeight: '600' },
  section: {
      backgroundColor: '#fff', marginTop: 8, padding: 20, borderBottomWidth: 1, borderBottomColor: '#EDF2F7'
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#2D3748', marginBottom: 16 },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 14, fontWeight: '600', color: '#4A5568', marginBottom: 6 },
  subLabel: { fontSize: 12, color: '#A0AEC0', marginBottom: 4, maxWidth: '80%' },
  input: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#2D3748',
  },
  switchGroup: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FAFCFF', padding: 16, borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 24 },
  submitButton: {
    backgroundColor: '#FF9100', borderRadius: 8, paddingVertical: 16, alignItems: 'center',
    shadowColor: '#FF9100', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  submitButtonDisabled: { backgroundColor: '#FBD38D', shadowOpacity: 0, elevation: 0 },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  
  ordersHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  totalSpentText: { fontSize: 14, fontWeight: '700', color: '#00C853' },
  emptyOrders: { backgroundColor: '#F7FAFC', padding: 20, borderRadius: 8, alignItems: 'center' },
  emptyOrdersText: { color: '#A0AEC0', fontStyle: 'italic' },
  
  orderCard: {
      backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, padding: 16, marginBottom: 12
  },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  orderTenant: { fontWeight: '600', color: '#2D3748', fontSize: 15 },
  orderPrice: { fontWeight: '800', color: '#2D3748', fontSize: 15 },
  orderBody: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderDate: { color: '#A0AEC0', fontSize: 12 },
  statusBadge: { backgroundColor: '#EDF2F7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  statusText: { fontSize: 11, fontWeight: '700', color: '#4A5568' }
});
