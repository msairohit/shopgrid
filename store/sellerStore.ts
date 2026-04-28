import { create } from 'zustand';

interface DashboardStats {
  todaySales: number;
  yesterdaySales: number;
  pendingOrders: number;
  lowStockItems: number;
  expiringSoonCount: number;
  totalProducts: number;
}

interface LowStockItem {
  id: string;
  name: string;
  stock: number;
  alert_level: number;
}

interface ExpiringItem {
  id: string;
  name: string;
  expiry_date: string;
}

interface RecentOrder {
  id: string;
  total: number;
  created_at: string;
  status: string;
}

interface SellerState {
  stats: DashboardStats;
  lowStockItems: LowStockItem[];
  expiringSoonItems: ExpiringItem[];
  recentOrders: RecentOrder[];
  lastFetched: number | null;
  setDashboardData: (data: {
    stats: DashboardStats;
    lowStockItems: LowStockItem[];
    expiringSoonItems: ExpiringItem[];
    recentOrders: RecentOrder[];
  }) => void;
  clearCache: () => void;
}

export const useSellerStore = create<SellerState>((set) => ({
  stats: {
    todaySales: 0,
    yesterdaySales: 0,
    pendingOrders: 0,
    lowStockItems: 0,
    expiringSoonCount: 0,
    totalProducts: 0,
  },
  lowStockItems: [],
  expiringSoonItems: [],
  recentOrders: [],
  lastFetched: null,
  setDashboardData: (data) => set({ 
    ...data, 
    lastFetched: Date.now() 
  }),
  clearCache: () => set({ 
    lastFetched: null,
    stats: { todaySales: 0, yesterdaySales: 0, pendingOrders: 0, lowStockItems: 0, expiringSoonCount: 0, totalProducts: 0 },
    lowStockItems: [],
    expiringSoonItems: [],
    recentOrders: []
  }),
}));
