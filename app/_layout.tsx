import { Stack } from "expo-router";
import * as Notifications from 'expo-notifications';

// Configure how notifications should be handled when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export default function RootLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
