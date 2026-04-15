import { Ionicons, Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { 
    StyleSheet, 
    Text, 
    TouchableOpacity, 
    View, 
    FlatList, 
    ActivityIndicator, 
    Alert,
    Modal,
    TextInput,
    ScrollView,
    KeyboardAvoidingView,
    Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';

interface Address {
    id: string;
    name: string;
    phone: string;
    address_line1: string;
    address_line2?: string;
    city: string;
    state: string;
    pincode: string;
    is_default: boolean;
}

export default function SavedAddressesScreen() {
    const router = useRouter();
    const { user } = useAuthStore();
    const [addresses, setAddresses] = useState<Address[]>([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Form State
    const [editingId, setEditingId] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [line1, setLine1] = useState('');
    const [line2, setLine2] = useState('');
    const [city, setCity] = useState('');
    const [state, setState] = useState('');
    const [pincode, setPincode] = useState('');
    const [isDefault, setIsDefault] = useState(false);

    const fetchAddresses = async () => {
        if (!user) return;
        try {
            const { data, error } = await supabase
                .from('user_addresses')
                .select('*')
                .eq('user_id', user.id)
                .order('is_default', { ascending: false })
                .order('created_at', { ascending: false });

            if (error) throw error;
            setAddresses(data || []);
        } catch (error) {
            console.error('Error fetching addresses:', error);
            Alert.alert('Error', 'Could not load your addresses.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAddresses();
    }, [user]);

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setPhone('');
        setLine1('');
        setLine2('');
        setCity('');
        setState('');
        setPincode('');
        setIsDefault(false);
    };

    const handleAdd = () => {
        resetForm();
        setModalVisible(true);
    };

    const handleEdit = (address: Address) => {
        setEditingId(address.id);
        setName(address.name);
        setPhone(address.phone);
        setLine1(address.address_line1);
        setLine2(address.address_line2 || '');
        setCity(address.city);
        setState(address.state);
        setPincode(address.pincode);
        setIsDefault(address.is_default);
        setModalVisible(true);
    };

    const handleDelete = (id: string) => {
        Alert.alert(
            "Delete Address",
            "Are you sure you want to remove this address?",
            [
                { text: "Cancel", style: "cancel" },
                { 
                    text: "Delete", 
                    style: "destructive", 
                    onPress: async () => {
                        try {
                            const { error } = await supabase
                                .from('user_addresses')
                                .delete()
                                .eq('id', id);
                            if (error) throw error;
                            setAddresses(prev => prev.filter(a => a.id !== id));
                        } catch (error) {
                            Alert.alert('Error', 'Could not delete address.');
                        }
                    }
                }
            ]
        );
    };

    const handleSetDefault = async (id: string) => {
        try {
            // Unset all as default first
            await supabase
                .from('user_addresses')
                .update({ is_default: false })
                .eq('user_id', user?.id);

            // Set this one as default
            const { error } = await supabase
                .from('user_addresses')
                .update({ is_default: true })
                .eq('id', id);

            if (error) throw error;
            fetchAddresses();
        } catch (error) {
            Alert.alert('Error', 'Could not update default address.');
        }
    };

    const saveAddress = async () => {
        if (!name || !phone || !line1 || !city || !state || !pincode) {
            Alert.alert('Error', 'Please fill in all required fields.');
            return;
        }

        setSubmitting(true);
        try {
            const addressData = {
                user_id: user?.id,
                name,
                phone,
                address_line1: line1,
                address_line2: line2,
                city,
                state,
                pincode,
                is_default: isDefault
            };

            if (isDefault) {
                // If this is set as default, we need to unset others
                await supabase
                    .from('user_addresses')
                    .update({ is_default: false })
                    .eq('user_id', user?.id);
            }

            if (editingId) {
                const { error } = await supabase
                    .from('user_addresses')
                    .update(addressData)
                    .eq('id', editingId);
                if (error) throw error;
            } else {
                const { error } = await supabase
                    .from('user_addresses')
                    .insert(addressData);
                if (error) throw error;
            }

            setModalVisible(false);
            fetchAddresses();
        } catch (error) {
            Alert.alert('Error', 'Could not save address.');
        } finally {
            setSubmitting(false);
        }
    };

    const renderAddress = ({ item }: { item: Address }) => (
        <View style={styles.addressCard}>
            <View style={styles.addressHeader}>
                <View style={styles.addressInfo}>
                    <Text style={styles.addressName}>{item.name}</Text>
                    {item.is_default && (
                        <View style={styles.defaultBadge}>
                            <Text style={styles.defaultBadgeText}>Default</Text>
                        </View>
                    )}
                </View>
                <View style={styles.actions}>
                    <TouchableOpacity onPress={() => handleEdit(item)} style={styles.iconBtn}>
                        <Feather name="edit-2" size={18} color="#4F46E5" />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDelete(item.id)} style={[styles.iconBtn, { marginLeft: 12 }]}>
                        <Feather name="trash-2" size={18} color="#EF4444" />
                    </TouchableOpacity>
                </View>
            </View>

            <Text style={styles.addressText}>
                {item.address_line1}, {item.address_line2 ? `${item.address_line2}, ` : ''}
                {item.city}, {item.state} - {item.pincode}
            </Text>
            <Text style={styles.addressPhone}>Phone: {item.phone}</Text>

            {!item.is_default && (
                <TouchableOpacity 
                    style={styles.setDefaultBtn}
                    onPress={() => handleSetDefault(item.id)}
                >
                    <Text style={styles.setDefaultText}>Set as Default</Text>
                </TouchableOpacity>
            )}
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Ionicons name="chevron-back" size={24} color="#111827" />
                </TouchableOpacity>
                <View style={styles.titleContainer}>
                    <Text style={styles.headerTitle}>Saved Addresses</Text>
                </View>
                <View style={styles.headerSpacer} />
            </View>

            {loading ? (
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color="#4F46E5" />
                </View>
            ) : (
                <FlatList
                    data={addresses}
                    keyExtractor={item => item.id}
                    renderItem={renderAddress}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Ionicons name="location-outline" size={64} color="#D1D5DB" />
                            <Text style={styles.emptyTitle}>No addresses saved</Text>
                            <Text style={styles.emptySubtitle}>Add your first delivery address to get started.</Text>
                        </View>
                    }
                />
            )}

            <TouchableOpacity style={styles.addBtn} onPress={handleAdd}>
                <Ionicons name="add" size={28} color="#FFFFFF" />
            </TouchableOpacity>

            <Modal
                title="Address Form"
                visible={modalVisible}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <KeyboardAvoidingView 
                        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                        style={styles.modalContent}
                    >
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>{editingId ? 'Edit Address' : 'Add New Address'}</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)}>
                                <Ionicons name="close" size={24} color="#6B7280" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.formScroll}>
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Full Name *</Text>
                                <TextInput 
                                    style={styles.input}
                                    placeholder="Receiver's name"
                                    value={name}
                                    onChangeText={setName}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Phone Number *</Text>
                                <TextInput 
                                    style={styles.input}
                                    placeholder="10-digit mobile number"
                                    value={phone}
                                    onChangeText={setPhone}
                                    keyboardType="phone-pad"
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Address Line 1 *</Text>
                                <TextInput 
                                    style={styles.input}
                                    placeholder="Flat, House no., Building, Apartment"
                                    value={line1}
                                    onChangeText={setLine1}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Address Line 2</Text>
                                <TextInput 
                                    style={styles.input}
                                    placeholder="Area, Street, Sector, Village"
                                    value={line2}
                                    onChangeText={setLine2}
                                />
                            </View>

                            <View style={styles.row}>
                                <View style={[styles.inputGroup, { flex: 1, marginRight: 8 }]}>
                                    <Text style={styles.label}>City *</Text>
                                    <TextInput 
                                        style={styles.input}
                                        placeholder="City"
                                        value={city}
                                        onChangeText={setCity}
                                    />
                                </View>
                                <View style={[styles.inputGroup, { flex: 1, marginLeft: 8 }]}>
                                    <Text style={styles.label}>State *</Text>
                                    <TextInput 
                                        style={styles.input}
                                        placeholder="State"
                                        value={state}
                                        onChangeText={setState}
                                    />
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Pincode *</Text>
                                <TextInput 
                                    style={styles.input}
                                    placeholder="6-digit pincode"
                                    value={pincode}
                                    onChangeText={setPincode}
                                    keyboardType="number-pad"
                                />
                            </View>

                            <TouchableOpacity 
                                style={styles.checkboxContainer}
                                onPress={() => setIsDefault(!isDefault)}
                            >
                                <Ionicons 
                                    name={isDefault ? "checkbox" : "square-outline"} 
                                    size={24} 
                                    color={isDefault ? "#4F46E5" : "#6B7280"} 
                                />
                                <Text style={styles.checkboxLabel}>Set as default address</Text>
                            </TouchableOpacity>

                            <TouchableOpacity 
                                style={[styles.saveBtn, submitting && styles.disabledBtn]}
                                onPress={saveAddress}
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.saveBtnText}>Save Address</Text>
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
        borderBottomColor: '#F3F4F6',
    },
    backBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    titleContainer: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#111827',
    },
    headerSpacer: {
        width: 40,
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        padding: 16,
        paddingBottom: 100,
    },
    addressCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    addressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 8,
    },
    addressInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    addressName: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
    },
    defaultBadge: {
        backgroundColor: '#EEF2FF',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
        marginLeft: 8,
    },
    defaultBadgeText: {
        fontSize: 10,
        color: '#4F46E5',
        fontWeight: '700',
    },
    actions: {
        flexDirection: 'row',
    },
    iconBtn: {
        padding: 4,
    },
    addressText: {
        fontSize: 14,
        color: '#4B5563',
        lineHeight: 20,
        marginBottom: 4,
    },
    addressPhone: {
        fontSize: 14,
        color: '#6B7280',
        marginBottom: 12,
    },
    setDefaultBtn: {
        paddingVertical: 8,
        borderTopWidth: 1,
        borderTopColor: '#F9FAFB',
    },
    setDefaultText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#4F46E5',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 80,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
        marginTop: 16,
    },
    emptySubtitle: {
        fontSize: 14,
        color: '#6B7280',
        textAlign: 'center',
        marginTop: 8,
        paddingHorizontal: 40,
    },
    addBtn: {
        position: 'absolute',
        bottom: 24,
        right: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#4F46E5',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#4F46E5',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 8,
    },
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
    formScroll: {
        padding: 20,
    },
    inputGroup: {
        marginBottom: 16,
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
        paddingVertical: 12,
        fontSize: 14,
        color: '#111827',
    },
    row: {
        flexDirection: 'row',
    },
    checkboxContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 16,
    },
    checkboxLabel: {
        fontSize: 14,
        color: '#374151',
        marginLeft: 8,
    },
    saveBtn: {
        backgroundColor: '#4F46E5',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
        marginBottom: 40,
    },
    disabledBtn: {
        opacity: 0.7,
    },
    saveBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
});
