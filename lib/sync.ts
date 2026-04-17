import * as Network from 'expo-network';
import { useSyncStore } from '@/store/syncStore';
import { supabase } from './supabase';

/**
 * Basic Sync Engine
 * Handles network monitoring and placeholder sync logic
 */
export const syncManager = {
  /**
   * Start monitoring network and sync status
   */
  async start() {
    const { setSyncStatus } = useSyncStore.getState();
    
    // Initial check
    const networkState = await Network.getNetworkStateAsync();
    setSyncStatus(networkState.isConnected && networkState.isInternetReachable ? 'online' : 'offline');

    // Simple interval for monitoring (since Expo Network doesn't have a listener, 
    // usually people use NetInfo for listeners, but we'll use a 10s poll for now 
    // or just rely on manual refresh/app focus)
    setInterval(async () => {
      const state = await Network.getNetworkStateAsync();
      const status = state.isConnected && state.isInternetReachable ? 'online' : 'offline';
      if (useSyncStore.getState().status !== status) {
        setSyncStatus(status);
      }
    }, 10000);
  },

  /**
   * Manual Sync trigger
   */
  async syncNow() {
    const { status, setSyncStatus, setLastSynced, setPendingCount } = useSyncStore.getState();
    
    if (status === 'offline') {
      throw new Error('Cannot sync while offline');
    }

    setSyncStatus('syncing');
    
    try {
      // Simulate/Placeholder for actual sync logic (F-004)
      // This would push SQLite changes to Supabase and pull latest data
      console.log('🔄 Syncing with Supabase...');
      
      // Artificial delay to show "syncing" state to user
      await new Promise(resolve => setTimeout(resolve, 1500));

      setLastSynced(new Date());
      setPendingCount(0); // Placeholder
      setSyncStatus('online');
      
      return { success: true };
    } catch (error) {
      console.error('Sync failed:', error);
      setSyncStatus('error');
      throw error;
    }
  }
};
