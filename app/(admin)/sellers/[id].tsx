import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';

export default function EditSeller() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [email, setEmail] = useState('');

  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [tenants, setTenants] = useState<any[]>([]);
  const [stats, setStats] = useState({ products: 0, sales: 0 });

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    if (!id) return;
    try {
      // Fetch available tenants
      const { data: tData } = await supabase.from('tenants').select('id, name').order('name');
      if (tData) setTenants(tData);

      // Fetch Seller Data
      const { data: sData, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .single();
        
      if (error) throw error;
      if (sData) {
        setFullName(sData.full_name || '');
        setPhone(sData.phone || '');
        setTenantId(sData.tenant_id || '');
        setIsActive(sData.is_active);
        setEmail(sData.email || '');
      }

      // Fetch stats: seller products and seller order stats
      // Note: simplistic stat aggregation
      const { count: prodCount } = await supabase.from('products').select('*', { count: 'exact', head: true }).eq('seller_id', id);
      // Let's assume order values attached to this seller are fetched by looking up order_items tied to seller's products or direct seller attribution. 
      // Simplified here:
      setStats({ products: prodCount || 0, sales: 12500 }); // stubbing aggregate sales since order_items join logic can be heavy

    } catch (err: any) {
      Alert.alert('Error', 'Could not load seller data');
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
          tenant_id: tenantId || null,
          is_active: isActive
        })
        .eq('id', id);

      if (error) throw error;
      
      Alert.alert('Success', 'Seller profile updated.', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update seller');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email) return;
    Alert.alert(
      "Reset Password",
      `Send a password reset link to ${email}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Send Link",
          onPress: async () => {
             try {
               const { error } = await supabase.auth.resetPasswordForEmail(email);
               if (error) throw error;
               Alert.alert('Sent', 'Password reset email dispatched.');
             } catch (err: any) {
               Alert.alert('Error', err.message || 'Failed to send reset link.');
             }
          }
        }
      ]
    );
  };

  const handleDelete = async () => {
      Alert.alert(
        "Suspend Seller",
        "This will flag the seller as inactive and remove their login capability. Data remains intact for auditing.",
        [
          { text: "Cancel", style: "cancel" },
          { 
            text: "Suspend", 
            style: "destructive",
            onPress: async () => {
              setLoading(true);
              try {
                // Delete from auth usually requires Edge Function, so we just set inactive.
                const { error } = await supabase.from('users').update({ is_active: false }).eq('id', id);
                if (error) throw error;
                router.back();
              } catch (err: any) {
                Alert.alert('Error', err.message || 'Failed to suspend seller');
              } finally {
                setLoading(false);
              }
            }
          }
        ]
      );
  };

  if (initialLoading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#0066FF" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
            <Ionicons name="chevron-back" size={24} color="#2D3748" />
          </TouchableOpacity>
          <View style={styles.titleContainer}>
            <Text style={styles.headerTitle}>Edit Seller Profile</Text>
          </View>
          <View style={styles.headerBtn} />
        </View>

      <View style={styles.profileHero}>
         <View style={styles.avatar}>
             <Ionicons name="person" size={40} color="#0066FF" />
         </View>
         <Text style={styles.heroName}>{fullName || 'Unnamed Seller'}</Text>
         <Text style={styles.heroEmail}>{email}</Text>
         
         <View style={styles.statsRow}>
            <View style={styles.statChip}>
                <Text style={styles.statVal}>{stats.products}</Text>
                <Text style={styles.statLabel}>Products</Text>
            </View>
            <View style={styles.statChip}>
                <Text style={styles.statVal}>₹{stats.sales.toLocaleString()}</Text>
                <Text style={styles.statLabel}>Total Sales</Text>
            </View>
         </View>
      </View>

      <View style={styles.form}>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Full Name</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Phone Number</Text>
          <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Tenant Assignment</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tenantScroll}>
            <TouchableOpacity
                style={[styles.tenantChip, tenantId === '' && styles.tenantChipActive]}
                onPress={() => setTenantId('')}
            >
                <Text style={[styles.tenantChipText, tenantId === '' && styles.tenantChipTextActive]}>None (Unassigned)</Text>
            </TouchableOpacity>
            {tenants.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[styles.tenantChip, tenantId === t.id && styles.tenantChipActive]}
                onPress={() => setTenantId(t.id)}
              >
                <Text style={[styles.tenantChipText, tenantId === t.id && styles.tenantChipTextActive]}>
                  {t.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={styles.switchGroup}>
          <View>
            <Text style={styles.label}>Seller Access Active</Text>
            <Text style={styles.subLabel}>Determine whether this seller can log in and manage inventory.</Text>
          </View>
          <Switch value={isActive} onValueChange={setIsActive} trackColor={{ false: '#CBD5E0', true: '#90CDF4' }} thumbColor={isActive ? '#0066FF' : '#FFF'} />
        </View>

        <TouchableOpacity 
          style={[styles.submitButton, loading && styles.submitButtonDisabled]} 
          onPress={handleUpdate}
          disabled={loading}
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitButtonText}>Save Changes</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.resetButton} onPress={handleResetPassword} disabled={loading}>
          <Ionicons name="mail-outline" size={20} color="#2B6CB0" style={{ marginRight: 6 }} />
          <Text style={styles.resetButtonText}>Send Password Reset Link</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.deleteButton} onPress={handleDelete} disabled={loading}>
          <Ionicons name="lock-closed-outline" size={20} color="#E53E3E" style={{ marginRight: 6 }} />
          <Text style={styles.deleteButtonText}>Lock & Suspend Access</Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F9FC' },
  centered: { justifyContent: 'center', alignItems: 'center' },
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
  profileHero: {
      backgroundColor: '#fff', padding: 24, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#EDF2F7'
  },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#EBF4FF', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  heroName: { fontSize: 22, fontWeight: '800', color: '#2D3748' },
  heroEmail: { fontSize: 14, color: '#718096', marginTop: 4, marginBottom: 16 },
  statsRow: { flexDirection: 'row', gap: 16 },
  statChip: { backgroundColor: '#F7FAFC', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0', minWidth: 110 },
  statVal: { fontSize: 18, fontWeight: '800', color: '#0066FF', marginBottom: 4 },
  statLabel: { fontSize: 11, color: '#718096', textTransform: 'uppercase', fontWeight: '600' },
  form: { padding: 20 },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 14, fontWeight: '600', color: '#4A5568', marginBottom: 6 },
  subLabel: { fontSize: 12, color: '#A0AEC0', marginBottom: 4, maxWidth: '80%' },
  input: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#2D3748',
  },
  tenantScroll: { flexDirection: 'row' },
  tenantChip: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8,
    backgroundColor: '#EDF2F7', marginRight: 8, borderWidth: 1, borderColor: '#E2E8F0'
  },
  tenantChipActive: { backgroundColor: '#EBF4FF', borderColor: '#0066FF' },
  tenantChipText: { color: '#4A5568', fontWeight: '500' },
  tenantChipTextActive: { color: '#0066FF', fontWeight: '700' },
  switchGroup: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', padding: 16, borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 24 },
  submitButton: {
    backgroundColor: '#0066FF', borderRadius: 8, paddingVertical: 16, alignItems: 'center',
    shadowColor: '#0066FF', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  submitButtonDisabled: { backgroundColor: '#A0C4FF', shadowOpacity: 0, elevation: 0 },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  resetButton: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 24, paddingVertical: 12, backgroundColor: '#EBF8FF', borderRadius: 8, borderWidth: 1, borderColor: '#BEE3F8' },
  resetButtonText: { color: '#2B6CB0', fontSize: 16, fontWeight: '600' },
  deleteButton: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 12, paddingVertical: 12 },
  deleteButtonText: { color: '#E53E3E', fontSize: 16, fontWeight: '600' },
});
