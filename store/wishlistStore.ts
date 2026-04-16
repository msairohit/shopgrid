import { supabase } from '@/lib/supabase';
import { create } from 'zustand';

export interface WishlistItem {
  id: string; // id from wishlist table
  product_id: string;
  name: string;
  price: number;
  image_url?: string;
  brand?: string;
  discount_pct?: number;
  template_type?: string;
}

interface WishlistState {
  items: WishlistItem[];
  loading: boolean;
  fetchWishlist: (customerId: string) => Promise<void>;
  toggleWishlist: (product: any, customerId?: string) => Promise<void>;
  isInWishlist: (productId: string) => boolean;
}

export const useWishlistStore = create<WishlistState>((set, get) => ({
  items: [],
  loading: false,

  fetchWishlist: async (customerId: string) => {
    set({ loading: true });
    try {
      const { data, error } = await supabase
        .from('wishlist')
        .select(`
          id,
          product_id,
          products (
            id,
            name,
            price,
            images,
            template_type
          )
        `)
        .eq('customer_id', customerId);

      if (error) throw error;

      if (data) {
        // Enrich with detail data (we could do this in one go with a join if we had one table, 
        // but since we have multiple details tables, we'll fetch them)
        const productIds = data.map((item: any) => item.product_id);
        
        const [medicines, clothes, supermarket] = await Promise.all([
          supabase.from('medicine_details').select('product_id, discount_pct, brand').in('product_id', productIds),
          supabase.from('clothes_details').select('product_id, discount_pct, brand').in('product_id', productIds),
          supabase.from('supermarket_details').select('product_id, discount_pct, brand').in('product_id', productIds),
        ]);

        const detailMap = new Map();
        [...(medicines.data || []), ...(clothes.data || []), ...(supermarket.data || [])].forEach((d: any) => {
          detailMap.set(d.product_id, { discount_pct: d.discount_pct, brand: d.brand });
        });

        const enrichedItems: WishlistItem[] = data.map((item: any) => {
          const detail = detailMap.get(item.product_id);
          return {
            id: item.id,
            product_id: item.product_id,
            name: item.products.name,
            price: item.products.price,
            image_url: item.products.images?.[0],
            discount_pct: detail?.discount_pct || 0,
            brand: detail?.brand,
            template_type: item.products.template_type,
          };
        });

        set({ items: enrichedItems });
      }
    } catch (error) {
      console.error('Error fetching wishlist:', error);
    } finally {
      set({ loading: false });
    }
  },

  toggleWishlist: async (product, customerId) => {
    const { items } = get();
    const existingItem = items.find((i) => i.product_id === product.id);

    if (existingItem) {
      // Remove from wishlist
      if (customerId) {
        await supabase.from('wishlist').delete().eq('id', existingItem.id);
      }
      set({ items: items.filter((i) => i.id !== existingItem.id) });
    } else {
      // Add to wishlist
      let newItem: WishlistItem = {
        id: Math.random().toString(36).substr(2, 9), // Temp ID
        product_id: product.id,
        name: product.name,
        price: product.price,
        image_url: product.images?.[0],
        discount_pct: product.discount_pct || 0,
        brand: product.brand,
        template_type: product.template_type,
      };

      if (customerId) {
        const { data, error } = await supabase
          .from('wishlist')
          .insert({
            customer_id: customerId,
            product_id: product.id,
          })
          .select()
          .single();

        if (data && !error) {
          newItem.id = data.id;
        }
      }

      set({ items: [...items, newItem] });
    }
  },

  isInWishlist: (productId: string) => {
    return get().items.some((i) => i.product_id === productId);
  },
}));
