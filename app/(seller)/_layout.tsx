import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { syncManager } from '@/lib/sync';
import { useOrderAlerts } from '@/hooks/useOrderAlerts';

export default function SellerLayout() {
  // Initialize dynamic background services
  useEffect(() => {
    syncManager.start();
  }, []);

  // Listen for real-time order alerts
  useOrderAlerts();

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="products/medicine-form" />
      <Stack.Screen name="products/clothes-form" />
      <Stack.Screen name="products/supermarket-form" />
      <Stack.Screen name="stock/index" />
    </Stack>
  );
}
