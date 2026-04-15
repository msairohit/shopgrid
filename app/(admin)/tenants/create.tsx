import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import { supabase } from '../../../lib/supabase';

export default function CreateTenant() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [categoryType, setCategoryType] = useState('supermarket'); 
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [logoBase64, setLogoBase64] = useState<string | null>(null);

  const categories = ['medicines', 'clothes', 'supermarket'];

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

  const generateUUID = () => {
    let d = new Date().getTime();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        let r = (d + Math.random()*16)%16 | 0;
        d = Math.floor(d/16);
        return (c=='x' ? r : (r&0x3|0x8)).toString(16);
    });
  }

  const handleCreate = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'Tenant name is required');
      return;
    }

    setLoading(true);
    try {
      let uploadedLogoUrl = '';

      if (logoUri && logoBase64) {
        // Real upload using supabase storage with base64 decoded to arraybuffer
        const ext = logoUri.substring(logoUri.lastIndexOf('.') + 1);
        const fileName = `${generateUUID()}.${ext}`;
        
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('product-images') // Reusing bucket from F-001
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

      const { data, error } = await supabase
        .from('tenants')
        .insert([{
          name,
          category_type: categoryType,
          address,
          logo_url: uploadedLogoUrl || null,
          is_active: true
        }])
        .select();

      if (error) throw error;
      
      Alert.alert('Success', 'Tenant created securely.', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (err: any) {
      console.error(err);
      Alert.alert('Error', err.message || 'Failed to create tenant');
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
          <Text style={styles.headerTitle}>Create Tenant</Text>
        </View>
        <View style={styles.headerBtn} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled">

      <View style={styles.form}>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Tenant Name *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Apollo Pharmacy"
            value={name}
            onChangeText={setName}
            placeholderTextColor="#A0AEC0"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Category Type *</Text>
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
            placeholder="Physical address of the business..."
            value={address}
            onChangeText={setAddress}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            placeholderTextColor="#A0AEC0"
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
                <Text style={styles.imageEmptyText}>Tap to select an image from gallery</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity 
          style={[styles.submitButton, loading && styles.submitButtonDisabled]} 
          onPress={handleCreate}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitButtonText}>Create Tenant</Text>
          )}
        </TouchableOpacity>
      </View>
      </ScrollView>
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
  form: {
    padding: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4A5568',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#2D3748',
  },
  textArea: {
    minHeight: 100,
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#EDF2F7',
    marginRight: 8,
    marginBottom: 8,
  },
  chipActive: {
    backgroundColor: '#0066FF',
  },
  chipText: {
    color: '#4A5568',
    fontWeight: '500',
  },
  chipTextActive: {
    color: '#fff',
  },
  imagePicker: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    borderRadius: 12,
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imagePickerNoBorder: {
    borderWidth: 0,
  },
  imageEmptyState: {
    alignItems: 'center',
  },
  imageEmptyText: {
    color: '#A0AEC0',
    marginTop: 8,
    fontSize: 14,
  },
  imageSelectedState: {
    alignItems: 'center',
  },
  imageSelectedText: {
    color: '#38A169',
    marginTop: 8,
    fontSize: 14,
    fontWeight: '500',
  },
  submitButton: {
    backgroundColor: '#0066FF',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  submitButtonDisabled: {
    backgroundColor: '#A0C4FF',
    shadowOpacity: 0,
    elevation: 0,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
