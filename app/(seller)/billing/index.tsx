import { Feather, Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useRef, useState } from 'react';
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
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../store/authStore';

type Product = {
  id: string;
  name: string;
  price: number;
  stock: number;
  images: string[];
  discount_pct: number; // from medicine_details
};

type BillItem = {
  product: Product;
  qty: number;
  discount_pct: number; // per-item discount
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
        .select('id, name, price, stock, images')
        .eq('tenant_id', tenantId)
        .eq('is_active', true)
        .ilike('name', `%${q}%`)
        .limit(8);
      if (error) throw error;

      // Fetch discounts separately for each product to avoid RLS join issues
      const products = await Promise.all(
        (data || []).map(async (p) => {
          const { data: details } = await supabase
            .from('medicine_details')
            .select('discount_pct')
            .eq('product_id', p.id)
            .maybeSingle();
          return {
            ...p,
            discount_pct: details?.discount_pct ?? 0,
          };
        })
      );

      setSearchResults(products);
      setShowDropdown(true);
    } catch (e) {
      console.error(e);
    } finally {
      setSearching(false);
    }
  };

  const addToBill = (product: Product) => {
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
      return [...prev, { product, qty: 1, discount_pct: product.discount_pct }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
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
      // 1. Create order using proper columns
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
        })
        .select('id, created_at')
        .single();

      if (orderError) throw orderError;

      // 2. Insert order_items rows (one per product)
      const orderItemsPayload = billItems.map(i => ({
        order_id: order.id,
        product_id: i.product.id,
        quantity: i.qty,
        original_price: i.product.price,
        discount_pct: i.discount_pct,
        price_at_purchase: parseFloat(
          (i.product.price * (1 - i.discount_pct / 100)).toFixed(2)
        ),
        variant: null, // Reset variants or use for actual variations like size/color if needed
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItemsPayload);

      if (itemsError) throw itemsError;

      // 3. Deduct stock safely
      for (const item of billItems) {
        const { error: rpcError } = await supabase.rpc('decrement_stock', {
          p_product_id: item.product.id,
          p_qty: item.qty,
        });
        if (rpcError) {
          await supabase
            .from('products')
            .update({ stock: Math.max(0, item.product.stock - item.qty) })
            .eq('id', item.product.id);
        }
      }

      // Build receipt data locally
      const receiptItems = billItems.map(i => ({
        name: i.product.name,
        qty: i.qty,
        unit_price: i.product.price,
        discount_pct: i.discount_pct,
        line_total: i.product.price * i.qty * (1 - i.discount_pct / 100),
      }));

      setCompletedOrder({
        ...order,
        items: receiptItems,
        total,
        subtotal,
        globalDiscountAmount,
        globalDiscountPct: parseFloat(globalDiscount) || 0,
        promoDiscountAmount,
        totalDiscountAmount,
      });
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
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Sharing not available', 'Your device does not support sharing.');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'Share Bill Receipt',
      });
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
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.headerTitle}>POS Billing</Text>
          <Text style={styles.headerSub}>{billItems.length} item{billItems.length !== 1 ? 's' : ''}</Text>
        </View>
        <TouchableOpacity
          style={[styles.headerBtn, { backgroundColor: '#FEF2F2' }]}
          onPress={() => {
            if (billItems.length > 0) {
              Alert.alert('Clear Bill', 'Remove all items?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: startNewBill },
              ]);
            }
          }}
        >
          <Feather name="trash-2" size={18} color={billItems.length > 0 ? '#EF4444' : '#D1D5DB'} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Search Bar */}
        <View style={styles.searchSection}>
          <View style={styles.searchBar}>
            <Feather name="search" size={20} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search product to add..."
              value={searchQuery}
              onChangeText={handleSearch}
              autoCorrect={false}
            />
            {searching && <ActivityIndicator size="small" color="#0EA5E9" />}
            {searchQuery.length > 0 && !searching && (
              <TouchableOpacity onPress={() => { setSearchQuery(''); setShowDropdown(false); }}>
                <Feather name="x" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            )}
          </View>

          {/* Dropdown Results */}
          {showDropdown && searchResults.length > 0 && (
            <View style={styles.dropdown}>
              {searchResults.map(product => (
                <TouchableOpacity
                  key={product.id}
                  style={styles.dropdownItem}
                  onPress={() => addToBill(product)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dropdownName}>{product.name}</Text>
                    <Text style={styles.dropdownMeta}>₹{product.price.toFixed(2)}  ·  {product.stock} in stock</Text>
                  </View>
                  <Feather name="plus-circle" size={20} color="#0EA5E9" />
                </TouchableOpacity>
              ))}
            </View>
          )}
          {showDropdown && !searching && searchResults.length === 0 && (
            <View style={styles.dropdown}>
              <Text style={styles.noResult}>No products found.</Text>
            </View>
          )}
        </View>

        <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
          {/* Bill Items */}
          {billItems.length === 0 ? (
            <View style={styles.emptyBill}>
              <Feather name="shopping-cart" size={48} color="#D1D5DB" />
              <Text style={styles.emptyBillText}>Bill is empty</Text>
              <Text style={styles.emptyBillSub}>Search for products above to add them to the bill.</Text>
            </View>
          ) : (
            <>
              {billItems.map(item => (
                <View key={item.product.id} style={styles.billCard}>
                  <View style={styles.billCardTop}>
                    <Text style={styles.billItemName} numberOfLines={2}>{item.product.name}</Text>
                    <TouchableOpacity onPress={() => removeItem(item.product.id)}>
                      <Feather name="x" size={18} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.rateContainer}>
                    <Text style={styles.billItemUnit}>Rate: ₹{item.product.price.toFixed(2)}</Text>
                    {item.discount_pct > 0 && (
                      <Text style={styles.discountedRateUnit}>
                        → Disc: ₹{(item.product.price * (1 - item.discount_pct / 100)).toFixed(2)}
                      </Text>
                    )}
                  </View>

                  <View style={styles.billCardBottom}>
                    <View style={styles.qtyControl}>
                      <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQty(item.product.id, -1)}>
                        <Feather name="minus" size={16} color="#374151" />
                      </TouchableOpacity>
                      <Text style={styles.qtyText}>{item.qty}</Text>
                      <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQty(item.product.id, 1)}>
                        <Feather name="plus" size={16} color="#374151" />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.itemDiscountBox}>
                      <Text style={styles.itemDiscountLabel}>Disc %</Text>
                      <TextInput
                        style={styles.itemDiscountInput}
                        keyboardType="numeric"
                        value={item.discount_pct.toString()}
                        onChangeText={(v) => setItemDiscount(item.product.id, v)}
                      />
                    </View>

                    <Text style={styles.billItemTotal}>
                      ₹{(item.product.price * item.qty * (1 - item.discount_pct / 100)).toFixed(2)}
                    </Text>
                  </View>
                </View>
              ))}

              {/* Discounts & Promo */}
              <View style={styles.discountCard}>
                <Text style={styles.discountTitle}>Discounts & Promo</Text>

                <View style={styles.discountRow}>
                  <Text style={styles.discountLabel}>Global Discount (%)</Text>
                  <TextInput
                    style={styles.discountInput}
                    keyboardType="numeric"
                    value={globalDiscount}
                    onChangeText={setGlobalDiscount}
                    placeholder="0"
                  />
                </View>

                <View style={styles.promoRow}>
                  <TextInput
                    style={styles.promoInput}
                    placeholder="Promo code"
                    value={promoCode}
                    onChangeText={(v) => { setPromoCode(v); setPromoDiscount(0); }}
                    autoCapitalize="characters"
                  />
                  <TouchableOpacity
                    style={[styles.applyBtn, promoChecking && { opacity: 0.6 }]}
                    onPress={validatePromo}
                    disabled={promoChecking}
                  >
                    {promoChecking
                      ? <ActivityIndicator size="small" color="#FFF" />
                      : <Text style={styles.applyBtnText}>Apply</Text>
                    }
                  </TouchableOpacity>
                </View>
                {promoDiscount > 0 && (
                  <Text style={styles.promoApplied}>✓ Promo {promoCode}: -{promoDiscount}% applied</Text>
                )}
              </View>

              {/* Bill Summary */}
              <View style={styles.summaryCard}>
                <Text style={styles.summaryTitle}>Bill Summary</Text>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Subtotal</Text>
                  <Text style={styles.summaryValue}>₹{subtotal.toFixed(2)}</Text>
                </View>
                {globalDiscountAmount > 0 && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Global Discount ({globalDiscount}%)</Text>
                    <Text style={[styles.summaryValue, styles.discountValue]}>-₹{globalDiscountAmount.toFixed(2)}</Text>
                  </View>
                )}
                {promoDiscountAmount > 0 && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Promo ({promoCode})</Text>
                    <Text style={[styles.summaryValue, styles.discountValue]}>-₹{promoDiscountAmount.toFixed(2)}</Text>
                  </View>
                )}
                <View style={styles.divider} />
                <View style={[styles.summaryRow, { marginBottom: 4 }]}>
                  <Text style={[styles.summaryLabel, { color: '#059669', fontWeight: '600' }]}>Total Savings</Text>
                  <Text style={[styles.summaryValue, { color: '#059669', fontWeight: '700' }]}>-₹{totalDiscountAmount.toFixed(2)}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.totalLabel}>TOTAL</Text>
                  <Text style={styles.totalValue}>₹{total.toFixed(2)}</Text>
                </View>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Confirm Sale Footer */}
      {billItems.length > 0 && (
        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.confirmBtn, confirmingSale && { opacity: 0.7 }]}
            onPress={handleConfirmSale}
            disabled={confirmingSale}
          >
            {confirmingSale ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <>
                <Feather name="check-circle" size={22} color="#FFF" style={{ marginRight: 10 }} />
                <Text style={styles.confirmBtnText}>Confirm Sale · ₹{total.toFixed(2)}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Receipt Modal */}
      <Modal visible={showReceipt} animationType="slide" onRequestClose={startNewBill}>
        <SafeAreaView style={styles.receiptContainer}>
          <View style={styles.receiptHeader}>
            <TouchableOpacity style={styles.receiptCloseBtn} onPress={startNewBill}>
              <Feather name="x" size={22} color="#6B7280" />
            </TouchableOpacity>
            <Feather name="check-circle" size={40} color="#10B981" />
            <Text style={styles.receiptTitle}>Sale Successful!</Text>
            <Text style={styles.receiptOrderId}>Order #{completedOrder?.id?.slice(0, 8).toUpperCase()}</Text>
          </View>

          <ScrollView style={styles.receiptBody}>
            {/* Capturable receipt area */}
            <ViewShot ref={receiptRef} options={{ format: 'png', quality: 1.0 }} style={styles.receiptCapture}>
              <View style={styles.receiptBrand}>
                <View style={{ alignItems: 'center' }}>
                  <Feather name="shopping-bag" size={24} color="#059669" />
                  <Text style={styles.receiptBrandText}>ShopGrid POS Receipt</Text>
                  <Text style={{ fontSize: 11, color: '#6B7280', marginTop: 4 }}>
                    {completedOrder?.created_at ? new Date(completedOrder.created_at).toLocaleString('en-IN', {
                      day: '2-digit', month: 'short', year: 'numeric',
                      hour: '2-digit', minute: '2-digit', hour12: true
                    }) : ''}
                  </Text>
                </View>
              </View>

              <View style={styles.receiptCard}>
                <Text style={styles.receiptSectionTitle}>Items Sold</Text>
                {completedOrder?.items?.map((item: any, idx: number) => (
                  <View key={idx} style={styles.receiptItem}>
                    <Text style={styles.receiptItemName}>{item.name}</Text>
                    <Text style={styles.receiptItemDetail}>
                      {item.qty} × ₹{item.unit_price.toFixed(2)}
                      {item.discount_pct > 0 ? ` (-${item.discount_pct}%)` : ''}
                    </Text>
                    <Text style={styles.receiptItemTotal}>₹{item.line_total.toFixed(2)}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.receiptCard}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Subtotal</Text>
                  <Text style={styles.summaryValue}>₹{completedOrder?.subtotal?.toFixed(2)}</Text>
                </View>
                {(completedOrder?.globalDiscountAmount ?? 0) > 0 && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Global Discount ({completedOrder?.globalDiscountPct}%)</Text>
                    <Text style={[styles.summaryValue, styles.discountValue]}>-₹{completedOrder?.globalDiscountAmount?.toFixed(2)}</Text>
                  </View>
                )}
                {(completedOrder?.promoDiscountAmount ?? 0) > 0 && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Promo Discount</Text>
                    <Text style={[styles.summaryValue, styles.discountValue]}>-₹{completedOrder?.promoDiscountAmount?.toFixed(2)}</Text>
                  </View>
                )}
                <View style={styles.divider} />
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: '#059669', fontWeight: '600' }]}>Total Savings</Text>
                  <Text style={[styles.summaryValue, { color: '#059669', fontWeight: '700' }]}>-₹{completedOrder?.totalDiscountAmount?.toFixed(2)}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.totalLabel}>TOTAL PAID</Text>
                  <Text style={styles.totalValue}>₹{completedOrder?.total?.toFixed(2)}</Text>
                </View>
              </View>

              <Text style={styles.receiptFooterNote}>Thank you for shopping with us!</Text>
            </ViewShot>
          </ScrollView>

          <View style={styles.receiptFooter}>
            <TouchableOpacity style={styles.shareBtn} onPress={handleShareReceipt}>
              <Feather name="share-2" size={18} color="#0EA5E9" style={{ marginRight: 8 }} />
              <Text style={styles.shareBtnText}>Share Bill</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.newBillBtn} onPress={startNewBill}>
              <Feather name="plus" size={20} color="#FFF" style={{ marginRight: 8 }} />
              <Text style={styles.newBillBtnText}>New Bill</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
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
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  headerSub: { fontSize: 11, color: '#6B7280', marginTop: 1 },

  searchSection: { backgroundColor: '#FFF', padding: 12, zIndex: 10 },
  searchBar: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#F9FAFB', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1, borderColor: '#E5E7EB',
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 15, color: '#111827' },
  dropdown: {
    backgroundColor: '#FFF', borderWidth: 1,
    borderColor: '#E5E7EB', borderRadius: 10,
    marginTop: 4, overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row', alignItems: 'center',
    padding: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6',
  },
  dropdownName: { fontSize: 15, fontWeight: '600', color: '#111827' },
  dropdownMeta: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  noResult: { padding: 14, color: '#9CA3AF', textAlign: 'center' },

  body: { flex: 1 },

  emptyBill: { alignItems: 'center', marginTop: 80 },
  emptyBillText: { fontSize: 18, fontWeight: '600', color: '#374151', marginTop: 16 },
  emptyBillSub: { fontSize: 14, color: '#9CA3AF', marginTop: 6, textAlign: 'center', paddingHorizontal: 32 },

  billCard: {
    backgroundColor: '#FFF', margin: 12, marginBottom: 0,
    borderRadius: 12, padding: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 2, elevation: 2,
  },
  billCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  billItemName: { fontSize: 15, fontWeight: '600', color: '#1F2937', flex: 1, marginRight: 8 },
  billItemUnit: { fontSize: 13, color: '#6B7280' },
  rateContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 6 },
  discountedRateUnit: { fontSize: 13, color: '#059669', fontWeight: '600' },
  billCardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    width: 30, height: 30, borderRadius: 8,
    backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#E5E7EB',
  },
  qtyText: { fontSize: 16, fontWeight: '700', color: '#111827', minWidth: 24, textAlign: 'center' },

  itemDiscountBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemDiscountLabel: { fontSize: 12, color: '#6B7280' },
  itemDiscountInput: {
    width: 48, borderWidth: 1, borderColor: '#E5E7EB',
    borderRadius: 6, paddingHorizontal: 6, paddingVertical: 4,
    fontSize: 14, textAlign: 'center', backgroundColor: '#F9FAFB',
  },
  billItemTotal: { fontSize: 16, fontWeight: '700', color: '#0EA5E9' },

  discountCard: {
    backgroundColor: '#FFF', margin: 12, marginBottom: 0,
    borderRadius: 12, padding: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 2, elevation: 2,
  },
  discountTitle: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 12 },
  discountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  discountLabel: { fontSize: 14, color: '#374151' },
  discountInput: {
    borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 8, width: 80,
    fontSize: 14, textAlign: 'center', backgroundColor: '#F9FAFB',
  },
  promoRow: { flexDirection: 'row', gap: 10 },
  promoInput: {
    flex: 1, borderWidth: 1, borderColor: '#E5E7EB',
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 14, backgroundColor: '#F9FAFB',
  },
  applyBtn: {
    backgroundColor: '#6366F1', borderRadius: 8,
    paddingHorizontal: 16, justifyContent: 'center',
  },
  applyBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  promoApplied: { marginTop: 8, color: '#059669', fontSize: 13, fontWeight: '500' },

  summaryCard: {
    backgroundColor: '#FFF', margin: 12, marginBottom: 24,
    borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 2, elevation: 2,
  },
  summaryTitle: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 12 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  summaryLabel: { fontSize: 14, color: '#6B7280' },
  summaryValue: { fontSize: 14, color: '#374151', fontWeight: '500' },
  discountValue: { color: '#EF4444' },
  divider: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 10 },
  totalLabel: { fontSize: 16, fontWeight: '800', color: '#111827' },
  totalValue: { fontSize: 18, fontWeight: '800', color: '#0EA5E9' },

  footer: {
    backgroundColor: '#FFF', padding: 16,
    borderTopWidth: 1, borderTopColor: '#E5E7EB',
  },
  confirmBtn: {
    backgroundColor: '#10B981', flexDirection: 'row',
    justifyContent: 'center', alignItems: 'center',
    paddingVertical: 16, borderRadius: 14,
  },
  confirmBtnText: { color: '#FFF', fontSize: 17, fontWeight: '800' },

  // Receipt
  receiptContainer: { flex: 1, backgroundColor: '#F0FDF4' },
  receiptHeader: {
    alignItems: 'center', padding: 32,
    backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#D1FAE5',
  },
  receiptCloseBtn: {
    position: 'absolute', top: 16, left: 16,
    padding: 8, borderRadius: 8, backgroundColor: '#F3F4F6',
  },
  receiptTitle: { fontSize: 22, fontWeight: '800', color: '#065F46', marginTop: 12 },
  receiptOrderId: { fontSize: 14, color: '#6B7280', marginTop: 4 },
  receiptBody: { flex: 1 },
  receiptCard: {
    backgroundColor: '#FFF', margin: 12, marginBottom: 0,
    borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 2, elevation: 2,
  },
  receiptSectionTitle: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 12 },
  receiptItem: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingVertical: 6,
    borderBottomWidth: 1, borderBottomColor: '#F3F4F6',
  },
  receiptItemName: { flex: 1, fontSize: 14, color: '#374151', fontWeight: '500' },
  receiptItemDetail: { fontSize: 12, color: '#6B7280', marginHorizontal: 8 },
  receiptItemTotal: { fontSize: 14, fontWeight: '700', color: '#111827' },
  receiptFooterNote: { textAlign: 'center', color: '#6B7280', fontSize: 13, marginTop: 16, marginBottom: 8, paddingHorizontal: 16 },
  receiptCapture: { backgroundColor: '#F0FDF4' },
  receiptBrand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 16, gap: 8 },
  receiptBrandText: { fontSize: 16, fontWeight: '700', color: '#065F46' },
  receiptFooter: { backgroundColor: '#FFF', padding: 16, gap: 10 },
  shareBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: 13, borderRadius: 14,
    borderWidth: 2, borderColor: '#0EA5E9', backgroundColor: '#FFF',
  },
  shareBtnText: { color: '#0EA5E9', fontSize: 16, fontWeight: '700' },
  newBillBtn: {
    backgroundColor: '#10B981', flexDirection: 'row',
    justifyContent: 'center', alignItems: 'center',
    paddingVertical: 15, borderRadius: 14,
  },
  newBillBtnText: { color: '#FFF', fontSize: 16, fontWeight: '800' },
});
