import { supabase } from '@/lib/supabase';
import { create } from 'zustand';

export interface Order {
  id: string;
  status: string; // 'Placed', 'Packed', 'Shipped', 'Delivered'
  total: number;
  subtotal: number;
  discount_amount: number;
  created_at: string;
  customer_id: string;
  tenant_id: string;
  order_items?: any[];
  customer?: { full_name: string; phone: string };
  delivery_address?: any;
  order_type?: string;
}

interface OrderState {
  orders: Order[];
  activeOrder: Order | null;
  loading: boolean;
  lastFetched: number | null;
  fetchOrders: (query: { tenantId: string; sellerId?: string; customerId?: string }) => Promise<void>;
  updateStatus: (orderId: string, status: string) => Promise<void>;
  updateItemStatus: (itemId: string, status: string) => Promise<void>;
  assignItemAgent: (itemId: string, agentId: string) => Promise<void>;
  setActiveOrder: (order: Order | null) => void;
  clearCache: () => void;
}

export const useOrderStore = create<OrderState>((set, get) => ({
  orders: [],
  activeOrder: null,
  loading: false,
  lastFetched: null,
  fetchOrders: async ({ tenantId, sellerId, customerId }) => {
    const { lastFetched } = get();
    if (!lastFetched) set({ loading: true });

    try {
      let query = supabase
        .from('orders')
        .select(`
          *,
          customer:users(full_name, phone),
          order_items!inner(id, status, products!inner(id, name, seller_id))
        `)
        .eq('tenant_id', tenantId);

      if (sellerId) {
        query = query.eq('order_items.products.seller_id', sellerId);
      }
      if (customerId) {
        query = query.eq('customer_id', customerId);
      }

      const { data, error } = await query.order('created_at', { ascending: false });
      if (error) throw error;

      // Deduplicate orders if joined query returns multiple rows per order
      const uniqueOrders = Array.from(new Map(data.map(item => [item.id, item])).values());
      
      console.log(`Fetched ${uniqueOrders.length} unique orders for seller ${sellerId}. POS count:`, uniqueOrders.filter(o => (o as any).order_type === 'pos' || o.status === 'completed').length);

      set({ 
        orders: uniqueOrders as Order[], 
        loading: false, 
        lastFetched: Date.now() 
      });
    } catch (error) {
      console.error('Error fetching orders:', error);
      set({ loading: false });
    }
  },
  updateStatus: async (orderId, status) => {
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status })
        .eq('id', orderId);

      if (error) throw error;

      set((state) => ({
        orders: state.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
        activeOrder: state.activeOrder?.id === orderId ? { ...state.activeOrder, status } : state.activeOrder
      }));
    } catch (error) {
      console.error('Error updating order status:', error);
    }
  },
  updateItemStatus: async (itemId, status) => {
    try {
      const { error } = await supabase
        .from('order_items')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', itemId);

      if (error) throw error;

      // Update local state if needed (usually fetched fresh, but good to have)
      set((state) => ({
        orders: state.orders.map(order => ({
            ...order,
            order_items: order.order_items?.map(item => 
                item.id === itemId ? { ...item, status } : item
            )
        }))
      }));
    } catch (error) {
      console.error('Error updating item status:', error);
      throw error;
    }
  },
  assignItemAgent: async (itemId, agentId) => {
    try {
      // Fetch current status to decide if we should update it
      const { data: currentItem } = await supabase
        .from('order_items')
        .select('status')
        .eq('id', itemId)
        .single();

      const updates: any = { 
        delivery_agent_id: agentId, 
        updated_at: new Date().toISOString() 
      };

      // Only set status to 'Agent Assigned' if it's still in early stages
      const s = currentItem?.status?.toLowerCase();
      if (!s || s === 'placed' || s === 'packed') {
        updates.status = 'Agent Assigned';
      }

      const { error } = await supabase
        .from('order_items')
        .update(updates)
        .eq('id', itemId);

      if (error) throw error;
    } catch (error) {
      console.error('Error assigning agent to item:', error);
      throw error;
    }
  },
  setActiveOrder: (order) => set({ activeOrder: order }),
  clearCache: () => set({ orders: [], lastFetched: null }),
}));
