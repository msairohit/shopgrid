import { supabase } from '@/lib/supabase';
import { create } from 'zustand';

export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  images: string[];
  template_type: 'medicines' | 'clothes' | 'supermarket';
  category?: string;
  discount_pct?: number;
  mrp?: number;
  is_active: boolean;
  tenant_id: string;
  seller_id: string;
  created_at: string;
  updated_at: string;
  expiry_date?: string;
}

export interface ProductFilters {
  category?: string;
  searchQuery?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sortBy?: 'newest' | 'price-low-high' | 'price-high-low';
}

interface ProductState {
  products: Product[];
  filters: ProductFilters;
  loading: boolean;
  error: string | null;
  lastFetched: number | null;
  setFilters: (filters: Partial<ProductFilters>) => void;
  fetchProducts: (tenantId: string, pageSize?: number, pageOffset?: number, sellerId?: string) => Promise<number>;
  fetchProductById: (id: string) => Promise<Product | null>;
  clearError: () => void;
  clearCache: () => void;
}

export const useProductStore = create<ProductState>((set, get) => ({
  products: [],
  filters: {},
  loading: false,
  error: null,
  lastFetchCount: 0,
  setFilters: (filters) => set((state) => ({ filters: { ...state.filters, ...filters } })),
  clearError: () => set({ error: null }),
  fetchProductById: async (id: string): Promise<Product | null> => {
    // 1. Check if we already have this product with full details in the store
    const existingProduct = get().products.find(p => p.id === id && (p as any).details);
    if (existingProduct) {
        return existingProduct;
    }

    set({ loading: true, error: null });
    try {
      // 2. Fetch product and its specific details in a single query using nested selects
      const { data: product, error } = await supabase
        .from('products')
        .select(`
          *,
          medicine_details(*),
          clothes_details(*),
          supermarket_details(*)
        `)
        .eq('id', id)
        .single();

      if (error) {
        console.error('Supabase error in fetchProductById:', error);
        throw error;
      };
      
      if (!product) {
        console.warn(`Product with ID ${id} not found.`);
        set({ loading: false });
        return null;
      }

      // 3. Extract the correct details based on template_type
      let categoryDetails: any = null;
      if (product.template_type === 'medicines' && product.medicine_details?.[0]) {
        categoryDetails = product.medicine_details[0];
      } else if (product.template_type === 'clothes' && product.clothes_details?.[0]) {
        categoryDetails = product.clothes_details[0];
      } else if (product.template_type === 'supermarket' && product.supermarket_details?.[0]) {
        categoryDetails = product.supermarket_details[0];
      }

      const enrichedProduct = {
        ...product,
        category: categoryDetails?.category,
        brand: categoryDetails?.brand,
        discount_pct: categoryDetails?.discount_pct || product.discount_pct || 0,
        mrp: categoryDetails?.mrp || product.price,
        details: categoryDetails,
      };

      // Clean up the nested objects from the final product object
      delete (enrichedProduct as any).medicine_details;
      delete (enrichedProduct as any).clothes_details;
      delete (enrichedProduct as any).supermarket_details;

      // Update the store's product list if it's missing or update the existing one
      set((state) => {
        const existingIdx = state.products.findIndex(p => p.id === id);
        if (existingIdx >= 0) {
            const newProducts = [...state.products];
            newProducts[existingIdx] = enrichedProduct;
            return { products: newProducts, loading: false };
        } else {
            return { products: [enrichedProduct, ...state.products], loading: false };
        }
      });

      return enrichedProduct;
    } catch (error: any) {
      console.error('Error fetching product by id:', error);
      set({ error: error.message, loading: false });
      return null;
    }
  },
  fetchProducts: async (tenantId: string, pageSize: number = 20, pageOffset: number = 0, sellerId?: string): Promise<number> => {
    const { lastFetched } = get();
    // Only show loading if no cache exists
    if (!lastFetched || pageOffset > 0) {
        set({ loading: true, error: null });
    }

    const { filters } = get();
    
    try {
      let cleanTenantId = typeof tenantId === 'string' ? tenantId.trim() : (tenantId as any)?.id || String(tenantId);
      
      let query = supabase
        .from('products')
        .select('*')
        .eq('tenant_id', cleanTenantId);

      if (sellerId) {
        query = query.eq('seller_id', sellerId);
      } else {
        query = query.eq('is_active', true); // Customers only see active products
      }

      // Apply Filters
      if (filters.searchQuery) query = query.ilike('name', `%${filters.searchQuery}%`);
      if (filters.minPrice !== undefined) query = query.gte('price', filters.minPrice);
      if (filters.maxPrice !== undefined) query = query.lte('price', filters.maxPrice);
      if (filters.inStock === true) query = query.gt('stock', 0);

      // Sorting
      if (filters.sortBy === 'price-low-high') query = query.order('price', { ascending: true });
      else if (filters.sortBy === 'price-high-low') query = query.order('price', { ascending: false });
      else query = query.order('created_at', { ascending: false });

      query = query.range(pageOffset, pageOffset + pageSize - 1);

      const { data, error } = await query;
      if (error) throw error;

      const fetchedCount = data?.length || 0;
      const enrichedProducts: Product[] = [];

      if (data && data.length > 0) {
        const medicineIds = data.filter(p => p.template_type === 'medicines').map(p => p.id);
        const clothesIds = data.filter(p => p.template_type === 'clothes').map(p => p.id);
        const supermarketIds = data.filter(p => p.template_type === 'supermarket').map(p => p.id);

        const [medicineDetails, clothesDetails, supermarketDetails] = await Promise.all([
          medicineIds.length > 0
            ? supabase.from('medicine_details').select('product_id, category, discount_pct, brand, mrp, expiry_date').in('product_id', medicineIds)
            : Promise.resolve({ data: [] }),
          clothesIds.length > 0
            ? supabase.from('clothes_details').select('product_id, category, discount_pct, brand, mrp').in('product_id', clothesIds)
            : Promise.resolve({ data: [] }),
          supermarketIds.length > 0
            ? supabase.from('supermarket_details').select('product_id, category, discount_pct, brand, mrp, expiry_date').in('product_id', supermarketIds)
            : Promise.resolve({ data: [] }),
        ]);

        const medicineMap = new Map((medicineDetails.data || []).map((m: any) => [m.product_id, m]));
        const clothesMap = new Map((clothesDetails.data || []).map((c: any) => [c.product_id, c]));
        const supermarketMap = new Map((supermarketDetails.data || []).map((s: any) => [s.product_id, s]));

        for (const product of data) {
          const extra = medicineMap.get(product.id) || clothesMap.get(product.id) || supermarketMap.get(product.id);
          enrichedProducts.push({
            ...product,
            category: extra?.category,
            brand: extra?.brand,
            discount_pct: extra?.discount_pct || product.discount_pct || 0,
            mrp: extra?.mrp || product.price,
            expiry_date: extra?.expiry_date,
          });
        }
      }

      set((state) => ({
        products: pageOffset === 0 ? enrichedProducts : [...state.products, ...enrichedProducts],
        loading: false,
        lastFetchCount: fetchedCount,
        lastFetched: Date.now()
      }));

      return fetchedCount;
    } catch (error: any) {
      console.error('Error fetching products:', error);
      set({ error: error.message, loading: false });
      return 0;
    }
  },
  clearCache: () => set({ lastFetched: null, products: [] }),
}));
