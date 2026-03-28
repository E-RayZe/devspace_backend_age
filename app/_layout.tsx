import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { useEffect, useState, useRef } from 'react';
import { View, ActivityIndicator, useColorScheme, Platform } from 'react-native';
import { getToken } from '@/constants/authStorage';
import { API_URL } from '@/constants/api';

import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants'; // 👈 Crash fix package

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [initialRoute, setInitialRoute] = useState<'login' | '(tabs)' | null>(null);
  const responseListener = useRef<Notifications.Subscription | null>(null);

  useEffect(() => {
    const checkAuthAndPush = async () => {
      const token = await getToken();
      setInitialRoute(token ? '(tabs)' : 'login');
      
      if (token) {
        registerForPushNotificationsAsync().then(pushToken => {
            if (pushToken) sendTokenToBackend(pushToken, token);
        });
      }
    };
    checkAuthAndPush();

    // Jab notification par click hoga toh specific chat room me bhejega
    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      if (data && data.chatId) {
        router.push({ pathname: '/chat-room/[id]', params: { id: data.chatId, name: data.chatName } } as any);
      }
    });

    return () => {
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  const sendTokenToBackend = async (pushToken: string, authToken: string) => {
      try {
          await fetch(`${API_URL}/user/push-token`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
              body: JSON.stringify({ token: pushToken })
          });
      } catch (e) { console.log("Push Token Backend Sync Error:", e); }
  }

  async function registerForPushNotificationsAsync() {
    let token;
    if (Device.isDevice) {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') return null;
      
      try {
        // Safe check for projectId to prevent crashes
        const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
        
        if (!projectId) {
          console.warn("⚠️ Project ID not found! Run 'eas init' in terminal to enable Push Notifications.");
          return null; 
        }

        // Generate the token
        token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
      } catch (e) {
        console.log("Push Token Error: ", e);
        return null;
      }
    } else {
      console.log("Push notifications need a physical device to generate a token.");
    }
    return token;
  }

  if (!initialRoute) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' }}>
        <ActivityIndicator size="large" color="#38bdf8" />
      </View>
    );
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack initialRouteName={initialRoute} screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />
        <Stack.Screen name="(tabs)" />
      </Stack>
      <StatusBar style="light" />
    </ThemeProvider>
  );
}