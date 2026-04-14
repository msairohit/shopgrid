import { Stack } from 'expo-router';

export default function SellerLayout() {
  return (
    <Stack>
      <Stack.Screen name="dashboard" options={{ title: 'Seller Dashboard', headerShown: false }} />
      <Stack.Screen name="reports/index" options={{ title: 'Sales Reports', headerShown: false }} />
      <Stack.Screen name="orders/index" options={{ title: 'All Orders', headerShown: false }} />
    </Stack>
  );
}
