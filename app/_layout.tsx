import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { useEffect, useState, useRef } from 'react';
import { View, Text, ActivityIndicator, useColorScheme, StyleSheet, TouchableOpacity } from 'react-native';
import { getToken, removeToken } from '@/constants/authStorage';
import { API_URL } from '@/constants/api';

import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import NetInfo from '@react-native-community/netinfo'; 
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';


import * as SplashScreen from 'expo-splash-screen';


SplashScreen.preventAutoHideAsync();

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
  const [isReady, setIsReady] = useState(false);
  const responseListener = useRef<Notifications.Subscription | null>(null);
  
  const [isConnected, setIsConnected] = useState<boolean | null>(true);
  const [isBackendDown, setIsBackendDown] = useState<boolean>(false);

  const checkAuthAndPush = async () => {
    setIsBackendDown(false); 
    const token = await getToken();
    
    if (token) {
      try {
        const res = await fetch(`${API_URL}/user/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (res.ok) {
          setInitialRoute('(tabs)');
          registerForPushNotificationsAsync().then(pushToken => {
              if (pushToken) sendTokenToBackend(pushToken, token);
          });
        } else {
          await removeToken();
          setInitialRoute('login');
        }
      } catch (error) {
        setIsBackendDown(true);
      }
    } else {
      setInitialRoute('login');
    }
    
    setIsReady(true);
  };

  useEffect(() => {
    const unsubscribeNetInfo = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected);
    });

    checkAuthAndPush();

    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      if (data && data.chatId) {
        router.push({ pathname: '/chat-room/[id]', params: { id: data.chatId, name: data.chatName } } as any);
      }
    });

    return () => {
      unsubscribeNetInfo();
      if (responseListener.current) responseListener.current.remove();
    };
  }, []);

  useEffect(() => {
    if (!isReady || !initialRoute) return;

    const navigateAndHideSplash = async () => {
      if (initialRoute === 'login') {
         router.replace('/login');
      } else if (initialRoute === '(tabs)') {
         router.replace('/(tabs)');
      }
      

      setTimeout(async () => {
        await SplashScreen.hideAsync();
      }, 150);
    };

    navigateAndHideSplash();

  }, [isReady, initialRoute]);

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
        const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
        if (!projectId) return null;
        token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
      } catch (e) { return null; }
    }
    return token;
  }

  if (isConnected === false || isBackendDown) {
    return (
      <View style={styles.offlineContainer}>
        <View style={styles.iconBox}>
          <Ionicons name={isConnected === false ? "cloud-offline" : "server-outline"} size={60} color="#ef4444" />
        </View>
        <Text style={styles.offlineTitle}>
          {isConnected === false ? "No Internet Connection" : "Server Unreachable"}
        </Text>
        <Text style={styles.offlineSubtitle}>
          {isConnected === false 
            ? "Please check your Wi-Fi or mobile data and try again." 
            : "Cannot connect to the backend. Is your Ngrok server running?"}
        </Text>
        
        <TouchableOpacity style={styles.retryButton} onPress={checkAuthAndPush} activeOpacity={0.8}>
            <Ionicons name="refresh" size={18} color="#0f172a" style={{marginRight: 8}} />
            <Text style={styles.retryBtnText}>Tap to Retry</Text>
        </TouchableOpacity>

        {isBackendDown && (
          <TouchableOpacity 
            onPress={async () => { await removeToken(); setIsBackendDown(false); setInitialRoute('login'); }} 
            style={{marginTop: 25}}
          >
             <Text style={{color: '#94a3b8', textDecorationLine: 'underline'}}>Go to Login</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }


  if (!isReady || !initialRoute) {
    return null; 
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack initialRouteName={initialRoute} screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
          <Stack.Screen name="login" />
          <Stack.Screen name="signup" />
          <Stack.Screen name="(tabs)" />
        </Stack>
        <StatusBar style="light" backgroundColor="#020617" translucent={false} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  offlineContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#020617', padding: 30 },
  iconBox: { backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: 25, borderRadius: 100, marginBottom: 20 },
  offlineTitle: { color: '#f8fafc', fontSize: 22, fontWeight: 'bold', marginBottom: 10, textAlign: 'center' },
  offlineSubtitle: { color: '#94a3b8', fontSize: 15, textAlign: 'center', lineHeight: 22, marginBottom: 35 },
  retryButton: { flexDirection: 'row', backgroundColor: '#38bdf8', paddingVertical: 14, paddingHorizontal: 30, borderRadius: 12, alignItems: 'center', shadowColor: '#38bdf8', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 10, elevation: 6 },
  retryBtnText: { color: '#0f172a', fontWeight: '900', fontSize: 16 }
});