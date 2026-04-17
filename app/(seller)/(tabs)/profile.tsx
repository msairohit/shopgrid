import { Ionicons, Feather, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { syncManager } from '@/lib/sync';
import Constants from 'expo-constants';
import React, { useState, useEffect } from 'react';
import { 
    StyleSheet, 
    Text, 
    TouchableOpacity, 
    View, 
    ScrollView, 
    Alert, 
    Modal, 
    TextInput, 
    Image, 
    KeyboardAvoidingView, 
    Platform, 
    ActivityIndicator,
    Switch
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '@/store/authStore';
import { useSyncStore } from '@/store/syncStore';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';
import { decode } from 'base64-arraybuffer';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

export default function SellerProfileScreen() {
    const router = useRouter();
    const { user, tenant, logout, updateUser } = useAuthStore();
    const { status: syncStatus, lastSynced, pendingCount } = useSyncStore();
    
    const [loading, setLoading] = useState(false);
    
    // Edit Profile State
    const [isEditModalVisible, setIsEditModalVisible] = useState(false);
    const [editName, setEditName] = useState(user?.full_name || '');
    const [editPhone, setEditPhone] = useState(user?.phone || '');
    const [avatarUri, setAvatarUri] = useState<string | null>(user?.avatar_url || null);
    const [avatarBase64, setAvatarBase64] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Sync & Notifications State
    const [autoSync, setAutoSync] = useState(true);
    const [pushEnabled, setPushEnabled] = useState(true);
    const [orderAlerts, setOrderAlerts] = useState(true);

    useEffect(() => {
        fetchUserFullData();
    }, []);

    const fetchUserFullData = async () => {
        if (!user?.id) return;
        try {
            const { data, error } = await supabase
                .from('users')
                .select('full_name, phone, avatar_url')
                .eq('id', user.id)
                .single();
            
            if (error) throw error;
            if (data) {
                updateUser({
                    full_name: data.full_name,
                    phone: data.phone,
                    avatar_url: data.avatar_url
                });
                setEditName(data.full_name || '');
                setEditPhone(data.phone || '');
                setAvatarUri(data.avatar_url || null);
            }
        } catch (error) {
            console.error('Error fetching full user data:', error);
        }
    };

    const handleLogout = () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        Alert.alert(
            "Logout",
            "Are you sure you want to logout?",
            [
                { text: "Cancel", style: "cancel" },
                { text: "Logout", style: "destructive", onPress: async () => {
                    await logout();
                    router.replace('/(auth)/login');
                }}
            ]
        );
    };

    const handlePickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.5,
            base64: true,
        });

        if (!result.canceled && result.assets && result.assets[0].base64) {
            setAvatarUri(result.assets[0].uri);
            setAvatarBase64(result.assets[0].base64);
        }
    };

    const handleSaveProfile = async () => {
        if (!editName) {
            Alert.alert('Error', 'Full name is required');
            return;
        }

        setIsSaving(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        
        try {
            let publicAvatarUrl = avatarUri;

            // 1. Upload new image if selected
            if (avatarBase64) {
                const filePath = `avatars/${user?.id}/${Date.now()}.jpg`;
                const { data: uploadData, error: uploadError } = await supabase.storage
                    .from('product-images')
                    .upload(filePath, decode(avatarBase64), { 
                        contentType: 'image/jpeg',
                        upsert: true
                    });

                if (uploadError) throw uploadError;

                const { data: { publicUrl } } = supabase.storage
                    .from('product-images')
                    .getPublicUrl(filePath);
                
                publicAvatarUrl = publicUrl;
            }

            // 2. Update user table
            const { error: updateError } = await supabase
                .from('users')
                .update({
                    full_name: editName,
                    phone: editPhone,
                    avatar_url: publicAvatarUrl
                })
                .eq('id', user?.id);

            if (updateError) throw updateError;

            // 3. Update local store
            updateUser({
                full_name: editName,
                phone: editPhone,
                avatar_url: publicAvatarUrl || undefined
            });

            setIsEditModalVisible(false);
            setAvatarBase64(null);
            Alert.alert('Success', 'Profile updated successfully');

        } catch (error: any) {
            console.error('Error saving profile:', error);
            Alert.alert('Error', error.message || 'Could not save profile');
        } finally {
            setIsSaving(false);
        }
    };

    const handleSyncNow = async () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        try {
            await syncManager.syncNow();
        } catch (error: any) {
            Alert.alert('Sync Error', error.message || 'Could not complete sync');
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            {/* Premium Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Seller Profile</Text>
                <TouchableOpacity 
                    style={styles.headerAction}
                    onPress={() => setIsEditModalVisible(true)}
                >
                    <Feather name="edit-3" size={20} color="#0284c7" />
                </TouchableOpacity>
            </View>

            <ScrollView 
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {/* Profile Card */}
                <Animated.View entering={FadeInDown.duration(600)} style={styles.profileCard}>
                    <LinearGradient
                        colors={['#0ea5e9', '#0284c7']}
                        style={styles.profileGradient}
                    >
                        <View style={styles.profileMain}>
                            <View style={styles.avatarWrap}>
                                {user?.avatar_url ? (
                                    <Image source={{ uri: user.avatar_url }} style={styles.avatar} />
                                ) : (
                                    <View style={styles.avatarPlaceholder}>
                                        <Text style={styles.avatarInitial}>
                                            {user?.full_name?.charAt(0) || user?.email?.charAt(0) || 'S'}
                                        </Text>
                                    </View>
                                )}
                                <TouchableOpacity style={styles.editAvatarBadge} onPress={handlePickImage}>
                                    <Ionicons name="camera" size={14} color="#FFF" />
                                </TouchableOpacity>
                            </View>
                            <View style={styles.profileMeta}>
                                <Text style={styles.userName}>{user?.full_name || 'Seller Admin'}</Text>
                                <Text style={styles.userRoleText}>Authorized Dealer</Text>
                                <View style={styles.emailBadge}>
                                    <Text style={styles.userEmail}>{user?.email}</Text>
                                </View>
                            </View>
                        </View>
                    </LinearGradient>
                </Animated.View>

                {/* Business Info Section */}
                <Text style={styles.sectionTitle}>Business Identification</Text>
                <View style={styles.infoGrid}>
                    <View style={styles.infoCard}>
                        <View style={styles.infoIconWrap}>
                            <Ionicons name="business" size={20} color="#0284c7" />
                        </View>
                        <View>
                            <Text style={styles.infoLabel}>Shop Name</Text>
                            <Text style={styles.infoValue}>{tenant?.name || 'ShopGrid'}</Text>
                        </View>
                    </View>
                    <View style={styles.infoCard}>
                        <View style={styles.infoIconWrap}>
                            <Ionicons name="pricetag" size={20} color="#8b5cf6" />
                        </View>
                        <View>
                            <Text style={styles.infoLabel}>Category</Text>
                            <Text style={styles.infoValue}>{tenant?.category_type?.toUpperCase() || 'GENERAL'}</Text>
                        </View>
                    </View>
                </View>

                {/* Sync & Performance */}
                <Text style={styles.sectionTitle}>Sync & Offline Performance</Text>
                <View style={styles.whiteCard}>
                    <View style={styles.settingRow}>
                        <View style={styles.settingLead}>
                            <View style={[styles.miniIcon, { backgroundColor: '#f0f9ff' }]}>
                                <Ionicons name="cloud-upload" size={18} color="#0284c7" />
                            </View>
                            <View>
                                <Text style={styles.settingLabel}>Auto-sync Database</Text>
                                <Text style={styles.settingDesc}>Sync changes in background</Text>
                            </View>
                        </View>
                        <Switch 
                            value={autoSync} 
                            onValueChange={setAutoSync}
                            trackColor={{ false: '#e2e8f0', true: '#bae6fd' }}
                            thumbColor={autoSync ? '#0284c7' : '#f1f5f9'}
                        />
                    </View>
                    
                    <View style={styles.divider} />

                    <View style={styles.syncStatusArea}>
                        <View style={styles.syncStats}>
                            <View style={styles.syncStatNode}>
                                <Text style={styles.syncStatLabel}>Status</Text>
                                <View style={styles.statusBadge}>
                                    <View style={[styles.statusDot, { backgroundColor: syncStatus === 'online' ? '#10b981' : '#f59e0b' }]} />
                                    <Text style={styles.statusText}>{syncStatus.toUpperCase()}</Text>
                                </View>
                            </View>
                            <View style={styles.syncStatNode}>
                                <Text style={styles.syncStatLabel}>Pending</Text>
                                <Text style={styles.syncStatVal}>{pendingCount}</Text>
                            </View>
                            <View style={styles.syncStatNode}>
                                <Text style={styles.syncStatLabel}>Last Sync</Text>
                                <Text style={styles.syncStatVal}>{lastSynced ? new Date(lastSynced).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Never'}</Text>
                            </View>
                        </View>
                        <TouchableOpacity style={styles.syncBtn} onPress={handleSyncNow}>
                            <Ionicons name="sync" size={16} color="#0284c7" />
                            <Text style={styles.syncBtnText}>Sync Now</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Notification Preferences */}
                <Text style={styles.sectionTitle}>Security & Notifications</Text>
                <View style={styles.whiteCard}>
                    <View style={styles.settingRow}>
                        <View style={styles.settingLead}>
                            <View style={[styles.miniIcon, { backgroundColor: '#fef2f2' }]}>
                                <Ionicons name="notifications" size={18} color="#ef4444" />
                            </View>
                            <View>
                                <Text style={styles.settingLabel}>Order Alerts</Text>
                                <Text style={styles.settingDesc}>Get notified for new orders</Text>
                            </View>
                        </View>
                        <Switch 
                            value={orderAlerts} 
                            onValueChange={setOrderAlerts}
                            trackColor={{ false: '#e2e8f0', true: '#fecaca' }}
                            thumbColor={orderAlerts ? '#ef4444' : '#f1f5f9'}
                        />
                    </View>
                    
                    <View style={styles.divider} />

                    <TouchableOpacity style={styles.settingRow} onPress={() => Alert.alert('Security', 'Security settings are managed by your organization admin.')}>
                        <View style={styles.settingLead}>
                            <View style={[styles.miniIcon, { backgroundColor: '#fdf4ff' }]}>
                                <Ionicons name="lock-closed" size={18} color="#a855f7" />
                            </View>
                            <View>
                                <Text style={styles.settingLabel}>Change Password</Text>
                                <Text style={styles.settingDesc}>Update account credentials</Text>
                            </View>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color="#cbd5e1" />
                    </TouchableOpacity>
                </View>

                {/* Account Actions */}
                <View style={styles.actionArea}>
                    <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                        <Ionicons name="log-out-outline" size={22} color="#ef4444" />
                        <Text style={styles.logoutText}>Log Out Account</Text>
                    </TouchableOpacity>
                    <Text style={styles.appVersion}>ShopGrid Seller v{Constants.expoConfig?.version || '1.0.0'} (Premium Tier)</Text>
                </View>

                <View style={{ height: 40 }} />
            </ScrollView>

            {/* Edit Profile Modal */}
            <Modal
                visible={isEditModalVisible}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setIsEditModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <KeyboardAvoidingView 
                        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                        style={styles.modalContent}
                    >
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Edit Seller Profile</Text>
                            <TouchableOpacity onPress={() => setIsEditModalVisible(false)}>
                                <Ionicons name="close" size={24} color="#64748b" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.modalForm}>
                            <View style={styles.editAvatarSection}>
                                <TouchableOpacity onPress={handlePickImage} style={styles.editAvatarContainer}>
                                    {avatarUri ? (
                                        <Image source={{ uri: avatarUri }} style={styles.editAvatar} />
                                    ) : (
                                        <View style={[styles.editAvatar, styles.editAvatarPlaceholder]}>
                                            <Ionicons name="camera" size={32} color="#cbd5e1" />
                                        </View>
                                    )}
                                    <View style={styles.editBadge}>
                                        <Ionicons name="pencil" size={14} color="#FFF" />
                                    </View>
                                </TouchableOpacity>
                                <Text style={styles.editAvatarText}>Update Profile Photo</Text>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Full Name</Text>
                                <TextInput 
                                    style={styles.input}
                                    value={editName}
                                    onChangeText={setEditName}
                                    placeholder="Enter full name"
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Email Address (Protected)</Text>
                                <TextInput 
                                    style={[styles.input, styles.disabledInput]}
                                    value={user?.email || ''}
                                    editable={false}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Contact Phone (Protected)</Text>
                                <TextInput 
                                    style={[styles.input, styles.disabledInput]}
                                    value={editPhone}
                                    editable={false}
                                />
                                <Text style={styles.inputHint}>Contact admin to change phone number</Text>
                            </View>

                            <TouchableOpacity 
                                style={[styles.saveProfileBtn, isSaving && styles.disabledBtn]}
                                onPress={handleSaveProfile}
                                disabled={isSaving}
                            >
                                {isSaving ? (
                                    <ActivityIndicator color="#FFF" />
                                ) : (
                                    <Text style={styles.saveProfileBtnText}>Apply Changes</Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </KeyboardAvoidingView>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8fafc' },
    header: {
        height: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 20, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#f1f5f9'
    },
    headerTitle: { fontSize: 18, fontWeight: '900', color: '#0f172a' },
    headerAction: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#f0f9ff', justifyContent: 'center', alignItems: 'center' },
    scrollContent: { padding: 20 },
    
    // Profile Card
    profileCard: { borderRadius: 32, overflow: 'hidden', marginBottom: 32, elevation: 8, shadowColor: '#0284c7', shadowOpacity: 0.2, shadowRadius: 15, shadowOffset: { width: 0, height: 8 } },
    profileGradient: { padding: 24 },
    profileMain: { flexDirection: 'row', alignItems: 'center', gap: 20 },
    avatarWrap: { position: 'relative' },
    avatar: { width: 84, height: 84, borderRadius: 42, borderWidth: 3, borderColor: 'rgba(255,255,255,0.3)' },
    avatarPlaceholder: { width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: 'rgba(255,255,255,0.3)' },
    avatarInitial: { fontSize: 32, fontWeight: '900', color: '#FFF' },
    editAvatarBadge: { position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: '#0ea5e9', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#FFF' },
    profileMeta: { flex: 1 },
    userName: { fontSize: 22, fontWeight: '900', color: '#FFF', marginBottom: 2 },
    userRoleText: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.7)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
    emailBadge: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
    userEmail: { fontSize: 13, color: '#FFF', fontWeight: '600' },

    // Sections
    sectionTitle: { fontSize: 13, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 16, marginTop: 12 },
    
    // Info Grid
    infoGrid: { flexDirection: 'row', gap: 12, marginBottom: 32 },
    infoCard: { flex: 1, backgroundColor: '#FFF', padding: 16, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 3, borderBottomColor: '#f1f5f9' },
    infoIconWrap: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#f8fafc', justifyContent: 'center', alignItems: 'center' },
    infoLabel: { fontSize: 11, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase' },
    infoValue: { fontSize: 15, fontWeight: '900', color: '#1e293b' },

    // White Cards
    whiteCard: { backgroundColor: '#FFF', borderRadius: 24, paddingVertical: 8, marginBottom: 32, borderBottomWidth: 3, borderBottomColor: '#f1f5f9' },
    settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
    settingLead: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    miniIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    settingLabel: { fontSize: 15, fontWeight: '800', color: '#1e293b' },
    settingDesc: { fontSize: 12, color: '#64748b', fontWeight: '600' },
    divider: { height: 1, backgroundColor: '#f1f5f9', marginHorizontal: 16 },

    // Sync Area
    syncStatusArea: { padding: 16, backgroundColor: '#f8fafc', margin: 12, borderRadius: 16, gap: 16 },
    syncStats: { flexDirection: 'row', justifyContent: 'space-between' },
    syncStatNode: { alignItems: 'flex-start' },
    syncStatLabel: { fontSize: 10, fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 4 },
    syncStatVal: { fontSize: 14, fontWeight: '900', color: '#475569' },
    statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFF', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#e2e8f0' },
    statusDot: { width: 6, height: 6, borderRadius: 3 },
    statusText: { fontSize: 10, fontWeight: '900', color: '#475569' },
    syncBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#FFF', paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#bae6fd' },
    syncBtnText: { fontSize: 13, fontWeight: '800', color: '#0284c7' },

    // Account Actions
    actionArea: { paddingVertical: 20, alignItems: 'center' },
    logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#fef2f2', paddingVertical: 16, paddingHorizontal: 40, borderRadius: 20, borderWidth: 1, borderColor: '#fee2e2' },
    logoutText: { fontSize: 16, fontWeight: '900', color: '#ef4444' },
    appVersion: { fontSize: 11, color: '#94a3b8', fontWeight: '700', marginTop: 24 },

    // Modal
    modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end' },
    modalContent: { backgroundColor: '#FFF', borderTopLeftRadius: 32, borderTopRightRadius: 32, height: '85%' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 24, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
    modalTitle: { fontSize: 20, fontWeight: '900', color: '#0f172a' },
    modalForm: { padding: 24 },
    editAvatarSection: { alignItems: 'center', marginBottom: 32 },
    editAvatarContainer: { position: 'relative', width: 110, height: 110 },
    editAvatar: { width: 110, height: 110, borderRadius: 55 },
    editAvatarPlaceholder: { backgroundColor: '#f8fafc', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#e2e8f0', borderStyle: 'dashed' },
    editBadge: { position: 'absolute', bottom: 4, right: 4, backgroundColor: '#0284c7', width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#FFF' },
    editAvatarText: { fontSize: 14, color: '#0284c7', fontWeight: '800', marginTop: 12 },
    inputGroup: { marginBottom: 24 },
    label: { fontSize: 13, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: 8, marginLeft: 4 },
    input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, padding: 18, fontSize: 16, color: '#0f172a', fontWeight: '600' },
    disabledInput: { backgroundColor: '#f1f5f9', color: '#64748b' },
    inputHint: { fontSize: 11, color: '#94a3b8', fontWeight: '600', marginTop: 4, marginLeft: 4 },
    saveProfileBtn: { backgroundColor: '#0284c7', borderRadius: 20, paddingVertical: 18, alignItems: 'center', marginTop: 12, shadowColor: '#0284c7', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
    saveProfileBtnText: { color: '#FFF', fontSize: 17, fontWeight: '900' },
    disabledBtn: { opacity: 0.6 }
});
