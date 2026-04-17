import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Configure how notifications should be handled when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Hook to listen for new orders via Supabase Realtime and trigger local notifications.
 */
export function useOrderAlerts() {
  const { user, role, tenant } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!user || !tenant || role !== 'seller') return;

    // 1. Request permissions for notifications
    const requestPermissions = async () => {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      
      // On Android, we need to set up a notification channel
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('orders', {
          name: 'Orders',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#0284c7',
        });
      }
    };

    requestPermissions();

    // 2. Set up the notification click listener
    const responseListener = Notifications.addNotificationResponseReceivedListener(response => {
      const orderId = response.notification.request.content.data.orderId;
      if (orderId) {
        console.log('Pressed notification for order:', orderId);
        // Navigate to the order detail screen
        router.push(`/(seller)/orders/${orderId}`);
      }
    });

    // 3. Subscribe to new orders for this tenant
    const channel = supabase
      .channel('orders-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'orders',
          filter: `tenant_id=eq.${tenant.id}`
        },
        async (payload) => {
          console.log('📦 New Order detected in tenant, checking ownership...', payload.new.id);
          
          // Verify if this order belongs to the CURRENT seller
          // (i.e., does it contain any of this seller's products?)
          const { data: itemMatch, error } = await supabase
            .from('order_items')
            .select('id, products!inner(seller_id)')
            .eq('order_id', payload.new.id)
            .eq('products.seller_id', user.id)
            .limit(1)
            .maybeSingle();

          if (error) {
            console.error('Error verifying order ownership:', error);
            return;
          }

          if (!itemMatch) {
            console.log('⏭️ Order does not contain products for this seller. Skipping notification.');
            return;
          }

          console.log('✅ Order belongs to this seller! Triggering notification.');
          
          // Trigger Haptics
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          
          // Schedule a local notification
          await Notifications.scheduleNotificationAsync({
            content: {
              title: "New Order Received! 📦",
              body: `Total: ₹${payload.new.total}. Tap to view details.`,
              data: { orderId: payload.new.id },
            },
            trigger: null, // deliver immediately
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      responseListener.remove();
    };
  }, [user, tenant, role]);
}
