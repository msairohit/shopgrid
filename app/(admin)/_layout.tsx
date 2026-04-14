import { Stack } from 'expo-router';

export default function AdminLayout() {
  return (
    <Stack>
      <Stack.Screen name="dashboard" options={{ title: 'Admin Dashboard', headerLargeTitle: true, headerShadowVisible: false }} />
    </Stack>
  );
}
