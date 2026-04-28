import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { Platform } from 'react-native';



/**
 * Hook to listen for notifications via Supabase Realtime and trigger local system notifications.
 */
export function useSystemNotifications() {
  const { user, role } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!user) return;
    console.log(`Setting up System Notifications for ${role}: ${user.id}`);

    // 1. Request permissions for notifications
    const requestPermissions = async () => {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      console.log(`Notification permission status: ${finalStatus}`);
      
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
        // Navigate based on role
        if (role === 'seller') {
          router.push(`/(seller)/orders?filter=all&id=${orderId}`);
        } else {
          router.push(`/(customer)/orders/${orderId}`);
        }
      }
      
      const productId = response.notification.request.content.data.productId;
      if (productId && role === 'customer') {
        router.push(`/(customer)/product/${productId}`);
      }
    });

    return () => {
      responseListener.remove();
    };
  }, [user, role]);
}
