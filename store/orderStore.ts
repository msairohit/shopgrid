import { create } from 'zustand';

export interface Order {
  id: string;
  status: string; // 'Placed', 'Packed', 'Shipped', 'Delivered'
  total: number;
  created_at: string;
  // Add other fields as needed
}

interface OrderState {
  orders: Order[];
  activeOrder: Order | null;
  fetchOrders: () => Promise<void>;
  updateStatus: (orderId: string, status: string) => Promise<void>;
  setActiveOrder: (order: Order | null) => void;
}

export const useOrderStore = create<OrderState>((set) => ({
  orders: [],
  activeOrder: null,
  fetchOrders: async () => {
    // Implementation to fetch orders goes here
  },
  updateStatus: async (orderId, status) => {
    // Update local state optimisticly
    set((state) => ({
      orders: state.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
      activeOrder: state.activeOrder?.id === orderId ? { ...state.activeOrder, status } : state.activeOrder
    }));
    // Note: ensure DB update occurs successfully in your API call 
  },
  setActiveOrder: (order) => set({ activeOrder: order }),
}));
