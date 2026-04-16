import { router } from 'expo-router';

/**
 * Centeralized navigation helper for product details.
 * Prevents repeating switch/if-else logic across the app.
 */
export const navigateToProduct = (productId: string, templateType?: string) => {
    if (!productId) return;

    // Map template types to their dedicated routes
    const routeMap: Record<string, string> = {
        clothes: `/(customer)/product/clothes/${productId}`,
        medicines: `/(customer)/product/medicines/${productId}`,
        supermarket: `/(customer)/product/supermarket/${productId}`,
    };

    // Fallback to medicines if type is unknown (standard implementation)
    const destination = routeMap[templateType || ''] || `/(customer)/product/medicines/${productId}`;
    
    router.push(destination as any);
};
