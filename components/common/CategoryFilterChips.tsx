import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity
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
            case 'medicines':
                return MEDICINES_CATEGORIES;
            case 'clothes':
                return CLOTHES_CATEGORIES;
            case 'supermarket':
                return SUPERMARKET_CATEGORIES;
            default:
                return [];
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
            {categories.map((category) => (
                <TouchableOpacity
                    key={category.id}
                    style={[
                        styles.chip,
                        selectedCategory === category.id && styles.chipActive,
                    ]}
                    onPress={() => onCategoryChange(category.id)}
                    activeOpacity={0.7}
                >
                    {category.icon && (
                        <MaterialCommunityIcons
                            name={category.icon}
                            size={16}
                            color={
                                selectedCategory === category.id ? '#ffffff' : '#6b7280'
                            }
                            style={styles.chipIcon}
                        />
                    )}
                    <Text
                        style={[
                            styles.chipText,
                            selectedCategory === category.id && styles.chipTextActive,
                        ]}
                    >
                        {category.name}
                    </Text>
                </TouchableOpacity>
            ))}
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        marginVertical: 12,
    },
    contentContainer: {
        paddingHorizontal: 16,
        gap: 8,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: '#f3f4f6',
        borderWidth: 1,
        borderColor: '#e5e7eb',
        gap: 6,
    },
    chipActive: {
        backgroundColor: '#3b82f6',
        borderColor: '#3b82f6',
    },
    chipIcon: {
        marginRight: 0,
    },
    chipText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#6b7280',
    },
    chipTextActive: {
        color: '#ffffff',
    },
});
