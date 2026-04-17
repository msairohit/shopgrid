import { supabase } from '@/lib/supabase';
import { create } from 'zustand';

export interface CartItem {
  id: string; // cart item id
  product_id: string;
  name: string;
  price: number;
  quantity: number;
  image_url?: string;
  brand?: string;
  variant?: any;
  discount_pct?: number;
  mrp?: number;
  template_type?: string;
  seller_id?: string;
  seller_name?: string;
}

interface CartState {
  items: CartItem[];
  total: number;
  totalSavings: number;
  loading: boolean;
  fetchCart: (customerId: string) => Promise<void>;
  addItem: (item: CartItem, customerId?: string) => Promise<void>;
  removeItem: (id: string, variant?: any, customerId?: string) => Promise<void>;
  updateQty: (id: string, quantity: number, variant?: any, customerId?: string) => Promise<void>;
  clearCart: (customerId?: string) => Promise<void>;
}

const calculateTotals = (items: CartItem[]) => {
  let total = 0;
  let totalSavings = 0;

  items.forEach(item => {
    const itemTotal = item.price * item.quantity;
    total += itemTotal;
    
    if (item.discount_pct && item.discount_pct > 0) {
      const originalPrice = item.mrp || (item.price / (1 - item.discount_pct / 100));
      totalSavings += (originalPrice - item.price) * item.quantity;
    }
  });

  return { total, totalSavings };
};

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  total: 0,
  totalSavings: 0,
  loading: false,

  fetchCart: async (customerId: string) => {
    set({ loading: true });
    try {
      const { data: cartData, error } = await supabase
        .from('cart')
        .select(`
          id,
          product_id,
          quantity,
          variant,
          products (
            id,
            name,
            price,
            images,
            template_type,
            seller_id,
            seller:users!products_seller_id_fkey(full_name)
          )
        `)
        .eq('customer_id', customerId);

      if (error) throw error;

      if (cartData) {
        // Fetch discount details for all products in cart
        const productIds = cartData.map((item: any) => item.product_id);
        
        const [medicines, clothes, supermarket] = await Promise.all([
          supabase.from('medicine_details').select('product_id, discount_pct, brand, mrp').in('product_id', productIds),
          supabase.from('clothes_details').select('product_id, discount_pct, brand, mrp').in('product_id', productIds),
          supabase.from('supermarket_details').select('product_id, discount_pct, brand, mrp').in('product_id', productIds),
        ]);

        const discountMap = new Map();
        [...(medicines.data || []), ...(clothes.data || []), ...(supermarket.data || [])].forEach((d: any) => {
          discountMap.set(d.product_id, { discount_pct: d.discount_pct, brand: d.brand, mrp: d.mrp });
        });

        const enrichedItems: CartItem[] = cartData.map((item: any) => {
          const extra = discountMap.get(item.product_id);
          return {
            id: item.id,
            product_id: item.product_id,
            name: item.products.name,
            price: item.products.price,
            quantity: item.quantity,
            image_url: item.products.images?.[0],
            variant: item.variant,
            discount_pct: extra?.discount_pct || 0,
            brand: extra?.brand,
            mrp: extra?.mrp,
            template_type: item.products.template_type,
            seller_id: item.products.seller_id,
            seller_name: item.products.seller?.full_name || 'Seller',
          };
        });

        const { total, totalSavings } = calculateTotals(enrichedItems);
        set({ items: enrichedItems, total, totalSavings });
      }
    } catch (error) {
      console.error('Error fetching cart:', error);
    } finally {
      set({ loading: false });
    }
  },

  addItem: async (item, customerId) => {
    const { items } = get();
    // Compare items taking variants into account
    const existingItem = items.find((i) => i.product_id === item.product_id && JSON.stringify(i.variant) === JSON.stringify(item.variant));
    
    let newItems;
    if (existingItem) {
      newItems = items.map((i) =>
        i === existingItem ? { ...i, quantity: i.quantity + item.quantity } : i
      );
      
      if (customerId) {
        await supabase
          .from('cart')
          .update({ quantity: existingItem.quantity + item.quantity })
          .eq('id', existingItem.id);
      }
    } else {
      if (customerId) {
        const { data, error } = await supabase
          .from('cart')
          .insert({
            customer_id: customerId,
            product_id: item.product_id,
            quantity: item.quantity,
            variant: item.variant
          })
          .select()
          .single();
        
        if (!error && data) {
           newItems = [...items, { ...item, id: data.id }];
        } else {
           newItems = [...items, item];
        }
      } else {
        newItems = [...items, item];
      }
    }
    const { total, totalSavings } = calculateTotals(newItems);
    set({ items: newItems, total, totalSavings });
  },

  removeItem: async (id, variant, customerId) => {
    const itemToRemove = get().items.find(
      (i) => (i.id === id || i.product_id === id) && JSON.stringify(i.variant) === JSON.stringify(variant)
    );

    if (itemToRemove && customerId) {
      await supabase.from('cart').delete().eq('id', itemToRemove.id);
    }

    const newItems = get().items.filter(
        (i) => i !== itemToRemove
    );
    const { total, totalSavings } = calculateTotals(newItems);
    set({ items: newItems, total, totalSavings });
  },

  updateQty: async (id, quantity, variant, customerId) => {
    const itemToUpdate = get().items.find(
        (i) => (i.id === id || i.product_id === id) && JSON.stringify(i.variant) === JSON.stringify(variant)
    );

    if (itemToUpdate && customerId) {
      await supabase
        .from('cart')
        .update({ quantity })
        .eq('id', itemToUpdate.id);
    }

    const newItems = get().items.map((i) =>
      i === itemToUpdate ? { ...i, quantity } : i
    );
    const { total, totalSavings } = calculateTotals(newItems);
    set({ items: newItems, total, totalSavings });
  },

  clearCart: async (customerId) => {
    if (customerId) {
      await supabase.from('cart').delete().eq('customer_id', customerId);
    }
    set({ items: [], total: 0, totalSavings: 0 });
  },
}));

