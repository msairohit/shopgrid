import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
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
    ActivityIndicator 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '@/store/authStore';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';
import { decode } from 'base64-arraybuffer';

export default function ProfileScreen() {
    const router = useRouter();
    const { user, logout, updateUser } = useAuthStore();
    const [loading, setLoading] = useState(false);
    
    // Edit Profile State
    const [isEditModalVisible, setIsEditModalVisible] = useState(false);
    const [editName, setEditName] = useState(user?.full_name || '');
    const [editPhone, setEditPhone] = useState(user?.phone || '');
    const [avatarUri, setAvatarUri] = useState<string | null>(user?.avatar_url || null);
    const [avatarBase64, setAvatarBase64] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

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
        Alert.alert(
            "Logout",
            "Are you sure you want to logout?",
            [
                { text: "Cancel", style: "cancel" },
                { text: "Logout", style: "destructive", onPress: () => {
                    logout();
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

    const menuItems = [
        {
            title: 'My Orders',
            icon: 'receipt-outline',
            onPress: () => router.push('/(customer)/orders'),
            color: '#4F46E5'
        },
        {
            title: 'Saved Addresses',
            icon: 'location-outline',
            onPress: () => router.push('/(customer)/profile/addresses'),
            color: '#10B981'
        },
        {
            title: 'Security',
            icon: 'lock-closed-outline',
            onPress: () => {}, // Placeholder
            color: '#F59E0B'
        },
        {
            title: 'Support',
            icon: 'help-circle-outline',
            onPress: () => {}, // Placeholder
            color: '#3B82F6'
        }
    ];

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity 
                    style={styles.backBtn}
                    onPress={() => router.back()}
                >
                    <Ionicons name="chevron-back" size={24} color="#111827" />
                </TouchableOpacity>
                <View style={styles.titleContainer}>
                    <Text style={styles.headerTitle}>My Profile</Text>
                </View>
                <TouchableOpacity 
                    style={styles.editBtn}
                    onPress={() => setIsEditModalVisible(true)}
                >
                    <Feather name="edit-3" size={20} color="#4F46E5" />
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.profileSection}>
                    <View style={styles.avatarContainer}>
                        {user?.avatar_url ? (
                            <Image source={{ uri: user.avatar_url }} style={styles.avatarMain} />
                        ) : (
                            <Text style={styles.avatarText}>
                                {user?.full_name?.charAt(0) || user?.email?.charAt(0) || 'U'}
                            </Text>
                        )}
                    </View>
                    <Text style={styles.userName}>{user?.full_name || 'User'}</Text>
                    <Text style={styles.userEmail}>{user?.email}</Text>
                    {user?.phone && <Text style={styles.userPhoneDisplay}>{user.phone}</Text>}
                    
                    <TouchableOpacity 
                        style={styles.editProfileBtn}
                        onPress={() => setIsEditModalVisible(true)}
                    >
                        <Text style={styles.editProfileText}>Edit Profile</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.menuSection}>
                    {menuItems.map((item, index) => (
                        <TouchableOpacity 
                            key={index} 
                            style={styles.menuItem}
                            onPress={item.onPress}
                        >
                            <View style={[styles.iconContainer, { backgroundColor: item.color + '15' }]}>
                                <Ionicons name={item.icon as any} size={22} color={item.color} />
                            </View>
                            <Text style={styles.menuItemTitle}>{item.title}</Text>
                            <Ionicons name="chevron-forward" size={20} color="#D1D5DB" />
                        </TouchableOpacity>
                    ))}
                </View>

                <TouchableOpacity 
                    style={styles.logoutBtn}
                    onPress={handleLogout}
                >
                    <Ionicons name="log-out-outline" size={22} color="#EF4444" />
                    <Text style={styles.logoutText}>Logout</Text>
                </TouchableOpacity>

                <Text style={styles.versionText}>ShopGrid v1.0.0</Text>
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
                            <Text style={styles.modalTitle}>Edit Profile</Text>
                            <TouchableOpacity onPress={() => setIsEditModalVisible(false)}>
                                <Ionicons name="close" size={24} color="#6B7280" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.modalForm}>
                            <View style={styles.editAvatarSection}>
                                <TouchableOpacity onPress={handlePickImage} style={styles.editAvatarContainer}>
                                    {avatarUri ? (
                                        <Image source={{ uri: avatarUri }} style={styles.editAvatar} />
                                    ) : (
                                        <View style={[styles.editAvatar, styles.editAvatarPlaceholder]}>
                                            <Ionicons name="camera" size={32} color="#D1D5DB" />
                                        </View>
                                    )}
                                    <View style={styles.editBadge}>
                                        <Ionicons name="pencil" size={14} color="#FFF" />
                                    </View>
                                </TouchableOpacity>
                                <Text style={styles.editAvatarText}>Change Profile Photo</Text>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Full Name</Text>
                                <TextInput 
                                    style={styles.input}
                                    value={editName}
                                    onChangeText={setEditName}
                                    placeholder="Enter your full name"
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Phone Number</Text>
                                <TextInput 
                                    style={styles.input}
                                    value={editPhone}
                                    onChangeText={setEditPhone}
                                    placeholder="Enter your phone number"
                                    keyboardType="phone-pad"
                                />
                            </View>

                            <TouchableOpacity 
                                style={[styles.saveProfileBtn, isSaving && styles.disabledBtn]}
                                onPress={handleSaveProfile}
                                disabled={isSaving}
                            >
                                {isSaving ? (
                                    <ActivityIndicator color="#FFF" />
                                ) : (
                                    <Text style={styles.saveProfileBtnText}>Save Changes</Text>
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
    container: {
        flex: 1,
        backgroundColor: '#F9FAFB',
    },
    header: {
        height: 56,
        backgroundColor: '#FFFFFF',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
    },
    backBtn: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    titleContainer: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: -1,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#111827',
    },
    editBtn: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    scrollContent: {
        paddingBottom: 40,
    },
    profileSection: {
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        paddingVertical: 32,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    avatarContainer: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#4F46E5',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
        shadowColor: '#4F46E5',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
        overflow: 'hidden',
    },
    avatarMain: {
        width: '100%',
        height: '100%',
    },
    avatarText: {
        color: '#FFFFFF',
        fontSize: 32,
        fontWeight: '800',
    },
    userName: {
        fontSize: 20,
        fontWeight: '800',
        color: '#111827',
        marginBottom: 4,
    },
    userEmail: {
        fontSize: 14,
        color: '#6B7280',
        marginBottom: 4,
    },
    userPhoneDisplay: {
        fontSize: 14,
        color: '#6B7280',
        marginBottom: 16,
    },
    editProfileBtn: {
        paddingHorizontal: 20,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        marginTop: 4,
    },
    editProfileText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#4F46E5',
    },
    menuSection: {
        backgroundColor: '#FFFFFF',
        marginTop: 20,
        paddingHorizontal: 16,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderTopColor: '#F3F4F6',
        borderBottomColor: '#F3F4F6',
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#F9FAFB',
    },
    iconContainer: {
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    menuItemTitle: {
        flex: 1,
        fontSize: 16,
        fontWeight: '600',
        color: '#374151',
    },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 32,
        backgroundColor: '#FFFFFF',
        paddingVertical: 16,
        marginHorizontal: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#FEE2E2',
    },
    logoutText: {
        color: '#EF4444',
        fontSize: 16,
        fontWeight: '700',
        color: '#EF4444',
        marginLeft: 8,
    },
    versionText: {
        textAlign: 'center',
        color: '#9CA3AF',
        fontSize: 12,
        marginTop: 32,
    },
    // Modal
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        maxHeight: '90%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
    },
    modalForm: {
        padding: 20,
    },
    editAvatarSection: {
        alignItems: 'center',
        marginBottom: 24,
    },
    editAvatarContainer: {
        position: 'relative',
        width: 100,
        height: 100,
        borderRadius: 50,
        marginBottom: 8,
    },
    editAvatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
    },
    editAvatarPlaceholder: {
        backgroundColor: '#F3F4F6',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderStyle: 'dashed',
    },
    editBadge: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        backgroundColor: '#4F46E5',
        width: 28,
        height: 28,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#FFF',
    },
    editAvatarText: {
        fontSize: 13,
        color: '#4F46E5',
        fontWeight: '600',
    },
    inputGroup: {
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#374151',
        marginBottom: 8,
    },
    input: {
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 15,
        color: '#111827',
    },
    saveProfileBtn: {
        backgroundColor: '#4F46E5',
        borderRadius: 16,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
        marginBottom: 40,
    },
    disabledBtn: {
        opacity: 0.7,
    },
    saveProfileBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
});
