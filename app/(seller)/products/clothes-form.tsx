import { Feather, Ionicons } from '@expo/vector-icons';
import { decode } from 'base64-arraybuffer';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../store/authStore';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'];
const GENDERS = ['Men', 'Women', 'Kids', 'Unisex'];
const CATEGORIES = [
  'Shirt',
  'T-Shirt',
  'Jeans',
  'Trousers',
  'Dress',
  'Kurta',
  'Saree',
  'Jacket',
  'Sweatshirt',
  'Other',
];
const PRESET_COLORS = [
  { name: 'Black', hex: '#000000' },
  { name: 'White', hex: '#FFFFFF' },
  { name: 'Red', hex: '#EF4444' },
  { name: 'Blue', hex: '#3B82F6' },
  { name: 'Green', hex: '#10B981' },
  { name: 'Yellow', hex: '#F59E0B' },
  { name: 'Pink', hex: '#EC4899' },
  { name: 'Grey', hex: '#6B7280' },
  { name: 'Navy', hex: '#1E3A8A' },
  { name: 'Beige', hex: '#F5F5DC' },
];

interface ImageAsset {
  uri: string;
  base64?: string | null;
  isNew?: boolean;
}

export default function ClothesForm() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { tenant, user } = useAuthStore();

  const [loading, setLoading] = useState(false);
  const [images, setImages] = useState<ImageAsset[]>([]);
  const [isActive, setIsActive] = useState(true);

  const [form, setForm] = useState({
    name: '',
    brand: '',
    category: 'Shirt',
    gender: 'Men',
    fabric: '',
    price: '',
    discounted_price: '',
    care_instructions: '',
    country_of_origin: 'India',
    hsn_code: '',
    tags: '',
    barcode: '',
  });

  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [stockMatrix, setStockMatrix] = useState<Record<string, Record<string, string>>>({});

  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [showGenderDropdown, setShowGenderDropdown] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [customColorName, setCustomColorName] = useState('');
  const [customColorHex, setCustomColorHex] = useState('#000000');
  const [showColorPicker, setShowColorPicker] = useState(false);

  const [permission, requestPermission] = useCameraPermissions();

  const SUGGESTED_TAGS = ['Casual', 'Formal', 'Summer', 'Winter', 'Cotton', 'Premium', 'Ethnic', 'Party Wear', 'Trending', 'New Arrival'];
  const SMART_PALETTE = {
    'Pastels': ['#FFB7B2', '#FFDAC1', '#E2F0CB', '#B5EAD7', '#C7CEEA'],
    'Earthy': ['#4B3621', '#8B4513', '#A0522D', '#6B8E23', '#556B2F'],
    'Vibrant': ['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF'],
  };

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
        .from('clothes_details')
        .select('*')
        .eq('product_id', id)
        .single();

      if (productData.images && productData.images.length > 0) {
        setImages(productData.images.map((img: string) => ({ uri: img, isNew: false })));
      }
      setIsActive(productData.is_active);

      setForm({
        name: productData.name || '',
        brand: detailsData?.brand || '',
        category: detailsData?.category || 'Shirt',
        gender: detailsData?.gender || 'Men',
        fabric: detailsData?.fabric || '',
        price: (detailsData?.mrp || productData.price || 0).toString(),
        discounted_price: (detailsData?.discounted_price || productData.price || 0).toString(),
        care_instructions: detailsData?.care_instructions || '',
        country_of_origin: detailsData?.country_of_origin || 'India',
        hsn_code: detailsData?.hsn_code || '',
        tags: detailsData?.tags ? detailsData.tags.join(', ') : '',
        barcode: productData.barcode || '',
      });

      if (detailsData?.sizes) setSelectedSizes(detailsData.sizes);
      if (detailsData?.colors) {
        // Handle both simple strings and 'name|hex' formats
        const restoredColors = detailsData.colors.map((c: string) => {
          if (c.includes('|')) {
            const [name, hex] = c.split('|');
            // Update PRESET_COLORS if not found
            if (!PRESET_COLORS.find(pc => pc.name === name)) {
              PRESET_COLORS.push({ name, hex });
            }
            return name;
          }
          return c;
        });
        setSelectedColors(restoredColors);
      }
      if (detailsData?.stock_matrix) setStockMatrix(detailsData.stock_matrix);

    } catch (e: any) {
      Alert.alert('Error loading product', e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleImagePick = async () => {
    if (images.length >= 5) {
      Alert.alert('Limit Reached', 'You can only upload up to 5 images.');
      return;
    }

    Alert.alert('Product Image', 'Select an option', [
      { text: 'Take Photo', onPress: pickImageFromCamera },
      { text: 'Choose from Gallery', onPress: pickImageFromLibrary },
      { text: 'Cancel', style: 'cancel' }
    ]);
  };

  const pickImageFromLibrary = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });
    if (!result.canceled && result.assets && result.assets[0].base64) {
      setImages(prev => [...prev, { uri: result.assets[0].uri, base64: result.assets[0].base64, isNew: true }]);
    }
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
    if (!result.canceled && result.assets && result.assets[0].base64) {
      setImages(prev => [...prev, { uri: result.assets[0].uri, base64: result.assets[0].base64, isNew: true }]);
    }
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

  const removeImage = (index: number) => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  const toggleSize = (size: string) => {
    setSelectedSizes(prev => {
      if (prev.includes(size)) {
        return prev.filter(s => s !== size);
      } else {
        return [...prev, size];
      }
    });
  };

  const toggleColor = (colorName: string) => {
    setSelectedColors(prev => {
      if (prev.includes(colorName)) {
        return prev.filter(c => c !== colorName);
      } else {
        return [...prev, colorName];
      }
    });
  };

  const addCustomColor = () => {
    if (!customColorName.trim()) {
      Alert.alert('Error', 'Please enter a color name');
      return;
    }
    const colorObj = { name: customColorName.trim(), hex: customColorHex };
    // Add to presets if not already there (locally for this session)
    if (!PRESET_COLORS.find(c => c.name.toLowerCase() === colorObj.name.toLowerCase())) {
      PRESET_COLORS.push(colorObj);
    }
    toggleColor(colorObj.name);
    setCustomColorName('');
    setShowColorPicker(false);
  };

  const addTag = (tag: string) => {
    const currentTags = form.tags.split(',').map(t => t.trim()).filter(t => t !== '');
    if (!currentTags.includes(tag)) {
      const newTags = [...currentTags, tag].join(', ');
      updateForm('tags', newTags);
    }
  };

  const updateStock = (size: string, color: string, value: string) => {
    setStockMatrix(prev => ({
      ...prev,
      [size]: {
        ...(prev[size] || {}),
        [color]: value
      }
    }));
  };

  const totalStock = Object.values(stockMatrix).reduce((acc, colorsObj) => {
    return acc + Object.values(colorsObj || {}).reduce((cAcc, val) => cAcc + (parseInt(val || '0', 10) || 0), 0);
  }, 0);

  const handleSave = async () => {
    if (!form.name || !form.price || selectedSizes.length === 0 || selectedColors.length === 0) {
      Alert.alert('Validation Error', 'Product Name, Price, at least one Size and Color are required.');
      return;
    }

    setLoading(true);

    try {
      const tenantId = String(tenant.id);
      const uploadedImageUrls: string[] = [];

      // 1. Upload new images
      for (const img of images) {
        if (img.isNew && img.base64) {
          const filePath = `${tenantId}/${Date.now()}_${Math.random().toString(36).substring(7)}.jpg`;
          const { data: uploadData, error: uploadError } = await supabase.storage
            .from('product-images')
            .upload(filePath, decode(img.base64), { contentType: 'image/jpeg' });

          if (uploadError) throw new Error(`Image upload failed: ${uploadError.message}`);

          const { data: { publicUrl } } = supabase.storage.from('product-images').getPublicUrl(filePath);
          uploadedImageUrls.push(publicUrl);
        } else {
          uploadedImageUrls.push(img.uri);
        }
      }

      // 2. Prepare Product Payload
      const mrp = parseFloat(form.price);
      const discountedPrice = parseFloat(form.discounted_price) || mrp;
      const discountPct = mrp > 0 ? Math.round(((mrp - discountedPrice) / mrp) * 100) : 0;

      const productPayload: any = {
        name: form.name,
        price: discountedPrice, // Sell price
        stock: totalStock,
        images: uploadedImageUrls,
        barcode: form.barcode,
      };

      let productId = id;

      if (id) {
        const { error: productError } = await supabase.from('products').update(productPayload).eq('id', id);
        if (productError) throw productError;
      } else {
        productPayload.tenant_id = tenantId;
        productPayload.seller_id = String(user?.id);
        productPayload.template_type = 'clothes';
        productPayload.is_active = true;

        const { data: productData, error: productError } = await supabase.from('products').insert(productPayload).select('id').single();
        if (productError) throw productError;
        productId = productData.id;
      }

      // 3. Prepare Details Payload
      const detailsPayload = {
        product_id: productId,
        brand: form.brand,
        category: form.category,
        gender: form.gender,
        fabric: form.fabric,
        sizes: selectedSizes,
        // Save as 'name|hex' to persist custom colors' visual identity
        colors: selectedColors.map(name => {
          const hex = PRESET_COLORS.find(c => c.name === name)?.hex || '#000000';
          return `${name}|${hex}`;
        }),
        stock_matrix: stockMatrix,
        discounted_price: discountedPrice,
        discount_pct: discountPct,
        mrp: mrp,
        care_instructions: form.care_instructions,
        country_of_origin: form.country_of_origin,
        hsn_code: form.hsn_code,
        tags: form.tags.split(',').map(tag => tag.trim()).filter(tag => tag !== ''),
      };

      if (id) {
        const { error: detailsError } = await supabase.from('clothes_details').update(detailsPayload).eq('product_id', id);
        if (detailsError) throw detailsError;
      } else {
        const { error: detailsError } = await supabase.from('clothes_details').insert(detailsPayload);
        if (detailsError) throw detailsError;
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

  const handleDelete = () => {
    Alert.alert('Delete Product', 'Are you sure you want to permanently delete this product?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            setLoading(true);
            const { error } = await supabase.from('products').delete().eq('id', id);
            if (error) throw error;
            router.back();
          } catch (e: any) {
            Alert.alert('Error', e.message);
            setLoading(false);
          }
        }
      },
    ]);
  };

  const updateForm = (key: keyof typeof form, value: string) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>{id ? 'Edit Clothes' : 'Add Clothes'}</Text>
        </View>
        <View style={styles.headerBtn} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>

          {/* Multiple Images */}
          <Text style={styles.sectionTitle}>Product Images (Max 5)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesScroll}>
            {images.map((img, index) => (
              <View key={img.uri || index} style={styles.imageWrapper}>
                <Image source={{ uri: img.uri }} style={styles.imageThumbnail} />
                <TouchableOpacity style={styles.removeImageBtn} onPress={() => removeImage(index)}>
                  <Ionicons name="close-circle" size={24} color="#EF4444" />
                </TouchableOpacity>
              </View>
            ))}
            {images.length < 5 && (
              <TouchableOpacity style={styles.addImageBtn} onPress={handleImagePick}>
                <Feather name="plus" size={32} color="#9CA3AF" />
                <Text style={styles.addImageText}>Add</Text>
              </TouchableOpacity>
            )}
          </ScrollView>

          {/* Basic Info */}
          <Text style={styles.sectionTitle}>Basic Information</Text>
          <View style={styles.card}>
            <Text style={styles.label}>Product Name *</Text>
            <TextInput style={styles.input} placeholder="e.g. Slim Fit Denim Shirt" value={form.name} onChangeText={(t) => updateForm('name', t)} />

            <View style={styles.row}>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Brand</Text>
                <TextInput style={styles.input} placeholder="e.g. Levi's" value={form.brand} onChangeText={(t) => updateForm('brand', t)} />
              </View>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Fabric</Text>
                <TextInput style={styles.input} placeholder="e.g. Cotton" value={form.fabric} onChangeText={(t) => updateForm('fabric', t)} />
              </View>
            </View>

            <View style={styles.row}>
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
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Country of Origin</Text>
                <TextInput style={styles.input} placeholder="e.g. India" value={form.country_of_origin} onChangeText={(t) => updateForm('country_of_origin', t)} />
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
                <Text style={styles.label}>Gender</Text>
                <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowGenderDropdown(!showGenderDropdown)}>
                  <Text style={styles.dropdownText}>{form.gender}</Text>
                  <Feather name={showGenderDropdown ? "chevron-up" : "chevron-down"} size={20} color="#6B7280" />
                </TouchableOpacity>
              </View>
            </View>

            {showCategoryDropdown && (
              <View style={styles.dropdownMenu}>
                {CATEGORIES.map(cat => (
                  <TouchableOpacity key={cat} style={styles.dropdownItem} onPress={() => { updateForm('category', cat); setShowCategoryDropdown(false); }}>
                    <Text style={styles.dropdownItemText}>{cat}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {showGenderDropdown && (
              <View style={styles.dropdownMenu}>
                {GENDERS.map(g => (
                  <TouchableOpacity key={g} style={styles.dropdownItem} onPress={() => { updateForm('gender', g); setShowGenderDropdown(false); }}>
                    <Text style={styles.dropdownItemText}>{g}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          {/* Sizes & Colors */}
          <Text style={styles.sectionTitle}>Available Sizes & Colors</Text>
          <View style={styles.card}>
            <Text style={styles.label}>Select Sizes</Text>
            <View style={styles.chipsRow}>
              {SIZES.map(size => (
                <TouchableOpacity
                  key={size}
                  style={[styles.chip, selectedSizes.includes(size) && styles.chipActive]}
                  onPress={() => toggleSize(size)}
                >
                  <Text style={[styles.chipText, selectedSizes.includes(size) && styles.chipTextActive]}>{size}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.label, { marginTop: 16 }]}>Select Colors</Text>
            <View style={styles.chipsRow}>
              {PRESET_COLORS.map(color => (
                <TouchableOpacity
                  key={color.name}
                  style={[
                    styles.colorChip,
                    selectedColors.includes(color.name) && styles.colorChipActive
                  ]}
                  onPress={() => toggleColor(color.name)}
                >
                  <View style={[styles.colorCircle, { backgroundColor: color.hex }]} />
                  <Text style={[styles.colorChipText, selectedColors.includes(color.name) && styles.colorChipTextActive]}>
                    {color.name}
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[styles.colorChip, { borderStyle: 'dashed', backgroundColor: '#FFF' }]}
                onPress={() => setShowColorPicker(!showColorPicker)}
              >
                <Feather name="plus" size={14} color="#0EA5E9" style={{ marginRight: 4 }} />
                <Text style={[styles.colorChipText, { color: '#0EA5E9' }]}>Add Extra</Text>
              </TouchableOpacity>
            </View>

            {showColorPicker && (
              <View style={styles.customColorBox}>
                <Text style={styles.miniLabel}>Select from Smart Palette</Text>
                {Object.entries(SMART_PALETTE).map(([category, hexes]) => (
                  <View key={category} style={{ marginBottom: 12 }}>
                    <Text style={{ fontSize: 10, color: '#64748B', marginBottom: 4 }}>{category}</Text>
                    <View style={styles.chipsRow}>
                      {hexes.map(hex => (
                        <TouchableOpacity
                          key={hex}
                          style={[styles.paletteCircle, { backgroundColor: hex }, customColorHex === hex && styles.paletteCircleActive]}
                          onPress={() => setCustomColorHex(hex)}
                        />
                      ))}
                    </View>
                  </View>
                ))}

                <View style={styles.row}>
                  <View style={{ flex: 2 }}>
                    <Text style={styles.miniLabel}>Color Name</Text>
                    <TextInput
                      style={styles.miniInput}
                      placeholder="e.g. Maroon"
                      value={customColorName}
                      onChangeText={setCustomColorName}
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.miniLabel}>Hex Code</Text>
                    <TextInput
                      style={styles.miniInput}
                      placeholder="#000000"
                      value={customColorHex}
                      onChangeText={setCustomColorHex}
                    />
                  </View>
                  <TouchableOpacity style={styles.addMiniBtn} onPress={addCustomColor}>
                    <Feather name="check" size={20} color="#FFF" />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* Stock Matrix */}
          {selectedSizes.length > 0 && selectedColors.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Stock Inventory Matrix</Text>
              <View style={styles.card}>
                <ScrollView horizontal showsHorizontalScrollIndicator={true} persistentScrollbar={true}>
                  <View style={styles.matrixContainer}>
                    {/* Header Row */}
                    <View style={styles.matrixRow}>
                      <View style={styles.matrixSideHeader}>
                        <Text style={styles.matrixHeaderLabel}>S \ C</Text>
                      </View>
                      {selectedColors.map(colorName => {
                        const colorHex = PRESET_COLORS.find(c => c.name === colorName)?.hex || '#CCCCCC';
                        return (
                          <View key={colorName} style={styles.matrixHeaderCell}>
                            <View style={[styles.colorIndicator, { backgroundColor: colorHex }]} />
                            <Text style={styles.matrixHeaderLabel} numberOfLines={1}>{colorName}</Text>
                          </View>
                        );
                      })}
                    </View>

                    {/* Matrix Rows per Size */}
                    {selectedSizes.map(size => (
                      <View key={size} style={styles.matrixRow}>
                        <View style={styles.matrixSideHeader}>
                          <Text style={styles.matrixSideLabel}>{size}</Text>
                        </View>
                        {selectedColors.map(colorName => (
                          <View key={`${size}-${colorName}`} style={styles.matrixCell}>
                            <TextInput
                              style={styles.matrixInput}
                              keyboardType="numeric"
                              placeholder="0"
                              value={stockMatrix[size]?.[colorName] || ''}
                              onChangeText={(v) => updateStock(size, colorName, v)}
                            />
                          </View>
                        ))}
                      </View>
                    ))}
                  </View>
                </ScrollView>
                <View style={styles.totalStockBox}>
                  <Text style={styles.totalStockLabel}>Total Stock: <Text style={styles.totalStockValue}>{totalStock}</Text></Text>
                </View>
              </View>
            </>
          )}

          {/* Pricing & Other */}
          <Text style={styles.sectionTitle}>Pricing & Additional Info</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Price (₹) *</Text>
                <TextInput style={styles.input} keyboardType="numeric" placeholder="0.00" value={form.price} onChangeText={(t) => updateForm('price', t)} />
              </View>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Discounted Price (₹)</Text>
                <TextInput style={styles.input} keyboardType="numeric" placeholder="0.00" value={form.discounted_price} onChangeText={(t) => updateForm('discounted_price', t)} />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>HSN Code</Text>
                <TextInput style={styles.input} placeholder="e.g. 6109" value={form.hsn_code} onChangeText={(t) => updateForm('hsn_code', t)} />
              </View>
              <View style={styles.halfWidth}>
                <Text style={styles.label}>Country of Origin</Text>
                <TextInput style={styles.input} placeholder="e.g. India" value={form.country_of_origin} onChangeText={(t) => updateForm('country_of_origin', t)} />
              </View>
            </View>

            <Text style={styles.label}>Tags (comma separated)</Text>
            <View style={[styles.chipsRow, { marginBottom: 12 }]}>
              {SUGGESTED_TAGS.map(tag => (
                <TouchableOpacity key={tag} style={styles.tagSuggestion} onPress={() => addTag(tag)}>
                  <Text style={styles.tagSuggestionText}>+ {tag}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} placeholder="e.g. casual, summer, stylish" value={form.tags} onChangeText={(t) => updateForm('tags', t)} />

            <Text style={styles.label}>Care Instructions</Text>
            <TextInput style={[styles.input, styles.textArea]} placeholder="e.g. Machine wash cold, tumble dry low" multiline numberOfLines={3} value={form.care_instructions} onChangeText={(t) => updateForm('care_instructions', t)} />
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      <View style={styles.footer}>
        {id && (
          <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
            <Feather name="trash-2" size={20} color="#FFF" />
          </TouchableOpacity>
        )}
        <TouchableOpacity style={[styles.saveBtn, id ? { flex: 1, marginLeft: 12 } : { width: '100%' }]} onPress={handleSave} disabled={loading}>
          {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveBtnText}>Save Product</Text>}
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
  headerBtn: { width: 32, alignItems: 'center' },
  titleContainer: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  scrollContent: { padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1F2937', marginTop: 24, marginBottom: 12, marginLeft: 4 },
  imagesScroll: { flexDirection: 'row', marginBottom: 8 },
  imageWrapper: { width: 100, height: 100, marginRight: 12, borderRadius: 12, overflow: 'hidden', position: 'relative' },
  imageThumbnail: { width: '100%', height: '100%' },
  removeImageBtn: { position: 'absolute', top: 4, right: 4 },
  addImageBtn: {
    width: 100,
    height: 100,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#D1D5DB',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  addImageText: { fontSize: 12, color: '#9CA3AF', fontWeight: '600', marginTop: 4 },
  card: { backgroundColor: '#FFF', borderRadius: 16, padding: 16, marginBottom: 16, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4 },
  label: { fontSize: 14, fontWeight: '600', color: '#4B5563', marginBottom: 8 },
  input: { backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, padding: 12, fontSize: 15, color: '#111827', marginBottom: 16 },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: 12 },
  halfWidth: { flex: 1 },
  dropdownTrigger: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, padding: 12, marginBottom: 16 },
  dropdownText: { fontSize: 15, color: '#111827' },
  dropdownMenu: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, marginTop: -12, marginBottom: 16, overflow: 'hidden', elevation: 3 },
  dropdownItem: { padding: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  dropdownItemText: { fontSize: 15, color: '#1F2937' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: '#E5E7EB' },
  chipActive: { backgroundColor: '#0EA5E9', borderColor: '#0284C7' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
  chipTextActive: { color: '#FFF' },
  colorChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: '#E5E7EB' },
  colorChipActive: { backgroundColor: '#E0F2FE', borderColor: '#0EA5E9' },
  colorCircle: { width: 14, height: 14, borderRadius: 7, marginRight: 6, borderWidth: 1, borderColor: '#00000020' },
  colorChipText: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
  colorChipTextActive: { color: '#0369A1' },
  matrixContainer: { paddingBottom: 10 },
  matrixRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  matrixHeaderCell: { width: 85, alignItems: 'center', justifyContent: 'center' },
  colorIndicator: { width: 18, height: 18, borderRadius: 9, marginBottom: 4, borderWidth: 1, borderColor: '#E5E7EB' },
  matrixHeaderLabel: { fontSize: 11, fontWeight: '700', color: '#6B7280', textAlign: 'center' },
  matrixSideHeader: { width: 50, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderRightColor: '#F3F4F6', marginRight: 4 },
  matrixSideLabel: { fontSize: 14, fontWeight: '800', color: '#1F2937' },
  matrixCell: { width: 85, paddingHorizontal: 6, alignItems: 'center' },
  matrixInput: { backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, padding: 8, fontSize: 14, width: '100%', textAlign: 'center', color: '#111827', fontWeight: '600' },
  totalStockBox: { marginTop: 8, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#F3F4F6', alignItems: 'flex-end' },
  totalStockLabel: { fontSize: 14, color: '#6B7280', fontWeight: '500' },
  totalStockValue: { fontSize: 18, fontWeight: '800', color: '#111827' },
  footer: { flexDirection: 'row', padding: 16, backgroundColor: '#FFF', borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  saveBtn: { backgroundColor: '#0EA5E9', height: 50, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  deleteBtn: { backgroundColor: '#EF4444', width: 50, height: 50, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  customColorBox: { marginTop: 12, padding: 12, backgroundColor: '#F0F9FF', borderRadius: 12, borderWidth: 1, borderColor: '#BAE6FD' },
  miniLabel: { fontSize: 11, fontWeight: '700', color: '#0369A1', marginBottom: 4 },
  miniInput: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#BAE6FD', borderRadius: 8, padding: 8, fontSize: 13, color: '#111827' },
  addMiniBtn: { backgroundColor: '#0EA5E9', width: 40, height: 40, borderRadius: 8, justifyContent: 'center', alignItems: 'center', alignSelf: 'flex-end', marginLeft: 8 },
  tagSuggestion: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: '#E5E7EB' },
  tagSuggestionText: { fontSize: 11, fontWeight: '600', color: '#6B7280' },
  paletteCircle: { width: 24, height: 24, borderRadius: 12, marginRight: 8, borderWidth: 1, borderColor: '#E5E7EB' },
  paletteCircleActive: { borderWidth: 2, borderColor: '#0EA5E9', transform: [{ scale: 1.1 }] },
  scannerOverlay: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  scannerHeader: { position: 'absolute', top: 60, width: '100%', alignItems: 'center' },
  scannerTitle: { color: '#FFF', fontSize: 20, fontWeight: 'bold' },
  scannerFocus: { width: 250, height: 250, borderWidth: 0, justifyContent: 'center', alignItems: 'center' },
  scannerFocusBorder: { width: '100%', height: '100%', borderWidth: 2, borderColor: '#0EA5E9', borderRadius: 20 },
  closeScanner: { position: 'absolute', bottom: 60, alignItems: 'center' },
  closeScannerText: { color: '#FFF', marginTop: 8, fontSize: 16, fontWeight: '600' }
});
