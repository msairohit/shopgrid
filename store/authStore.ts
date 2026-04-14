import { create } from 'zustand';
import { Session } from '@supabase/supabase-js';

// Base types matching your schema
interface User {
  id: string;
  email: string;
  full_name?: string;
}

type Role = 'admin' | 'seller' | 'customer' | null;

interface AuthState {
  user: User | null;
  role: Role;
  tenant: string | null;
  tenantCategory: string | null;
  session: Session | null;
  setUser: (user: User | null, role?: Role, tenant?: string | null, tenantCategory?: string | null) => void;
  setSession: (session: Session | null) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  role: null,
  tenant: null,
  tenantCategory: null,
  session: null,
  setUser: (user, role = null, tenant = null, tenantCategory = null) => set({ user, role, tenant, tenantCategory }),
  setSession: (session) => set({ session }),
  logout: () => set({ user: null, role: null, tenant: null, tenantCategory: null, session: null }),
}));
