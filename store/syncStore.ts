import { create } from 'zustand';

export type SyncStatus = 'online' | 'offline' | 'syncing' | 'error';

interface SyncState {
  status: SyncStatus;
  pendingCount: number;
  lastSynced: Date | null;
  setSyncStatus: (status: SyncStatus) => void;
  setPendingCount: (count: number) => void;
  setLastSynced: (date: Date) => void;
}

export const useSyncStore = create<SyncState>((set) => ({
  status: 'offline', // Default state before network check
  pendingCount: 0,
  lastSynced: null,
  setSyncStatus: (status) => set({ status }),
  setPendingCount: (pendingCount) => set({ pendingCount }),
  setLastSynced: (lastSynced) => set({ lastSynced }),
}));
