import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, Alert, ScrollView, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';

export default function CreateDeliveryAgent() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [tenants, setTenants] = useState<any[]>([]);
  const [showTenantPicker, setShowTenantPicker] = useState(false);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    tenant_id: '',
    tenant_name: '',
  });

  useEffect(() => {
    fetchTenants();
  }, []);

  const fetchTenants = async () => {
    const { data } = await supabase.from('tenants').select('id, name').order('name');
    setTenants(data || []);
  };

  const handleCreate = async () => {
    if (!form.name || !form.phone || !form.tenant_id) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from('delivery_agents')
        .insert([{
          name: form.name,
          phone: form.phone,
          tenant_id: form.tenant_id,
          is_active: true
        }]);

      if (error) throw error;

      Alert.alert('Success', 'Delivery agent created successfully', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color="#2D3748" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>Add Agent</Text>
        </View>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Full Name</Text>
          <View style={styles.inputWrapper}>
            <Ionicons name="person-outline" size={20} color="#718096" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Enter agent name"
              value={form.name}
              onChangeText={(t) => setForm({ ...form, name: t })}
              placeholderTextColor="#A0AEC0"
            />
          </View>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Phone Number</Text>
          <View style={styles.inputWrapper}>
            <Ionicons name="call-outline" size={20} color="#718096" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Enter phone number"
              value={form.phone}
              onChangeText={(t) => setForm({ ...form, phone: t })}
              keyboardType="phone-pad"
              placeholderTextColor="#A0AEC0"
            />
          </View>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Assign Tenant</Text>
          <TouchableOpacity 
            style={styles.inputWrapper}
            onPress={() => setShowTenantPicker(true)}
          >
            <Ionicons name="business-outline" size={20} color="#718096" style={styles.inputIcon} />
            <Text style={[styles.input, !form.tenant_name && { color: '#A0AEC0' }]} numberOfLines={1}>
              {form.tenant_name || 'Select a tenant'}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#718096" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity 
          style={[styles.submitBtn, loading && styles.disabledBtn]} 
          onPress={handleCreate}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitBtnText}>Create Agent</Text>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* Tenant Picker Modal */}
      <Modal visible={showTenantPicker} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                  <View style={styles.modalHeader}>
                      <Text style={styles.modalTitle}>Select Tenant</Text>
                      <TouchableOpacity onPress={() => setShowTenantPicker(false)}>
                          <Ionicons name="close" size={24} color="#2D3748" />
                      </TouchableOpacity>
                  </View>
                  <ScrollView showsVerticalScrollIndicator={false}>
                      {tenants.map((t) => (
                          <TouchableOpacity 
                             key={t.id}
                             style={styles.tenantItem}
                             onPress={() => { 
                               setForm({ ...form, tenant_id: t.id, tenant_name: t.name }); 
                               setShowTenantPicker(false); 
                             }}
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
    height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#EDF2F7',
  },
  headerBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  titleContainer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#2D3748' },
  content: { padding: 24 },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 14, fontWeight: '600', color: '#4A5568', marginBottom: 8 },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 12, height: 50,
  },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 15, color: '#2D3748' },
  submitBtn: {
    backgroundColor: '#0066FF', height: 54, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center', marginTop: 30,
    shadowColor: '#0066FF', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4,
  },
  disabledBtn: { backgroundColor: '#A0AEC0', shadowOpacity: 0 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '60%', padding: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#2D3748' },
  tenantItem: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#EDF2F7' },
  tenantItemText: { fontSize: 16, color: '#4A5568', fontWeight: '500' },
});
