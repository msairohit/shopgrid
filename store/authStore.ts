import { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

// Base types matching your schema
interface User {
  id: string;
  email: string;
  full_name?: string;
  phone?: string;
  avatar_url?: string;
}

interface Tenant {
  id: string;
  name: string;
  category_type: 'medicines' | 'clothes' | 'supermarket';
  logo_url?: string;
  address?: string;
  is_active: boolean;
}

type Role = 'admin' | 'seller' | 'customer' | 'agent' | null;

interface AuthState {
  user: User | null;
  role: Role;
  tenant: Tenant | null;
  tenantCategory: 'medicines' | 'clothes' | 'supermarket' | null;
  session: Session | null;
  setUser: (user: User | null, role?: Role, tenant?: Tenant | null) => void;
  updateUser: (updates: Partial<User>) => void;
  setSession: (session: Session | null) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  role: null,
  tenant: null,
  tenantCategory: null,
  session: null,
  setUser: (user, role = null, tenant = null) => {
    console.log('setUser called with:', { user, role, tenant: tenant ? { id: tenant.id, name: tenant.name } : null });
    set({ 
      user, 
      role, 
      tenant,
      tenantCategory: tenant?.category_type || null
    });
  },
  updateUser: (updates) => {
    set((state) => ({
      user: state.user ? { ...state.user, ...updates } : null
    }));
  },
  setSession: (session) => set({ session }),
  logout: () => set({ user: null, role: null, tenant: null, tenantCategory: null, session: null }),
}));
