import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useNotificationStore } from '@/store/notificationStore';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { FadeInUp } from 'react-native-reanimated';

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
        <Animated.View entering={FadeInUp.duration(600)} style={styles.header}>
            <View style={styles.headerContent}>
                {/* Logo & Shop Info */}
                <TouchableOpacity 
                    style={styles.logoSlot} 
                    onPress={() => router.push('/(customer)/profile')}
                    activeOpacity={0.7}
                >
                    <View style={styles.logoWrapper}>
                        {tenant?.logo_url ? (
                            <Image
                                source={{ uri: tenant.logo_url }}
                                style={styles.logo}
                                contentFit="cover"
                                transition={300}
                            />
                        ) : (
                            <View style={[styles.logo, styles.logoPlaceholder]}>
                                <Ionicons name="storefront" size={20} color="#3b82f6" />
                            </View>
                        )}
                    </View>
                    <View style={styles.textStack}>
                        <Text style={styles.welcomeText}>Welcome to</Text>
                        <Text style={styles.shopName} numberOfLines={1}>
                            {tenant?.name || title}
                        </Text>
                    </View>
                </TouchableOpacity>

                {/* Actions */}
                <View style={styles.actions}>
                    <HeaderAction 
                        icon="heart-outline" 
                        count={wishlistCount} 
                        onPress={() => router.push('/(customer)/wishlist')} 
                    />
                    <HeaderAction 
                        icon="notifications-outline" 
                        count={unreadCount} 
                        onPress={() => router.push('/(customer)/notifications')} 
                    />
                    <HeaderAction 
                        icon="cart-outline" 
                        highlight 
                        count={cartItemCount} 
                        onPress={() => router.push('/(customer)/cart')} 
                    />
                </View>
            </View>
        </Animated.View>
    );
};

interface HeaderActionProps {
    icon: any;
    count: number;
    onPress: () => void;
    highlight?: boolean;
}

const HeaderAction: React.FC<HeaderActionProps> = ({ icon, count, onPress, highlight }) => (
    <TouchableOpacity 
        style={[styles.actionBtn, highlight && styles.actionBtnHighlight]} 
        onPress={onPress}
        activeOpacity={0.7}
    >
        <Ionicons name={icon} size={22} color={highlight ? "#3b82f6" : "#1e293b"} />
        {count > 0 && (
            <View style={[styles.badge, highlight && styles.badgeHighlight]}>
                <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
            </View>
        )}
    </TouchableOpacity>
);

const styles = StyleSheet.create({
    header: {
        backgroundColor: '#ffffff',
        paddingBottom: 8,
    },
    headerContent: {
        height: 72,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    logoSlot: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    logoWrapper: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: '#f8fafc',
        padding: 2,
        borderWidth: 1,
        borderColor: '#f1f5f9',
    },
    logo: {
        width: '100%',
        height: '100%',
        borderRadius: 12,
    },
    logoPlaceholder: {
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#eff6ff',
    },
    textStack: {
        justifyContent: 'center',
    },
    welcomeText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b',
        marginBottom: 1,
    },
    shopName: {
        fontSize: 18,
        fontWeight: '900',
        color: '#0f172a',
        letterSpacing: -0.5,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    actionBtn: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: '#f8fafc',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#f1f5f9',
    },
    actionBtnHighlight: {
        backgroundColor: '#eff6ff',
        borderColor: '#dbeafe',
    },
    badge: {
        position: 'absolute',
        top: -4,
        right: -4,
        backgroundColor: '#0f172a',
        borderRadius: 10,
        minWidth: 18,
        height: 18,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#fff',
    },
    badgeHighlight: {
        backgroundColor: '#3b82f6',
    },
    badgeText: {
        color: '#fff',
        fontSize: 9,
        fontWeight: '900',
    },
});
