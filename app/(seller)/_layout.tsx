import { Stack } from 'expo-router';

export default function SellerLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="dashboard" />
      <Stack.Screen name="reports/index" />
      <Stack.Screen name="orders/index" />
    </Stack>
  );
}
