import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useNotificationStore } from '@/store/notificationStore';
import { router, Stack } from 'expo-router';
import { useEffect } from 'react';
import { useSystemNotifications } from '@/hooks/useSystemNotifications';

export default function CustomerLayout() {
    const { role, user } = useAuthStore();
    const { fetchCart } = useCartStore();
    const { fetchWishlist } = useWishlistStore();
    const { fetchNotifications, subscribeToNotifications } = useNotificationStore();

    useEffect(() => {
        // Guard: only customers can access this module
        if (role && role !== 'customer') {
            router.replace('/');
        }
    }, [role]);

    useEffect(() => {
        if (user?.id) {
            console.log('CustomerLayout: Initializing cart, wishlist and notifications for user:', user.id);
            fetchCart(user.id);
            fetchWishlist(user.id);
            fetchNotifications(user.id);
            
            const unsubscribe = subscribeToNotifications(user.id);
            return () => unsubscribe();
        }
    }, [user?.id]);

    // Listen for real-time notifications (Android/iOS System Notifications)
    useSystemNotifications();

    return (
        <Stack
            screenOptions={{
                headerShown: false,
            }}
        >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="product/[id]" />
            <Stack.Screen name="wishlist" />
            <Stack.Screen name="checkout" />
            <Stack.Screen name="orders/[id]" />
            <Stack.Screen name="orders/confirmation" />
            <Stack.Screen name="profile/addresses" />
            <Stack.Screen name="notifications" />
        </Stack>
    );
}
