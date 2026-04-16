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
  lastFetchCount: number;
  setFilters: (filters: Partial<ProductFilters>) => void;
  fetchProducts: (tenantId: string, pageSize?: number, pageOffset?: number) => Promise<number>;
  fetchProductById: (id: string) => Promise<Product | null>;
  clearError: () => void;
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
    set({ loading: true, error: null });
    try {
      const { data: product, error } = await supabase
        .from('products')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      if (!product) return null;

      let categoryDetails: any = null;
      if (product.template_type === 'medicines') {
        const { data } = await supabase.from('medicine_details').select('*').eq('product_id', id).single();
        categoryDetails = data;
      } else if (product.template_type === 'clothes') {
        const { data } = await supabase.from('clothes_details').select('*').eq('product_id', id).single();
        categoryDetails = data;
      } else if (product.template_type === 'supermarket') {
        const { data } = await supabase.from('supermarket_details').select('*').eq('product_id', id).single();
        categoryDetails = data;
      }

      const enrichedProduct = {
        ...product,
        category: categoryDetails?.category,
        brand: categoryDetails?.brand,
        discount_pct: categoryDetails?.discount_pct || product.discount_pct || 0,
        mrp: categoryDetails?.mrp || product.price,
        details: categoryDetails,
      };

      set({ loading: false });
      return enrichedProduct;
    } catch (error: any) {
      console.error('Error fetching product by id:', error);
      set({ error: error.message, loading: false });
      return null;
    }
  },
  fetchProducts: async (tenantId: string, pageSize: number = 20, pageOffset: number = 0): Promise<number> => {
    set({ loading: true, error: null });
    const { filters } = get();
    
    try {
      // Ensure tenantId is a string and extract if it's an object
      let cleanTenantId: string;
      if (typeof tenantId === 'string') {
        cleanTenantId = tenantId.trim();
      } else if (typeof tenantId === 'object' && tenantId !== null) {
        cleanTenantId = (tenantId as any).id || String(tenantId);
      } else {
        cleanTenantId = String(tenantId);
      }

      cleanTenantId = cleanTenantId.trim();

      if (!cleanTenantId || cleanTenantId === '[object Object]' || cleanTenantId.length === 0) {
        throw new Error(`Invalid tenant ID provided: ${cleanTenantId}`);
      }

      let query = supabase
        .from('products')
        .select('*')
        .eq('tenant_id', cleanTenantId)
        .eq('is_active', true);

      // Apply Filters
      if (filters.searchQuery) {
        query = query.ilike('name', `%${filters.searchQuery}%`);
      }
      
      if (filters.minPrice !== undefined) {
        query = query.gte('price', filters.minPrice);
      }
      
      if (filters.maxPrice !== undefined) {
        query = query.lte('price', filters.maxPrice);
      }
      
      if (filters.inStock === true) {
        query = query.gt('stock', 0);
      }

      // Apply Sorting
      if (filters.sortBy === 'price-low-high') {
        query = query.order('price', { ascending: true });
      } else if (filters.sortBy === 'price-high-low') {
        query = query.order('price', { ascending: false });
      } else {
        query = query.order('created_at', { ascending: false });
      }

      query = query.range(pageOffset, pageOffset + pageSize - 1);

      const { data, error } = await query;

      if (error) {
        console.error('Supabase error:', error);
        throw error;
      }

      const fetchedCount = data?.length || 0;

      // Enrich products with category information from detail tables
      const enrichedProducts: Product[] = [];

      if (data && data.length > 0) {
        const medicineIds = data.filter(p => p.template_type === 'medicines').map(p => p.id);
        const clothesIds = data.filter(p => p.template_type === 'clothes').map(p => p.id);
        const supermarketIds = data.filter(p => p.template_type === 'supermarket').map(p => p.id);

        const [medicineDetails, clothesDetails, supermarketDetails] = await Promise.all([
          medicineIds.length > 0
            ? supabase.from('medicine_details').select('product_id, category, discount_pct, brand, mrp').in('product_id', medicineIds)
            : Promise.resolve({ data: [] }),
          clothesIds.length > 0
            ? supabase.from('clothes_details').select('product_id, category, discount_pct, brand, mrp').in('product_id', clothesIds)
            : Promise.resolve({ data: [] }),
          supermarketIds.length > 0
            ? supabase.from('supermarket_details').select('product_id, category, discount_pct, brand, mrp').in('product_id', supermarketIds)
            : Promise.resolve({ data: [] }),
        ]);

        const medicineMap = new Map((medicineDetails.data || []).map((m: any) => [m.product_id, { category: m.category, discount_pct: m.discount_pct, brand: m.brand, mrp: m.mrp }]));
        const clothesMap = new Map((clothesDetails.data || []).map((c: any) => [c.product_id, { category: c.category, discount_pct: c.discount_pct, brand: c.brand, mrp: c.mrp }]));
        const supermarketMap = new Map((supermarketDetails.data || []).map((s: any) => [s.product_id, { category: s.category, discount_pct: s.discount_pct, brand: s.brand, mrp: s.mrp }]));

        for (const product of data) {
          let extra: any;

          if (product.template_type === 'medicines') {
            extra = medicineMap.get(product.id);
          } else if (product.template_type === 'clothes') {
            extra = clothesMap.get(product.id);
          } else if (product.template_type === 'supermarket') {
            extra = supermarketMap.get(product.id);
          }

          enrichedProducts.push({
            ...product,
            category: extra?.category,
            brand: extra?.brand,
            discount_pct: extra?.discount_pct || product.discount_pct || 0,
            mrp: extra?.mrp || product.price,
          });
        }
      }

      set((state) => {
        const newProducts = pageOffset === 0 ? enrichedProducts : [...state.products, ...enrichedProducts];
        return {
          products: newProducts as Product[],
          loading: false,
          lastFetchCount: fetchedCount,
        };
      });

      return fetchedCount;
    } catch (error: any) {
      console.error('Error fetching products:', error);
      set({
        error: error.message || 'Failed to fetch products',
        loading: false,
        lastFetchCount: 0,
      });
      return 0;
    }
  },
}));
