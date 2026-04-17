import { Feather, Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { decode } from 'base64-arraybuffer';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../store/authStore';

export default function MedicineForm() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { tenant, user } = useAuthStore();

  const [loading, setLoading] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    brand: '',
    generic_name: '',
    category: 'Tablet',
    dosage: '',
    pack_size: '10',
    price: '',
    discount_pct: '0',
    stock: '0',
    expiry_date: '', // e.g. YYYY-MM-DD
    prescription_required: false,
    storage_instructions: '',
    side_effects: '',
    hsn_code: '',
    barcode: '',
  });

  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const [permission, requestPermission] = useCameraPermissions();
  const categories = ['Tablet', 'Syrup', 'Injection', 'Cream', 'Capsule', 'Drops', 'Powder', 'Other'];

  useEffect(() => {
    if (id) {
      fetchExistingProduct();
    }
  }, [id]);

  const fetchExistingProduct = async () => {
    try {
      setLoading(true);
      const { data: productData, error: productError } = await supabase
        .from('products')
        .select('*')
        .eq('id', id)
        .single();
      if (productError) throw productError;

      const { data: detailsData, error: detailsError } = await supabase
        .from('medicine_details')
        .select('*')
        .eq('product_id', id)
        .single();

      if (productData.images && productData.images.length > 0) {
        setImageUri(productData.images[0]);
        setImageBase64(null); // Clear base64 when loading existing image
      } else {
        setImageUri(null);
        setImageBase64(null);
      }
      setIsActive(productData.is_active);

      setForm({
        name: productData.name || '',
        brand: detailsData?.brand || '',
        generic_name: detailsData?.generic_name || '',
        category: detailsData?.category || 'Tablet',
        dosage: detailsData?.dosage || '',
        pack_size: (detailsData?.pack_size || 10).toString(),
        price: (detailsData?.mrp || productData.price || 0).toString(),
        discount_pct: (detailsData?.discount_pct || 0).toString(),
        stock: (productData.stock || 0).toString(),
        expiry_date: detailsData?.expiry_date || '',
        prescription_required: detailsData?.prescription_required || false,
        storage_instructions: detailsData?.storage_instructions || '',
        side_effects: detailsData?.side_effects || '',
        hsn_code: detailsData?.hsn_code || '',
        barcode: productData.barcode || '',
      });

    } catch (e: any) {
      Alert.alert('Error loading product', e.message);
    } finally {
      setLoading(false);
    }
  };

  const onDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate && event.type === 'set') {
      const formattedDate = selectedDate.toISOString().split('T')[0];
      updateForm('expiry_date', formattedDate);
    }
  };

  const handleImageOption = () => {
    Alert.alert('Product Image', 'Select an option', [
      { text: 'Take Photo', onPress: pickImageFromCamera },
      { text: 'Choose from Gallery', onPress: pickImageFromLibrary },
      { text: 'Cancel', style: 'cancel' }
    ]);
  };

  const processImageResult = (result: ImagePicker.ImagePickerResult) => {
    if (!result.canceled && result.assets && result.assets[0].base64) {
      setImageUri(result.assets[0].uri);
      setImageBase64(result.assets[0].base64);
    }
  };

  const pickImageFromLibrary = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });
    processImageResult(result);
  };

  const pickImageFromCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Camera permission is required to take photos.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });
    processImageResult(result);
  };

  const handleScannerOpen = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert('Permission needed', 'Camera permission is required to scan barcodes.');
        return;
      }
    }
    setShowScanner(true);
  };

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    setShowScanner(false);
    updateForm('barcode', data);
    Alert.alert('Scanned!', `Barcode: ${data}`);
  };

  const handleSave = async () => {
    if (!form.name || !form.price || !form.stock) {
      Alert.alert('Validation Error', 'Product Name, Price, and Stock are required.');
      return;
    }

    setLoading(true);
    let publicImageUrl = null;

    try {
      // 1. Upload Image (if any)
      if (imageBase64) {
        const tenantId = String(tenant.id);
        const filePath = `${tenantId}/${Date.now()}.jpg`;
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(filePath, decode(imageBase64), { contentType: 'image/jpeg' });

        if (uploadError) throw new Error(`Image upload failed: ${uploadError.message}`);

        const { data: { publicUrl } } = supabase.storage.from('product-images').getPublicUrl(filePath);
        publicImageUrl = publicUrl;
      }

      // 2. Insert or Update into `products` table
      const mrp = parseFloat(form.price);
      const discountPct = parseFloat(form.discount_pct) || 0;
      const sellPrice = mrp * (1 - discountPct / 100);

      let productAction;
      const productPayload: any = {
        name: form.name,
        price: sellPrice, // Save sell price in main table
        stock: parseInt(form.stock, 10),
        barcode: form.barcode,
      };
      if (publicImageUrl) {
        productPayload.images = [publicImageUrl];
      }

      if (id) {
        productAction = supabase.from('products').update(productPayload).eq('id', id).select('id').single();
      } else {
        productPayload.tenant_id = String(tenant.id);
        productPayload.seller_id = String(user?.id);
        productPayload.template_type = 'medicines';
        productPayload.is_active = true;
        if (!publicImageUrl && imageUri) productPayload.images = [imageUri]; // For fallback array
        else if (!publicImageUrl) productPayload.images = [];

        productAction = supabase.from('products').insert(productPayload).select('id').single();
      }

      const { data: productData, error: productError } = await productAction;
      if (productError) throw new Error(`Failed to save product: ${productError.message}`);

      // 3. Insert or Update into `medicine_details` table
      const detailsPayload = {
        brand: form.brand,
        manufacturer: form.brand, // mapping brand to manufacturer as per schema if applicable
        generic_name: form.generic_name,
        category: form.category,
        dosage: form.dosage,
        pack_size: parseInt(form.pack_size, 10) || 1,
        expiry_date: form.expiry_date || null,
        prescription_required: form.prescription_required,
        storage_instructions: form.storage_instructions,
        side_effects: form.side_effects,
        hsn_code: form.hsn_code,
        discount_pct: discountPct,
        mrp: mrp,
      };

      if (id) {
        const { error: detailsError } = await supabase.from('medicine_details').update(detailsPayload).eq('product_id', id);
        if (detailsError) throw new Error(`Failed to update medicine details: ${detailsError.message}`);
      } else {
        const { error: detailsError } = await supabase.from('medicine_details').insert({ ...detailsPayload, product_id: productData.id });
        if (detailsError) throw new Error(`Failed to save medicine details: ${detailsError.message}`);
      }

      Alert.alert('Success', `Product ${id ? 'updated' : 'added'} successfully!`, [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', e.message || 'An error occurred while saving.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeactivateToggle = async () => {
    try {
      const { error } = await supabase.from('products').update({ is_active: !isActive }).eq('id', id);
      if (error) throw error;
      setIsActive(!isActive);
      Alert.alert('Status updated', `Product is now ${!isActive ? 'Active' : 'Inactive'}`);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete Product', 'Are you sure you want to permanently delete this product?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            setLoading(true);
            const { error } = await supabase.from('products').delete().eq('id', id);
            if (error) throw error;
            Alert.alert('Deleted', 'Product deleted successfully', [
              { text: 'OK', onPress: () => router.back() }
            ]);
          } catch (e: any) {
            Alert.alert('Error', e.message);
            setLoading(false);
          }
        }
      },
    ]);
  };

  const updateForm = (key: keyof typeof form, value: string | boolean) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>{id ? 'Edit Medicine' : 'Add Medicine'}</Text>
        </View>
        <View style={styles.headerBtn} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>

          {/* Image Upload */}
          <View style={styles.imageSection}>
            <TouchableOpacity style={styles.imagePlaceholder} onPress={handleImageOption}>
              {imageUri ? (
                <Image
                  source={{ uri: imageUri }}
                  style={styles.productImage}
                  onError={() => {
                    console.log('Image failed to load, showing placeholder');
                    setImageUri(null);
                  }}
                />
              ) : null}
              {!imageUri && (
                <View style={styles.placeholderContent}>
                  <Feather name="camera" size={40} color="#D1D5DB" />
                  <Text style={styles.placeholderText}>Add Product Image</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Basic Info */}
          <Text style={styles.sectionTitle}>Basic Information</Text>
          <View style={styles.card}>
            <Text style={styles.label}>Product Name *</Text>
            <TextInput style={styles.input} placeholder="e.g. Paracetamol" value={form.name} onChangeText={(t) => updateForm('name', t)} />

            <View style={styles.row}>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Brand / Manufacturer</Text>
                <TextInput style={styles.input} placeholder="e.g. GSK" value={form.brand} onChangeText={(t) => updateForm('brand', t)} />
              </View>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Generic Name</Text>
                <TextInput style={styles.input} placeholder="e.g. Acetaminophen" value={form.generic_name} onChangeText={(t) => updateForm('generic_name', t)} />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.halfWidth}>
                 <Text style={styles.label}>Category</Text>
                 <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowCategoryDropdown(!showCategoryDropdown)}>
                   <Text style={styles.dropdownText}>{form.category}</Text>
                   <Feather name={showCategoryDropdown ? "chevron-up" : "chevron-down"} size={20} color="#6B7280" />
                 </TouchableOpacity>
              </View>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Barcode / EAN</Text>
                <View style={[styles.input, { paddingRight: 4, flexDirection: 'row', alignItems: 'center' }]}>
                  <TextInput
                    style={{ flex: 1, height: '100%' }}
                    placeholder="123456789"
                    value={form.barcode}
                    onChangeText={(t) => updateForm('barcode', t)}
                  />
                  <TouchableOpacity onPress={handleScannerOpen} style={{ padding: 8 }}>
                    <Ionicons name="barcode-outline" size={20} color="#0EA5E9" />
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {showCategoryDropdown && (
              <View style={styles.dropdownMenu}>
                {categories.map(cat => (
                  <TouchableOpacity
                    key={cat}
                    style={styles.dropdownItem}
                    onPress={() => { updateForm('category', cat); setShowCategoryDropdown(false); }}
                  >
                    <Text style={styles.dropdownItemText}>{cat}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          {/* Dosage & Sizing */}
          <Text style={styles.sectionTitle}>Dosage & Sizing</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Dosage Strength</Text>
                <TextInput style={styles.input} placeholder="e.g. 500mg" value={form.dosage} onChangeText={(t) => updateForm('dosage', t)} />
              </View>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Pack Size</Text>
                <TextInput style={styles.input} keyboardType="numeric" placeholder="e.g. 10" value={form.pack_size} onChangeText={(t) => updateForm('pack_size', t)} />
              </View>
            </View>
          </View>

          {/* Pricing & Stock */}
          <Text style={styles.sectionTitle}>Pricing & Stock</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Price per Pack (₹) *</Text>
                <TextInput style={styles.input} keyboardType="numeric" placeholder="0.00" value={form.price} onChangeText={(t) => updateForm('price', t)} />
              </View>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Stock Quantity *</Text>
                <TextInput style={styles.input} keyboardType="numeric" placeholder="0" value={form.stock} onChangeText={(t) => updateForm('stock', t)} />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Discount (%)</Text>
                <TextInput style={styles.input} keyboardType="numeric" placeholder="0" value={form.discount_pct} onChangeText={(t) => updateForm('discount_pct', t)} />
              </View>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>HSN Code</Text>
                <TextInput style={styles.input} placeholder="e.g. 3004" value={form.hsn_code} onChangeText={(t) => updateForm('hsn_code', t)} />
              </View>
            </View>
          </View>

          {/* Medical Details */}
          <Text style={styles.sectionTitle}>Medical Details</Text>
          <View style={styles.card}>
            <Text style={styles.label}>Expiry Date</Text>
            <TouchableOpacity
              style={[styles.input, { justifyContent: 'center' }]}
              onPress={() => setShowDatePicker(true)}
            >
              <Text style={{ color: form.expiry_date ? '#111827' : '#9CA3AF' }}>
                {form.expiry_date || 'YYYY-MM-DD'}
              </Text>
            </TouchableOpacity>
            {showDatePicker && (
              <DateTimePicker
                value={form.expiry_date ? new Date(form.expiry_date) : new Date()}
                mode="date"
                display="default"
                onChange={onDateChange}
                minimumDate={new Date()}
              />
            )}

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Prescription Required</Text>
              <Switch
                value={form.prescription_required}
                onValueChange={(v) => updateForm('prescription_required', v)}
                trackColor={{ false: '#D1D5DB', true: '#34D399' }}
                thumbColor={form.prescription_required ? '#059669' : '#F3F4F6'}
              />
            </View>

            <Text style={styles.label}>Storage Instructions</Text>
            <TextInput style={[styles.input, styles.textArea]} placeholder="e.g. Store below 30°C in a dry place" multiline numberOfLines={2} value={form.storage_instructions} onChangeText={(t) => updateForm('storage_instructions', t)} />

            <Text style={styles.label}>Side Effects</Text>
            <TextInput style={[styles.input, styles.textArea]} placeholder="Brief side effects overview" multiline numberOfLines={3} value={form.side_effects} onChangeText={(t) => updateForm('side_effects', t)} />
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      <View style={styles.footer}>
        {id && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.secondaryBtn, isActive ? styles.deactivateBtn : styles.reactivateBtn]}
              onPress={handleDeactivateToggle}
            >
              <Feather name={isActive ? "eye-off" : "eye"} size={18} color={isActive ? "#B91C1C" : "#047857"} style={{ marginRight: 6 }} />
              <Text style={[styles.secondaryBtnText, isActive ? styles.deactivateText : styles.reactivateText]}>
                {isActive ? 'Deactivate' : 'Reactivate'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.secondaryBtn, styles.deleteBtn]}
              onPress={handleDelete}
            >
              <Feather name="trash-2" size={18} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={[styles.secondaryBtnText, { color: '#FFF' }]}>Delete</Text>
            </TouchableOpacity>
          </View>
        )}
        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <>
              <Feather name="check" size={20} color="#FFF" style={{ marginRight: 8 }} />
              <Text style={styles.saveBtnText}>Save Product</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Barcode Scanner Modal */}
      <Modal visible={showScanner} animationType="slide">
        <View style={styles.scannerOverlay}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            onBarcodeScanned={handleBarCodeScanned}
            barcodeScannerSettings={{
              barcodeTypes: ["ean13", "ean8", "qr", "upc_a", "upc_e", "code128", "code39", "code93", "itf14"],
            }}
          />
          <View style={styles.scannerHeader}>
             <Text style={styles.scannerTitle}>Scan Barcode</Text>
          </View>
          <View style={styles.scannerFocus}>
             <View style={styles.scannerFocusBorder} />
          </View>
          <TouchableOpacity style={styles.closeScanner} onPress={() => setShowScanner(false)}>
            <Ionicons name="close-circle" size={60} color="#FFF" />
            <Text style={styles.closeScannerText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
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
    color: '#111827',
  },
  scrollContent: { padding: 16 },
  imageSection: { alignItems: 'center', marginBottom: 20 },
  imagePlaceholder: {
    width: 140,
    height: 140,
    borderRadius: 16,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#D1D5DB',
    borderStyle: 'dashed',
    overflow: 'hidden',
  },
  productImage: { width: '100%', height: '100%' },
  placeholderContent: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  placeholderText: { marginTop: 8, fontSize: 13, color: '#6B7280', fontWeight: '500' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#374151', marginBottom: 8, marginLeft: 4 },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  label: { fontSize: 13, fontWeight: '600', color: '#6B7280', marginBottom: 6 },
  input: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111827',
    marginBottom: 16,
  },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: 12 },
  halfWidth: { flex: 1 },
  dropdownTrigger: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 16,
  },
  dropdownText: { fontSize: 15, color: '#111827' },
  dropdownMenu: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    marginBottom: 16,
    marginTop: -12,
    overflow: 'hidden',
  },
  dropdownItem: { padding: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  dropdownItemText: { fontSize: 15, color: '#374151' },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 4,
  },
  switchLabel: { fontSize: 15, fontWeight: '500', color: '#374151' },
  footer: {
    backgroundColor: '#FFF',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  saveBtn: {
    backgroundColor: '#0EA5E9',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
  },
  saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryBtnText: { fontSize: 15, fontWeight: '600' },
  deactivateBtn: { backgroundColor: '#FEE2E2', borderColor: '#FECACA' },
  deactivateText: { color: '#B91C1C' },
  reactivateBtn: { backgroundColor: '#D1FAE5', borderColor: '#A7F3D0' },
  reactivateText: { color: '#047857' },
  deleteBtn: { backgroundColor: '#EF4444', borderColor: '#DC2626' },
  scannerOverlay: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  scannerHeader: { position: 'absolute', top: 60, width: '100%', alignItems: 'center' },
  scannerTitle: { color: '#FFF', fontSize: 20, fontWeight: 'bold' },
  scannerFocus: { width: 250, height: 250, borderWidth: 0, justifyContent: 'center', alignItems: 'center' },
  scannerFocusBorder: { width: '100%', height: '100%', borderWidth: 2, borderColor: '#0EA5E9', borderRadius: 20 },
  closeScanner: { position: 'absolute', bottom: 60, alignItems: 'center' },
  closeScannerText: { color: '#FFF', marginTop: 8, fontSize: 16, fontWeight: '600' }
});
