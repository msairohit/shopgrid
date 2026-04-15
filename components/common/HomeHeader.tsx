import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useNotificationStore } from '@/store/notificationStore';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Dimensions, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const { width } = Dimensions.get('window');

interface HomeHeaderProps {
    title?: string;
}

export const HomeHeader: React.FC<HomeHeaderProps> = ({ title = 'ShopGrid' }) => {
    const { tenant } = useAuthStore();
    const { items } = useCartStore();
    const { items: wishlistItems } = useWishlistStore();
    const { unreadCount } = useNotificationStore();
    const router = useRouter();

    const cartItemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const wishlistCount = wishlistItems.length;

    return (
        <View style={styles.header}>
            <View style={styles.headerContent}>
                {/* Logo Area */}
                <View style={styles.sideContainer}>
                   {tenant?.logo_url && (
                        <Image
                            source={{ uri: tenant.logo_url }}
                            style={styles.logo}
                        />
                    )}
                </View>

                {/* Centered Title */}
                <View style={styles.titleContainer}>
                    <Text style={styles.shopName} numberOfLines={1}>
                        {tenant?.name || title}
                    </Text>
                    <View style={styles.titleUnderline} />
                </View>

                {/* Actions Area */}
                <View style={[styles.sideContainer, styles.actionsContainer]}>
                    <TouchableOpacity 
                        style={styles.actionBtn} 
                        onPress={() => router.push('/(customer)/notifications')}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="notifications-outline" size={26} color="#111827" />
                        {unreadCount > 0 && (
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>{unreadCount}</Text>
                            </View>
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity 
                        style={styles.actionBtn} 
                        onPress={() => router.push('/(customer)/profile')}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="person-outline" size={26} color="#111827" />
                    </TouchableOpacity>

                    <TouchableOpacity 
                        style={styles.actionBtn} 
                        onPress={() => router.push('/(customer)/wishlist')}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="heart-outline" size={26} color="#111827" />
                        {wishlistCount > 0 && (
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>{wishlistCount}</Text>
                            </View>
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity 
                        style={styles.actionBtn} 
                        onPress={() => router.push('/(customer)/cart')}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="cart-outline" size={26} color="#111827" />
                        {cartItemCount > 0 && (
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>{cartItemCount}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    header: {
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f3f4f6',
        justifyContent: 'center',
    },
    headerContent: {
        height: 56,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    sideContainer: {
        width: 135, // Increased to fit 4 actions better
        height: 40,
        justifyContent: 'center',
    },
    actionsContainer: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 8,
    },
    actionBtn: {
        position: 'relative',
        padding: 4,
    },
    badge: {
        position: 'absolute',
        top: -2,
        right: -2,
        backgroundColor: '#ef4444',
        borderRadius: 10,
        minWidth: 18,
        height: 18,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#fff',
    },
    badgeText: {
        color: '#fff',
        fontSize: 10,
        fontWeight: '800',
    },
    logo: {
        width: 32,
        height: 32,
        borderRadius: 8,
        backgroundColor: '#f3f4f6',
    },
    titleContainer: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: -1,
    },
    shopName: {
        fontSize: 18,
        fontWeight: '800',
        color: '#111827',
        letterSpacing: -0.5,
    },
    titleUnderline: {
        height: 2,
        width: 20,
        backgroundColor: '#3b82f6',
        marginTop: 2,
        borderRadius: 1,
    },
});

