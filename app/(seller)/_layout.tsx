import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { syncManager } from '@/lib/sync';
import { useSystemNotifications } from '@/hooks/useSystemNotifications';
import { useNotificationStore } from '@/store/notificationStore';
import { useAuthStore } from '@/store/authStore';

export default function SellerLayout() {
  const { user } = useAuthStore();
  const { fetchNotifications, subscribeToNotifications } = useNotificationStore();

  // Initialize dynamic background services
  useEffect(() => {
    syncManager.start();
  }, []);

  // Sync notifications
  useEffect(() => {
    if (user?.id) {
      fetchNotifications(user.id);
      const unsubscribe = subscribeToNotifications(user.id);
      return () => unsubscribe();
    }
  }, [user?.id]);

  // Listen for real-time notifications (Android/iOS System Notifications)
  useSystemNotifications();

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="products/medicine-form" />
      <Stack.Screen name="products/clothes-form" />
      <Stack.Screen name="products/supermarket-form" />
      <Stack.Screen name="stock/index" />
      <Stack.Screen name="notifications" />
    </Stack>
  );
}
