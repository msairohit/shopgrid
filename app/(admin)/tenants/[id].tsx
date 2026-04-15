import { Ionicons } from '@expo/vector-icons';
import { decode } from 'base64-arraybuffer';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';

interface TenantStats {
  sellerCount: number;
  customerCount: number;
  totalOrders: number;
  revenue: number;
}

export default function EditTenant() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  const [name, setName] = useState('');
  const [categoryType, setCategoryType] = useState('supermarket');
  const [address, setAddress] = useState('');
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [logoBase64, setLogoBase64] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(true);

  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<TenantStats>({ sellerCount: 0, customerCount: 0, totalOrders: 0, revenue: 0 });

  const categories = ['medicines', 'clothes', 'supermarket'];

  useEffect(() => {
    fetchTenantData();
  }, [id]);

  const fetchTenantData = async () => {
    if (!id) return;
    try {
      // 1. Fetch Tenant basic info
      const { data, error } = await supabase
        .from('tenants')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      if (data) {
        setName(data.name || '');
        setCategoryType(data.category_type || 'supermarket');
        setAddress(data.address || '');
        setLogoUri(data.logo_url || null);
        setIsActive(data.is_active);
      }

      // 2. Fetch Stats
      const { count: sCount } = await supabase.from('users').select('*', { count: 'exact', head: true }).eq('tenant_id', id).eq('role', 'seller');
      const { count: cCount } = await supabase.from('users').select('*', { count: 'exact', head: true }).eq('tenant_id', id).eq('role', 'customer');
      const { data: oData, count: oCount } = await supabase.from('orders').select('total', { count: 'exact' }).eq('tenant_id', id);

      const totalRevenue = oData ? oData.reduce((acc, curr) => acc + (Number(curr.total) || 0), 0) : 0;

      setStats({
        sellerCount: sCount || 0,
        customerCount: cCount || 0,
        totalOrders: oCount || 0,
        revenue: totalRevenue,
      });

    } catch (err: any) {
      console.error(err);
      Alert.alert('Error', 'Could not load tenant data');
    } finally {
      setInitialLoading(false);
    }
  };

  const generateUUID = () => {
    let d = new Date().getTime();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      let r = (d + Math.random() * 16) % 16 | 0;
      d = Math.floor(d / 16);
      return (c == 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  const handleUpdate = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'Tenant name is required');
      return;
    }

    setLoading(true);
    try {
      let uploadedLogoUrl = logoUri;

      // Simplistic check to see if it's a local URI requiring upload
      if (logoUri && !logoUri.startsWith('http') && logoBase64) {
        const ext = logoUri.substring(logoUri.lastIndexOf('.') + 1);
        const fileName = `${generateUUID()}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(`tenant-logos/${fileName}`, decode(logoBase64), {
            contentType: `image/${ext === 'jpg' ? 'jpeg' : ext}`,
          });

        if (uploadError) {
          console.error("Logo upload failed: ", uploadError);
          throw new Error("Logo upload failed: " + uploadError.message);
        } else {
          const { data: publicData } = supabase.storage
            .from('product-images')
            .getPublicUrl(`tenant-logos/${fileName}`);
          uploadedLogoUrl = publicData.publicUrl;
        }
      }

      const { error } = await supabase
        .from('tenants')
        .update({
          name,
          category_type: categoryType,
          address,
          logo_url: uploadedLogoUrl,
          // Not modifying is_active here; could be handled via index UI. Or you can add a checkbox here.
        })
        .eq('id', id);

      if (error) throw error;

      Alert.alert('Success', 'Tenant updated securely.', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (err: any) {
      console.error(err);
      Alert.alert('Error', err.message || 'Failed to update tenant');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    Alert.alert(
      "Confirm Delete",
      "Are you sure you want to delete this tenant completely?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              const { error } = await supabase.from('tenants').delete().eq('id', id);
              if (error) throw error;
              router.back();
            } catch (err: any) {
              console.error(err);
              Alert.alert('Error', err.message || 'Failed to delete tenant');
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      setLogoUri(result.assets[0].uri);
      setLogoBase64(result.assets[0].base64 || null);
    }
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
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color="#2D3748" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>Edit Tenant</Text>
        </View>
        <View style={styles.headerBtn} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled">

        <View style={styles.statsSection}>
          <Text style={styles.statsTitle}>Analytics Overview</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{stats.sellerCount}</Text>
              <Text style={styles.statLbl}>Sellers</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{stats.customerCount}</Text>
              <Text style={styles.statLbl}>Customers</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{stats.totalOrders}</Text>
              <Text style={styles.statLbl}>Orders</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#00C853' }]}>₹{stats.revenue.toLocaleString()}</Text>
              <Text style={styles.statLbl}>Revenue</Text>
            </View>
          </View>
        </View>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Tenant Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Category Type</Text>
            <View style={styles.chipContainer}>
              {categories.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.chip, categoryType === cat && styles.chipActive]}
                  onPress={() => setCategoryType(cat)}
                >
                  <Text style={[styles.chipText, categoryType === cat && styles.chipTextActive]}>
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Address</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={address}
              onChangeText={setAddress}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Logo</Text>
            <TouchableOpacity style={[styles.imagePicker, logoUri && styles.imagePickerNoBorder]} onPress={pickImage}>
              {logoUri ? (
                <Image source={{ uri: logoUri }} style={{ width: '100%', height: '100%', borderRadius: 12 }} resizeMode="cover" />
              ) : (
                <View style={styles.imageEmptyState}>
                  <Ionicons name="image-outline" size={32} color="#A0AEC0" />
                  <Text style={styles.imageEmptyText}>Tap to select an image</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleUpdate}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitButtonText}>Save Changes</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.deleteButton}
            onPress={handleDelete}
            disabled={loading}
          >
            <Ionicons name="trash-outline" size={20} color="#E53E3E" style={{ marginRight: 6 }} />
            <Text style={styles.deleteButtonText}>Delete Tenant</Text>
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
  statsSection: {
    padding: 16, backgroundColor: '#fff', marginBottom: 8,
    borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
  },
  statsTitle: { fontSize: 16, fontWeight: '700', color: '#4A5568', marginBottom: 12 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  statBox: { width: '48%', backgroundColor: '#F7FAFC', borderRadius: 8, padding: 12, marginBottom: 8, alignItems: 'center' },
  statVal: { fontSize: 20, fontWeight: '800', color: '#2D3748', marginBottom: 4 },
  statLbl: { fontSize: 12, color: '#718096', fontWeight: '500' },
  form: { padding: 20 },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 14, fontWeight: '600', color: '#4A5568', marginBottom: 8 },
  input: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#2D3748',
  },
  textArea: { minHeight: 100 },
  chipContainer: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#EDF2F7',
    marginRight: 8, marginBottom: 8,
  },
  chipActive: { backgroundColor: '#0066FF' },
  chipText: { color: '#4A5568', fontWeight: '500' },
  chipTextActive: { color: '#fff' },
  imagePicker: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderStyle: 'dashed',
    borderRadius: 12, height: 120, justifyContent: 'center', alignItems: 'center',
  },
  imagePickerNoBorder: { borderWidth: 0 },
  imageEmptyState: { alignItems: 'center' },
  imageEmptyText: { color: '#A0AEC0', marginTop: 8, fontSize: 14 },
  imageSelectedState: { alignItems: 'center' },
  imageSelectedText: { color: '#38A169', marginTop: 8, fontSize: 14, fontWeight: '500' },
  submitButton: {
    backgroundColor: '#0066FF', borderRadius: 8, paddingVertical: 16, alignItems: 'center',
    marginTop: 10, shadowColor: '#0066FF', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  submitButtonDisabled: { backgroundColor: '#A0C4FF', shadowOpacity: 0, elevation: 0 },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  deleteButton: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    marginTop: 24, paddingVertical: 12,
  },
  deleteButtonText: { color: '#E53E3E', fontSize: 16, fontWeight: '600' },
});
