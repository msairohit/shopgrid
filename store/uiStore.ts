import { create } from 'zustand';

export interface Toast {
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface ModalState {
  isOpen: boolean;
  content: React.ReactNode | null;
}

interface UIState {
  loading: boolean;
  toast: Toast | null;
  modal: ModalState;
  setLoading: (loading: boolean) => void;
  showToast: (message: string, type?: Toast['type']) => void;
  hideToast: () => void;
  showModal: (content: React.ReactNode) => void;
  hideModal: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  loading: false,
  toast: null,
  modal: { isOpen: false, content: null },
  setLoading: (loading) => set({ loading }),
  showToast: (message, type = 'info') => set({ toast: { message, type } }),
  hideToast: () => set({ toast: null }),
  showModal: (content) => set({ modal: { isOpen: true, content } }),
  hideModal: () => set({ modal: { isOpen: false, content: null } }),
}));
