import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  data: any;
  read: boolean;
  created_at: string;
}

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  fetchNotifications: (userId: string) => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: (userId: string) => Promise<void>;
  deleteNotification: (notificationId: string) => Promise<void>;
  subscribeToNotifications: (userId: string) => () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  loading: false,

  fetchNotifications: async (userId: string) => {
    if (!userId) return;
    set({ loading: true });

    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const unreadCount = data?.filter(n => !n.read).length || 0;
      set({ notifications: data || [], unreadCount, loading: false });
    } catch (error) {
      console.error('Error fetching notifications:', error);
      set({ loading: false });
    }
  },

  markAsRead: async (notificationId: string) => {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('id', notificationId);

      if (error) throw error;

      set(state => {
        const updatedNotifications = state.notifications.map(n => 
          n.id === notificationId ? { ...n, read: true } : n
        );
        const unreadCount = updatedNotifications.filter(n => !n.read).length;
        return { notifications: updatedNotifications, unreadCount };
      });
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  },

  markAllAsRead: async (userId: string) => {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', userId)
        .eq('read', false);

      if (error) throw error;

      set(state => ({
        notifications: state.notifications.map(n => ({ ...n, read: true })),
        unreadCount: 0
      }));
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  },

  deleteNotification: async (notificationId: string) => {
    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('id', notificationId);

      if (error) throw error;

      set(state => {
        const updatedNotifications = state.notifications.filter(n => n.id !== notificationId);
        const unreadCount = updatedNotifications.filter(n => !n.read).length;
        return { notifications: updatedNotifications, unreadCount };
      });
    } catch (error) {
      console.error('Error deleting notification:', error);
    }
  },

  subscribeToNotifications: (userId: string) => {
    if (!userId) return () => {};
    
    const channel = supabase
      .channel(`user-notifications-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`
        },
        (payload) => {
          const newNotification = payload.new as Notification;
          set(state => {
            // Avoid duplicates
            if (state.notifications.some(n => n.id === newNotification.id)) return state;
            
            const updatedNotifications = [newNotification, ...state.notifications];
            const unreadCount = updatedNotifications.filter(n => !n.read).length;

            // Trigger System Notification
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Notifications.scheduleNotificationAsync({
              content: {
                title: newNotification.title,
                body: newNotification.body,
                data: { 
                  orderId: newNotification.data?.order_id,
                  productId: newNotification.data?.product_id,
                  notificationId: newNotification.id 
                },
                ...(Platform.OS === 'android' ? { channelId: 'orders' } : {}),
              },
              trigger: null,
            }).catch(err => console.error('Error scheduling notification from store:', err));

            return { notifications: updatedNotifications, unreadCount };
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`
        },
        (payload) => {
          const updatedNotification = payload.new as Notification;
          set(state => {
            const updatedNotifications = state.notifications.map(n => 
              n.id === updatedNotification.id ? updatedNotification : n
            );
            const unreadCount = updatedNotifications.filter(n => !n.read).length;
            return { notifications: updatedNotifications, unreadCount };
          });
        }
      )
      .subscribe((status) => {
        console.log('Notification subscription status:', status);
      });

    return () => {
      console.log('Unsubscribing from notifications');
      supabase.removeChannel(channel);
    };
  }
}));
