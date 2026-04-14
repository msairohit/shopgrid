import { create } from 'zustand';

export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  images: string[];
  template_type: 'medicines' | 'clothes' | 'supermarket';
  // Add other shared fields based on your schema
}

export interface ProductFilters {
  category?: string;
  searchQuery?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
}

interface ProductState {
  products: Product[];
  filters: ProductFilters;
  setFilters: (filters: Partial<ProductFilters>) => void;
  fetchProducts: () => Promise<void>;
}

export const useProductStore = create<ProductState>((set) => ({
  products: [],
  filters: {},
  setFilters: (filters) => set((state) => ({ filters: { ...state.filters, ...filters } })),
  fetchProducts: async () => {
    // Implementation to fetch products from SQLite or Supabase goes here
    // Example: 
    // const data = await fetchFromDB();
    // set({ products: data });
  },
}));
