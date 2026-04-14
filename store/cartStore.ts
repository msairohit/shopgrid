import { create } from 'zustand';

export interface CartItem {
  id: string; // product id
  name: string;
  price: number;
  quantity: number;
  variant?: any;
}

interface CartState {
  items: CartItem[];
  total: number;
  addItem: (item: CartItem) => void;
  removeItem: (id: string, variant?: any) => void;
  updateQty: (id: string, quantity: number, variant?: any) => void;
  clearCart: () => void;
}

const calculateTotal = (items: CartItem[]) => {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
};

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  total: 0,
  addItem: (item) => {
    const { items } = get();
    // Compare items taking variants into account
    const existingItem = items.find((i) => i.id === item.id && JSON.stringify(i.variant) === JSON.stringify(item.variant));
    
    let newItems;
    if (existingItem) {
      newItems = items.map((i) =>
        i === existingItem ? { ...i, quantity: i.quantity + item.quantity } : i
      );
    } else {
      newItems = [...items, item];
    }
    set({ items: newItems, total: calculateTotal(newItems) });
  },
  removeItem: (id, variant) => {
    const newItems = get().items.filter(
      (i) => !(i.id === id && JSON.stringify(i.variant) === JSON.stringify(variant))
    );
    set({ items: newItems, total: calculateTotal(newItems) });
  },
  updateQty: (id, quantity, variant) => {
    const newItems = get().items.map((i) =>
      i.id === id && JSON.stringify(i.variant) === JSON.stringify(variant)
        ? { ...i, quantity }
        : i
    );
    set({ items: newItems, total: calculateTotal(newItems) });
  },
  clearCart: () => set({ items: [], total: 0 }),
}));
