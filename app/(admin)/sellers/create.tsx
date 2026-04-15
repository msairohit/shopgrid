import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';

export default function CreateSeller() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [tenantId, setTenantId] = useState('');
  
  const [tenants, setTenants] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchTenants();
  }, []);

  const fetchTenants = async () => {
    try {
      const { data, error } = await supabase.from('tenants').select('id, name').order('name');
      if (error) throw error;
      setTenants(data || []);
      if (data && data.length > 0) {
        setTenantId(data[0].id);
      }
    } catch (error) {
      console.error('Failed to grab tenants', error);
    }
  };

  const handleCreate = async () => {
    if (!email.trim() || !fullName.trim() || !tenantId) {
      Alert.alert('Error', 'Please fill all required fields');
      return;
    }

    setLoading(true);
    try {
      // IDEALLY: We use Edge Functions or Supabase Admin API to create user without overriding session.
      // FOR DEV MVP: We use basic auth signup to populate auth.users, then insert into users table.
      
      const tempPassword = 'SellerTemp1!@' + Math.floor(Math.random() * 1000);
      
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password: tempPassword,
        options: {
            data: { full_name: fullName }
        }
      });

      if (authError) throw authError;
      
      if (!authData.user) {
         throw new Error("Auth user was not generated. Check configuration.");
      }

      const { error: dbError } = await supabase
        .from('users')
        .insert([{
          id: authData.user.id,
          email: email.toLowerCase(),
          role: 'seller',
          tenant_id: tenantId,
          full_name: fullName,
          phone,
          is_active: true
        }]);

      if (dbError) throw dbError;
      
      Alert.alert('Success', `Seller created securely. Temporary Password: ${tempPassword}\n\n(In production, this would silently send an invite link to the seller's email).`, [
        { text: 'OK', onPress: () => router.back() }
      ]);
      
    } catch (err: any) {
      console.error(err);
      Alert.alert('Configuration Error', err.message || 'Failed to create seller user');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView 
          style={{ flex: 1 }} 
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
            <Ionicons name="chevron-back" size={24} color="#2D3748" />
          </TouchableOpacity>
          <View style={styles.titleContainer}>
            <Text style={styles.headerTitle}>Add Seller</Text>
          </View>
          <View style={styles.headerBtn} />
        </View>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">

        <View style={styles.form}>
        <View style={styles.infoBanner}>
           <Ionicons name="information-circle" size={20} color="#3182CE" style={{marginRight: 8}} />
           <Text style={styles.infoText}>Adding a seller automatically generates an account in your Authentication pool and assigns them exclusively to a Tenant store.</Text>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Full Name *</Text>
          <TextInput
            style={styles.input}
            placeholder="John Doe"
            value={fullName}
            onChangeText={setFullName}
            placeholderTextColor="#A0AEC0"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Email Address *</Text>
          <TextInput
            style={styles.input}
            placeholder="john.doe@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholderTextColor="#A0AEC0"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            placeholder="+1 234 567 8900"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholderTextColor="#A0AEC0"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Assign to Tenant *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tenantScroll}>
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
            {tenants.length === 0 && (
                <Text style={styles.noTenants}>You must create a tenant first.</Text>
            )}
          </ScrollView>
        </View>

        <TouchableOpacity 
          style={[styles.submitButton, loading && styles.submitButtonDisabled]} 
          onPress={handleCreate}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitButtonText}>Create Seller Account</Text>
          )}
        </TouchableOpacity>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  form: { padding: 20 },
  infoBanner: {
      flexDirection: 'row', backgroundColor: '#EBF8FF', padding: 12, borderRadius: 8,
      marginBottom: 20, alignItems: 'center', borderWidth: 1, borderColor: '#BEE3F8'
  },
  infoText: { flex: 1, color: '#2B6CB0', fontSize: 13, lineHeight: 18 },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 14, fontWeight: '600', color: '#4A5568', marginBottom: 8 },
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
  noTenants: { color: '#E53E3E', fontStyle: 'italic', marginTop: 8 },
  submitButton: {
    backgroundColor: '#0066FF', borderRadius: 8, paddingVertical: 16, alignItems: 'center',
    marginTop: 10, shadowColor: '#0066FF', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  submitButtonDisabled: { backgroundColor: '#A0C4FF', shadowOpacity: 0, elevation: 0 },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
