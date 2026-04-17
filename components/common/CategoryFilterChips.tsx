import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

interface CategoryFilter {
    id: string;
    name: string;
    icon?: string;
}

const MEDICINES_CATEGORIES: CategoryFilter[] = [
    { id: 'all', name: 'All', icon: 'star' },
    { id: 'tablet', name: 'Tablets', icon: 'pill' },
    { id: 'syrup', name: 'Syrup', icon: 'bottle-wine' },
    { id: 'injection', name: 'Injection', icon: 'needle' },
    { id: 'cream', name: 'Topical', icon: 'spa' },
];

const CLOTHES_CATEGORIES: CategoryFilter[] = [
    { id: 'all', name: 'All', icon: 'star' },
    { id: 'shirt', name: 'Shirts', icon: 'tshirt-crew' },
    { id: 'jeans', name: 'Jeans', icon: 'jeans' },
    { id: 'dress', name: 'Dresses', icon: 'dress' },
    { id: 'kurta', name: 'Kurtas', icon: 'gown' },
];

const SUPERMARKET_CATEGORIES: CategoryFilter[] = [
    { id: 'all', name: 'All', icon: 'star' },
    { id: 'dairy', name: 'Dairy', icon: 'milk-bottle' },
    { id: 'beverages', name: 'Beverages', icon: 'bottle-wine' },
    { id: 'snacks', name: 'Snacks', icon: 'food' },
    { id: 'grains', name: 'Grains', icon: 'rice' },
];

interface CategoryFilterChipsProps {
    selectedCategory: string;
    onCategoryChange: (category: string) => void;
    categoryType: 'medicines' | 'clothes' | 'supermarket';
}

export const CategoryFilterChips: React.FC<CategoryFilterChipsProps> = ({
    selectedCategory,
    onCategoryChange,
    categoryType,
}) => {
    const getCategoriesForType = (): CategoryFilter[] => {
        switch (categoryType) {
            case 'medicines': return MEDICINES_CATEGORIES;
            case 'clothes': return CLOTHES_CATEGORIES;
            case 'supermarket': return SUPERMARKET_CATEGORIES;
            default: return [];
        }
    };

    const categories = getCategoriesForType();

    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.container}
            contentContainerStyle={styles.contentContainer}
        >
            {categories.map((category) => {
                const isActive = selectedCategory === category.id;
                return (
                    <TouchableOpacity
                        key={category.id}
                        style={[
                            styles.chip,
                            isActive && styles.chipActive,
                        ]}
                        onPress={() => onCategoryChange(category.id)}
                        activeOpacity={0.8}
                    >
                        <View style={[styles.iconBox, isActive && styles.iconBoxActive]}>
                            {category.icon && (
                                <MaterialCommunityIcons
                                    name={category.icon}
                                    size={16}
                                    color={isActive ? '#3b82f6' : '#64748b'}
                                />
                            )}
                        </View>
                        <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                            {category.name}
                        </Text>
                    </TouchableOpacity>
                );
            })}
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        marginVertical: 16,
    },
    contentContainer: {
        paddingHorizontal: 20,
        gap: 12,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 6,
        paddingVertical: 6,
        paddingRight: 16,
        borderRadius: 16,
        backgroundColor: '#f8fafc',
        borderWidth: 1.5,
        borderColor: '#f1f5f9',
        gap: 8,
    },
    chipActive: {
        backgroundColor: '#eff6ff',
        borderColor: '#3b82f6',
    },
    iconBox: {
        width: 32,
        height: 32,
        borderRadius: 10,
        backgroundColor: '#ffffff',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
    },
    iconBoxActive: {
        backgroundColor: '#ffffff',
    },
    chipText: {
        fontSize: 14,
        fontWeight: '800',
        color: '#64748b',
    },
    chipTextActive: {
        color: '#1e40af',
    },
});
