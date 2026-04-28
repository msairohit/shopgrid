import { CameraView, useCameraPermissions } from 'expo-camera';
import { Feather, Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useRef, useState, useEffect } from 'react';
import {
  ActivityIndicator, Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Image,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, FadeInRight, FadeOut, Layout } from 'react-native-reanimated';

const { width } = Dimensions.get('window');

type Product = {
  id: string;
  name: string;
  price: number;
  stock: number;
  images: string[];
  discount_pct: number;
};

type BillItem = {
  product: Product;
  qty: number;
  discount_pct: number;
};

export default function BillingPOS() {
  const router = useRouter();
  const { tenant, user } = useAuthStore();

  const receiptRef = useRef<ViewShot>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const [billItems, setBillItems] = useState<BillItem[]>([]);
  const [globalDiscount, setGlobalDiscount] = useState('0');
  const [promoCode, setPromoCode] = useState('');
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoChecking, setPromoChecking] = useState(false);

  const [confirmingSale, setConfirmingSale] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<any>(null);

  const [permission, requestPermission] = useCameraPermissions();
  const [showScanner, setShowScanner] = useState(false);
  const [scanning, setScanning] = useState(false);

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced product search
  const handleSearch = (text: string) => {
    setSearchQuery(text);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (!text.trim()) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }
    searchTimeout.current = setTimeout(() => searchProducts(text), 300);
  };

  const searchProducts = async (q: string) => {
    setSearching(true);
    try {
      const tenantId = String(tenant.id);
      const { data, error } = await supabase
        .from('products')
        .select(`
          id, name, price, stock, images, template_type,
          medicine_details(mrp, discount_pct),
          clothes_details(mrp, discount_pct),
          supermarket_details(mrp, discount_pct)
        `)
        .eq('tenant_id', tenantId)
        .eq('is_active', true)
        .ilike('name', `%${q}%`)
        .limit(8);
      if (error) throw error;

      // Flatten the discount_pct and mrp from relations
      const products = (data || []).map(p => {
        let discount = 0;
        let mrp = p.price; // Fallback to selling price
        
        const rawDetails = p.medicine_details || p.clothes_details || p.supermarket_details;
        const details = Array.isArray(rawDetails) ? rawDetails[0] : rawDetails;
        
        if (details) {
          discount = (details as any).discount_pct || 0;
          mrp = (details as any).mrp || p.price;
        }
        
        return {
          ...p,
          price: mrp, // Use MRP as base price in POS to allow proper discount calculation
          discount_pct: discount
        } as Product;
      });

      setSearchResults(products);
      setShowDropdown(true);
    } catch (e) {
      console.error(e);
    } finally {
      setSearching(false);
    }
  };

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    if (scanning) return;
    setScanning(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowScanner(false);
    
    try {
      setSearching(true);
      const tenantId = String(tenant.id);
      
      // 1. Search by barcode in products table (unified across all templates)
      const { data: productData } = await supabase
        .from('products')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('barcode', data)
        .maybeSingle();

      let targetProductId = productData?.id;

      // 2. If not found by barcode, try searching by name or internal SKU if applicable
      if (!targetProductId) {
        const { data: fallbackProducts } = await supabase
          .from('products')
          .select('id')
          .eq('tenant_id', tenantId)
          .ilike('name', `%${data}%`)
          .limit(1);
        targetProductId = fallbackProducts?.[0]?.id;
      }

      if (targetProductId) {
        // Fetch full product details
        const { data: product } = await supabase
          .from('products')
          .select(`
            id, name, price, stock, images, template_type,
            medicine_details(mrp, discount_pct),
            clothes_details(mrp, discount_pct),
            supermarket_details(mrp, discount_pct)
          `)
          .eq('id', targetProductId)
          .single();

        if (product) {
          const p = product as any;
          let discount = 0;
          let mrp = p.price;

          const rawDetails = p.medicine_details || p.clothes_details || p.supermarket_details;
          const details = Array.isArray(rawDetails) ? rawDetails[0] : rawDetails;
          
          if (details) {
            discount = details.discount_pct || 0;
            mrp = details.mrp || p.price;
          }

          addToBill({
            ...p,
            price: mrp,
            discount_pct: discount
          } as Product);
        }
      } else {
        Alert.alert('Not Found', `Product with code "${data}" not found in your inventory.`);
      }
    } catch (e) {
      console.error('Barcode lookup error:', e);
    } finally {
      setSearching(false);
      setScanning(false);
    }
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const { granted } = await requestPermission();
      if (!granted) {
        Alert.alert('Permission Denied', 'Camera permission is required to scan barcodes.');
        return;
      }
    }
    setShowScanner(true);
  };

  const addToBill = (product: Product) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSearchQuery('');
    setShowDropdown(false);
    setSearchResults([]);

    setBillItems(prev => {
      const existing = prev.find(i => i.product.id === product.id);
      if (existing) {
        if (existing.qty >= product.stock) {
          Alert.alert('Stock limit', `Only ${product.stock} units available.`);
          return prev;
        }
        return prev.map(i =>
          i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      if (product.stock === 0) {
        Alert.alert('Out of stock', `${product.name} is out of stock.`);
        return prev;
      }
      return [...prev, { product, qty: 1, discount_pct: product.discount_pct || 0 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBillItems(prev =>
      prev
        .map(i => {
          if (i.product.id !== productId) return i;
          const newQty = i.qty + delta;
          if (newQty > i.product.stock) {
            Alert.alert('Stock limit', `Only ${i.product.stock} units available.`);
            return i;
          }
          return { ...i, qty: newQty };
        })
        .filter(i => i.qty > 0)
    );
  };

  const setItemDiscount = (productId: string, val: string) => {
    const pct = Math.min(100, Math.max(0, parseFloat(val) || 0));
    setBillItems(prev =>
      prev.map(i => i.product.id === productId ? { ...i, discount_pct: pct } : i)
    );
  };

  const removeItem = (productId: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setBillItems(prev => prev.filter(i => i.product.id !== productId));
  };

  const validatePromo = async () => {
    if (!promoCode.trim()) return;
    setPromoChecking(true);
    try {
      const tenantId = String(tenant.id);
      const { data, error } = await supabase
        .from('promo_codes')
        .select('*')
        .eq('code', promoCode.trim().toUpperCase())
        .eq('tenant_id', tenantId)
        .eq('is_active', true)
        .single();

      if (error || !data) {
        Alert.alert('Invalid Code', 'This promo code is not valid or has expired.');
        setPromoDiscount(0);
        return;
      }
      setPromoDiscount(data.discount_pct || 0);
      Alert.alert('Promo Applied!', `${data.discount_pct}% discount applied.`);
    } catch {
      setPromoDiscount(0);
      Alert.alert('Invalid Code', 'Could not validate promo code.');
    } finally {
      setPromoChecking(false);
    }
  };

  // Calculations
  const subtotal = billItems.reduce((sum, i) => {
    const itemTotal = i.product.price * i.qty;
    const afterItemDiscount = itemTotal * (1 - i.discount_pct / 100);
    return sum + afterItemDiscount;
  }, 0);

  const globalDiscountAmount = subtotal * (parseFloat(globalDiscount) || 0) / 100;
  const promoDiscountAmount = (subtotal - globalDiscountAmount) * promoDiscount / 100;
  const total = subtotal - globalDiscountAmount - promoDiscountAmount;

  const itemsGrossTotal = billItems.reduce((sum, i) => sum + (i.product.price * i.qty), 0);
  const totalDiscountAmount = itemsGrossTotal - total;

  const handleConfirmSale = async () => {
    if (billItems.length === 0) {
      Alert.alert('Empty Bill', 'Please add at least one product.');
      return;
    }
    setConfirmingSale(true);
    try {
      if (!tenant?.id || !user?.id) {
        Alert.alert('Error', 'Tenant or user information is missing.');
        setConfirmingSale(false);
        return;
      }

      const { data: order, error: orderError } = await supabase
        .from('orders')
        .insert({
          tenant_id: String(tenant.id),
          customer_id: String(user.id),
          status: 'completed',
          subtotal: parseFloat(subtotal.toFixed(2)),
          discount_amount: parseFloat((globalDiscountAmount + promoDiscountAmount).toFixed(2)),
          discount_pct: parseFloat(globalDiscount) || 0,
          total: parseFloat(total.toFixed(2)),
          order_type: 'pos'
        })
        .select('id, created_at')
        .single();

      if (orderError) throw orderError;

      const orderItemsPayload = billItems.map(i => ({
        order_id: order.id,
        product_id: i.product.id,
        quantity: i.qty,
        original_price: i.product.price,
        discount_pct: i.discount_pct,
        price_at_purchase: parseFloat((i.product.price * (1 - i.discount_pct / 100)).toFixed(2)),
        status: 'Delivered'
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItemsPayload);

      if (itemsError) throw itemsError;

      // Update stocks
      for (const item of billItems) {
        const { error: rpcError } = await supabase.rpc('decrement_stock', {
          p_product_id: item.product.id,
          p_qty: item.qty,
        });

        if (rpcError) {
          console.warn('RPC decrement_stock failed, using fallback:', rpcError);
          await supabase
            .from('products')
            .update({ stock: Math.max(0, item.product.stock - item.qty) })
            .eq('id', item.product.id);
        }
      }

      setCompletedOrder({
        ...order,
        items: billItems.map(i => ({
          name: i.product.name,
          qty: i.qty,
          unit_price: i.product.price,
          discount_pct: i.discount_pct,
          line_total: i.product.price * i.qty * (1 - i.discount_pct / 100),
        })),
        total,
        subtotal,
        globalDiscountAmount,
        globalDiscountPct: parseFloat(globalDiscount) || 0,
        promoDiscountAmount,
        totalDiscountAmount,
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowReceipt(true);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to process sale.');
    } finally {
      setConfirmingSale(false);
    }
  };

  const handleShareReceipt = async () => {
    try {
      if (!receiptRef.current) return;
      const uri = await (receiptRef.current as any).capture();
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share Bill Receipt' });
    } catch (e: any) {
      Alert.alert('Error', 'Could not share receipt: ' + e.message);
    }
  };

  const startNewBill = () => {
    setBillItems([]);
    setGlobalDiscount('0');
    setPromoCode('');
    setPromoDiscount(0);
    setCompletedOrder(null);
    setShowReceipt(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <LinearGradient colors={['#ffffff', '#f8fafc']} style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>POS Billing</Text>
          <View style={styles.badgeContainer}>
            <View style={styles.activeDot} />
            <Text style={styles.headerSub}>{billItems.length} Items Selected</Text>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.headerAction, billItems.length === 0 && { opacity: 0.3 }]}
          onPress={() => {
            if (billItems.length > 0) {
              Alert.alert('Clear Bill', 'Remove all items?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: startNewBill },
              ]);
            }
          }}
          disabled={billItems.length === 0}
        >
          <Feather name="trash-2" size={20} color="#ef4444" />
        </TouchableOpacity>
      </LinearGradient>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.searchContainer}>
          <View style={styles.searchBarWrapper}>
            <View style={styles.searchBar}>
              <Feather name="search" size={20} color="#94a3b8" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search products..."
                value={searchQuery}
                onChangeText={handleSearch}
                autoCorrect={false}
              />
              {searching && <ActivityIndicator size="small" color="#3b82f6" />}
              {searchQuery.length > 0 && !searching && (
                <TouchableOpacity onPress={() => { setSearchQuery(''); setShowDropdown(false); }}>
                  <Ionicons name="close-circle" size={20} color="#94a3b8" />
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity style={styles.scanBtn} onPress={openScanner}>
              <MaterialIcons name="qr-code-scanner" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {showDropdown && (
            <Animated.View entering={FadeIn.duration(200)} style={styles.dropdown}>
              {searchResults.length > 0 ? (
                <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
                  {searchResults.map((product) => (
                    <TouchableOpacity
                      key={product.id}
                      style={styles.dropdownItem}
                      onPress={() => addToBill(product)}
                    >
                      <Image 
                        source={{ uri: product.images?.[0] || 'https://via.placeholder.com/100' }} 
                        style={styles.dropdownImage} 
                      />
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={styles.dropdownName}>{product.name}</Text>
                        <Text style={styles.dropdownMeta}>₹{product.price} · {product.stock} in stock</Text>
                      </View>
                      <View style={styles.addIndicator}>
                        <Ionicons name="add" size={20} color="#3b82f6" />
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : !searching && (
                <View style={styles.noResult}>
                  <Text style={styles.noResultText}>No products found</Text>
                </View>
              )}
            </Animated.View>
          )}
        </View>

        <ScrollView 
          style={styles.body} 
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {billItems.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconContainer}>
                <Ionicons name="cart-outline" size={64} color="#e2e8f0" />
              </View>
              <Text style={styles.emptyStateTitle}>Ready to Bill</Text>
              <Text style={styles.emptyStateSub}>Search and add products to start a new sale transaction.</Text>
            </View>
          ) : (
            <>
              {billItems.map((item, idx) => (
                <Animated.View 
                  layout={Layout.springify()} 
                  entering={FadeInRight.delay(idx * 100)} 
                  key={item.product.id} 
                  style={styles.itemCard}
                >
                  <View style={styles.itemCardContent}>
                    <Image 
                      source={{ uri: item.product.images?.[0] || 'https://via.placeholder.com/100' }} 
                      style={styles.itemImage} 
                    />
                    <View style={styles.itemMainInfo}>
                      <View style={styles.itemHeader}>
                        <Text style={styles.itemName} numberOfLines={1}>{item.product.name}</Text>
                        <TouchableOpacity onPress={() => removeItem(item.product.id)}>
                          <Ionicons name="close" size={20} color="#94a3b8" />
                        </TouchableOpacity>
                      </View>
                      
                      <View style={styles.priceLine}>
                        <Text style={styles.itemUnitPrice}>₹{item.product.price}</Text>
                        {item.discount_pct > 0 && (
                          <View style={styles.inlineDiscountBadge}>
                            <Text style={styles.inlineDiscountText}>-{item.discount_pct}%</Text>
                          </View>
                        )}
                        <Text style={styles.itemSubTotal}>₹{(item.product.price * item.qty * (1 - item.discount_pct/100)).toFixed(2)}</Text>
                      </View>

                      <View style={styles.itemControls}>
                        <View style={styles.qtyPicker}>
                          <TouchableOpacity style={styles.qtyActBtn} onPress={() => updateQty(item.product.id, -1)}>
                            <Feather name="minus" size={16} color="#475569" />
                          </TouchableOpacity>
                          <Text style={styles.qtyQuantity}>{item.qty}</Text>
                          <TouchableOpacity style={[styles.qtyActBtn, {backgroundColor: '#3b82f6'}]} onPress={() => updateQty(item.product.id, 1)}>
                            <Feather name="plus" size={16} color="#fff" />
                          </TouchableOpacity>
                        </View>

                        <View style={styles.discPicker}>
                          <Text style={styles.discLabel}>Disc %</Text>
                          <TextInput
                            style={styles.discInput}
                            keyboardType="numeric"
                            value={item.discount_pct.toString()}
                            onChangeText={(v) => setItemDiscount(item.product.id, v)}
                            maxLength={3}
                          />
                        </View>
                      </View>
                    </View>
                  </View>
                </Animated.View>
              ))}

              <View style={styles.adjustmentSection}>
                <Text style={styles.adjTitle}>Adjustments</Text>
                <View style={styles.adjRow}>
                  <View style={styles.adjInputGroup}>
                    <Text style={styles.adjLabel}>Global Discount (%)</Text>
                    <TextInput
                      style={styles.adjInput}
                      keyboardType="numeric"
                      value={globalDiscount}
                      onChangeText={setGlobalDiscount}
                      placeholder="0"
                    />
                  </View>
                </View>

                <View style={styles.promoGroup}>
                  <View style={styles.promoInputWrapper}>
                    <Feather name="tag" size={16} color="#94a3b8" style={{marginLeft: 12}} />
                    <TextInput
                      style={styles.promoInput}
                      placeholder="ENTER PROMO CODE"
                      value={promoCode}
                      onChangeText={(v) => { setPromoCode(v); setPromoDiscount(0); }}
                      autoCapitalize="characters"
                    />
                  </View>
                  <TouchableOpacity 
                    style={[styles.promoBtn, promoChecking && { opacity: 0.6 }]} 
                    onPress={validatePromo}
                    disabled={promoChecking}
                  >
                    {promoChecking ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.promoBtnText}>Apply</Text>}
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.billSummary}>
                <Text style={styles.summaryTitle}>Order Summary</Text>
                <View style={styles.summaryLine}>
                  <Text style={styles.summaryLabel}>Gross Subtotal</Text>
                  <Text style={styles.summaryValue}>₹{itemsGrossTotal.toFixed(2)}</Text>
                </View>
                <View style={styles.summaryLine}>
                   <Text style={styles.summaryLabel}>Total Savings</Text>
                   <Text style={[styles.summaryValue, { color: '#22c55e' }]}>-₹{totalDiscountAmount.toFixed(2)}</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryLine}>
                   <Text style={styles.grandTotalLabel}>Grand Total</Text>
                   <Text style={styles.grandTotalValue}>₹{total.toFixed(2)}</Text>
                </View>
              </View>
            </>
          )}
          <View style={{ height: 120 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      {billItems.length > 0 && (
        <View style={styles.stickyFooter}>
          <LinearGradient colors={['#3b82f6', '#2563eb']} style={styles.confirmGradient}>
            <TouchableOpacity 
              style={styles.confirmBtn} 
              onPress={handleConfirmSale}
              disabled={confirmingSale}
            >
              {confirmingSale ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <View style={styles.confirmContent}>
                  <View>
                    <Text style={styles.confirmTotal}>₹{total.toFixed(2)}</Text>
                    <Text style={styles.confirmLabel}>Collect Payment</Text>
                  </View>
                  <View style={styles.confirmAction}>
                    <Text style={styles.confirmBtnText}>Complete Sale</Text>
                    <Ionicons name="arrow-forward" size={20} color="#fff" />
                  </View>
                </View>
              )}
            </TouchableOpacity>
          </LinearGradient>
        </View>
      )}

      {/* Improved Receipt Modal */}
      <Modal visible={showReceipt} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <Animated.View entering={FadeIn.duration(300)} style={styles.receiptModal}>
            <View style={styles.receiptSuccessHeader}>
               <View style={styles.successIconCircle}>
                 <Ionicons name="checkmark" size={40} color="#fff" />
               </View>
               <Text style={styles.successTitle}>Transaction Complete!</Text>
               <Text style={styles.successOrdersId}>Receipt #{completedOrder?.id?.slice(0, 8).toUpperCase()}</Text>
            </View>

            <ScrollView style={styles.receiptContentScroll} showsVerticalScrollIndicator={false}>
               <ViewShot ref={receiptRef} options={{ format: 'png', quality: 1.0 }} style={styles.receiptCaptureArea}>
                  <View style={styles.receiptVirtualPaper}>
                    <Text style={styles.receiptStoreName}>{tenant?.name || 'ShopGrid Store'}</Text>
                    <Text style={styles.receiptDate}>
                      {completedOrder?.created_at ? new Date(completedOrder.created_at).toLocaleString() : ''}
                    </Text>
                    
                    <View style={styles.receiptDashedLine} />
                    
                    {completedOrder?.items?.map((item: any, i: number) => (
                      <View key={i} style={styles.receiptItemRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.receiptItemName}>{item.name}</Text>
                          <Text style={styles.receiptItemMeta}>{item.qty} x ₹{item.unit_price}</Text>
                        </View>
                        <Text style={styles.receiptItemTotal}>₹{item.line_total.toFixed(2)}</Text>
                      </View>
                    ))}

                    <View style={styles.receiptDashedLine} />

                    <View style={styles.receiptSummaryLine}>
                      <Text style={styles.receiptSummaryLabel}>Subtotal</Text>
                      <Text style={styles.receiptSummaryValue}>₹{completedOrder?.subtotal?.toFixed(2)}</Text>
                    </View>
                    {completedOrder?.totalDiscountAmount > 0 && (
                      <View style={styles.receiptSummaryLine}>
                        <Text style={styles.receiptSummaryLabel}>Total Discount</Text>
                        <Text style={[styles.receiptSummaryValue, { color: '#ef4444' }]}>-₹{completedOrder?.totalDiscountAmount.toFixed(2)}</Text>
                      </View>
                    )}
                    <View style={styles.receiptGrandLine}>
                      <Text style={styles.receiptGrandLabel}>GRAND TOTAL</Text>
                      <Text style={styles.receiptGrandValue}>₹{completedOrder?.total?.toFixed(2)}</Text>
                    </View>

                    <Text style={styles.receiptThanks}>Thank you for your business!</Text>
                  </View>
               </ViewShot>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.modalSecondaryBtn} onPress={handleShareReceipt}>
                <Ionicons name="share-outline" size={20} color="#3b82f6" />
                <Text style={styles.modalSecondaryBtnText}>Share</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalPrimaryBtn} onPress={startNewBill}>
                <Text style={styles.modalPrimaryBtnText}>New Bill</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* Barcode Scanner Modal */}
      <Modal visible={showScanner} animationType="slide" transparent>
        <View style={styles.scannerWrapper}>
          <CameraView
            style={StyleSheet.absoluteFill}
            onBarcodeScanned={handleBarcodeScanned}
            barcodeScannerSettings={{
              barcodeTypes: ["qr", "ean13", "ean8", "code128", "upc_a", "upc_e"],
            }}
          />
          <SafeAreaView style={styles.scannerOverlay}>
            <View style={styles.scannerHeader}>
              <Text style={styles.scannerTitle}>Scan Product Barcode</Text>
              <TouchableOpacity style={styles.closeScanner} onPress={() => setShowScanner(false)}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={styles.scannerFrame}>
              <View style={styles.scannerCornerTL} />
              <View style={styles.scannerCornerTR} />
              <View style={styles.scannerCornerBL} />
              <View style={styles.scannerCornerBR} />
            </View>
            <Text style={styles.scannerHint}>Align barcode within the frame</Text>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fcfcfd' },
  header: {
    height: 70, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#f1f5f9'
  },
  headerTitleContainer: { alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '900', color: '#0f172a' },
  badgeContainer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  activeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22c55e' },
  headerSub: { fontSize: 11, color: '#64748b', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  backBtn: { padding: 8, borderRadius: 12, backgroundColor: '#f1f5f9' },
  headerAction: { padding: 8, borderRadius: 12, backgroundColor: '#fef2f2' },
  
  searchContainer: { padding: 16, zIndex: 100 },
  searchBarWrapper: { flexDirection: 'row', gap: 10 },
  searchBar: {
    flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    paddingHorizontal: 16, borderRadius: 16, height: 52,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, elevation: 2,
    borderWidth: 1, borderColor: '#f1f5f9'
  },
  searchInput: { flex: 1, marginLeft: 12, fontSize: 16, fontWeight: '600', color: '#1e293b' },
  scanBtn: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' },
  
  dropdown: {
    position: 'absolute', top: 76, left: 16, right: 16, backgroundColor: '#fff',
    borderRadius: 20, padding: 8, shadowColor: '#000', shadowOpacity: 0.1,
    shadowRadius: 20, elevation: 5, borderWidth: 1, borderColor: '#f1f5f9'
  },
  dropdownItem: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12 },
  dropdownImage: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#f8fafc' },
  dropdownName: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  dropdownMeta: { fontSize: 12, color: '#64748b', marginTop: 2, fontWeight: '600' },
  addIndicator: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#eff6ff', justifyContent: 'center', alignItems: 'center' },
  noResult: { padding: 20, alignItems: 'center' },
  noResultText: { color: '#94a3b8', fontWeight: '600' },
  
  body: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 40 },
  
  emptyState: { alignItems: 'center', justifyContent: 'center', marginTop: 80 },
  emptyIconContainer: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#f8fafc', justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  emptyStateTitle: { fontSize: 22, fontWeight: '900', color: '#1e293b', marginBottom: 8 },
  emptyStateSub: { fontSize: 14, color: '#94a3b8', textAlign: 'center', paddingHorizontal: 40, lineHeight: 20, fontWeight: '500' },
  
  itemCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 10, elevation: 1,
    borderWidth: 1, borderColor: '#f1f5f9'
  },
  itemCardContent: { flexDirection: 'row', gap: 16 },
  itemImage: { width: 80, height: 80, borderRadius: 16, backgroundColor: '#f8fafc' },
  itemMainInfo: { flex: 1 },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemName: { fontSize: 16, fontWeight: '800', color: '#0f172a', flex: 1 },
  priceLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginVertical: 8 },
  itemUnitPrice: { fontSize: 14, color: '#64748b', fontWeight: '600' },
  itemSubTotal: { fontSize: 18, fontWeight: '900', color: '#3b82f6', marginLeft: 'auto' },
  inlineDiscountBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: '#fef2f2', borderWidth: 0.5, borderColor: '#fee2e2' },
  inlineDiscountText: { fontSize: 11, fontWeight: '800', color: '#ef4444' },
  
  itemControls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  qtyPicker: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#f8fafc', padding: 4, borderRadius: 14 },
  qtyActBtn: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center' },
  qtyQuantity: { fontSize: 16, fontWeight: '800', color: '#1e293b', minWidth: 20, textAlign: 'center' },
  discPicker: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  discLabel: { fontSize: 11, color: '#64748b', fontWeight: '700' },
  discInput: { width: 50, height: 32, backgroundColor: '#fff', borderRadius: 10, textAlign: 'center', fontSize: 13, fontWeight: '800', color: '#0f172a', borderWidth: 1, borderColor: '#e2e8f0', padding: 0 },

  adjustmentSection: { marginVertical: 24, padding: 20, backgroundColor: '#f8fafc', borderRadius: 24 },
  adjTitle: { fontSize: 14, fontWeight: '900', color: '#475569', textTransform: 'uppercase', marginBottom: 16, letterSpacing: 1 },
  adjRow: { marginBottom: 20 },
  adjInputGroup: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  adjLabel: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  adjInput: { width: 60, height: 40, backgroundColor: '#fff', borderRadius: 12, textAlign: 'center', fontSize: 16, fontWeight: '800', color: '#0284c7', borderWidth: 1, borderColor: '#e2e8f0' },
  
  promoGroup: { flexDirection: 'row', gap: 10 },
  promoInputWrapper: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e2e8f0' },
  promoInput: { flex: 1, height: 48, paddingHorizontal: 12, fontSize: 13, fontWeight: '800', color: '#0f172a' },
  promoBtn: { paddingHorizontal: 20, backgroundColor: '#0f172a', borderRadius: 14, justifyContent: 'center' },
  promoBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  
  billSummary: { padding: 4, marginBottom: 20 },
  summaryTitle: { fontSize: 16, fontWeight: '900', color: '#0f172a', marginBottom: 16 },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  summaryLabel: { fontSize: 15, color: '#64748b', fontWeight: '600' },
  summaryValue: { fontSize: 15, color: '#1e293b', fontWeight: '700' },
  summaryDivider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 12 },
  grandTotalLabel: { fontSize: 18, fontWeight: '900', color: '#0f172a' },
  grandTotalValue: { fontSize: 24, fontWeight: '900', color: '#3b82f6' },
  
  stickyFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  confirmGradient: { borderRadius: 24, overflow: 'hidden' },
  confirmBtn: { padding: 20 },
  confirmContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  confirmTotal: { fontSize: 24, fontWeight: '900', color: '#fff' },
  confirmLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.7)', textTransform: 'uppercase' },
  confirmAction: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 16 },
  confirmBtnText: { color: '#fff', fontSize: 15, fontWeight: '900' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.4)', justifyContent: 'center', padding: 20 },
  receiptModal: { backgroundColor: '#fff', borderRadius: 32, overflow: 'hidden', maxHeight: '90%' },
  receiptSuccessHeader: { alignItems: 'center', padding: 32, backgroundColor: '#10b981' },
  successIconCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  successTitle: { fontSize: 22, fontWeight: '900', color: '#fff' },
  successOrdersId: { fontSize: 14, color: 'rgba(255,255,255,0.8)', marginTop: 4, fontWeight: '600' },
  receiptContentScroll: { padding: 20 },
  receiptCaptureArea: { backgroundColor: '#fff', padding: 10 },
  receiptVirtualPaper: { padding: 10 },
  receiptStoreName: { fontSize: 20, fontWeight: '900', color: '#0f172a', textAlign: 'center' },
  receiptDate: { fontSize: 12, color: '#94a3b8', textAlign: 'center', marginTop: 4, fontWeight: '600' },
  receiptDashedLine: { height: 1, borderHeight: 1, borderColor: '#e2e8f0', borderStyle: 'dashed', borderDashArray: [5, 5], marginVertical: 20, width: '100%', borderWidth: 0.5 },
  receiptItemRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  receiptItemName: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  receiptItemMeta: { fontSize: 12, color: '#94a3b8', fontWeight: '600' },
  receiptItemTotal: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  receiptSummaryLine: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  receiptSummaryLabel: { fontSize: 14, color: '#64748b', fontWeight: '600' },
  receiptSummaryValue: { fontSize: 14, color: '#1e293b', fontWeight: '700' },
  receiptGrandLine: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  receiptGrandLabel: { fontSize: 18, fontWeight: '900', color: '#0f172a' },
  receiptGrandValue: { fontSize: 22, fontWeight: '900', color: '#3b82f6' },
  receiptThanks: { fontSize: 14, color: '#94a3b8', textAlign: 'center', marginTop: 32, fontWeight: '700', fontStyle: 'italic' },
  
  modalFooter: { flexDirection: 'row', padding: 20, gap: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  modalSecondaryBtn: { flex: 1, height: 56, borderRadius: 18, borderWidth: 2, borderColor: '#3b82f6', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  modalSecondaryBtnText: { fontSize: 16, fontWeight: '800', color: '#3b82f6' },
  modalPrimaryBtn: { flex: 1, height: 56, borderRadius: 18, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' },
  modalPrimaryBtnText: { fontSize: 16, fontWeight: '800', color: '#fff' },
  
  // Scanner Styles
  scannerWrapper: { flex: 1, backgroundColor: '#000' },
  scannerOverlay: { flex: 1, justifyContent: 'space-between', alignItems: 'center', padding: 32 },
  scannerHeader: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scannerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  closeScanner: { padding: 8, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.5)' },
  scannerFrame: { width: 250, height: 250, position: 'relative' },
  scannerCornerTL: { position: 'absolute', top: 0, left: 0, width: 40, height: 40, borderTopWidth: 4, borderLeftWidth: 4, borderColor: '#3b82f6' },
  scannerCornerTR: { position: 'absolute', top: 0, right: 0, width: 40, height: 40, borderTopWidth: 4, borderRightWidth: 4, borderColor: '#3b82f6' },
  scannerCornerBL: { position: 'absolute', bottom: 0, left: 0, width: 40, height: 40, borderBottomWidth: 4, borderLeftWidth: 4, borderColor: '#3b82f6' },
  scannerCornerBR: { position: 'absolute', bottom: 0, right: 0, width: 40, height: 40, borderBottomWidth: 4, borderRightWidth: 4, borderColor: '#3b82f6' },
  scannerHint: { color: '#fff', fontSize: 14, fontWeight: '600', backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
});
