import 'react-native-get-random-values';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, View } from 'react-native';

// SafeAreaInsets import kiya gaya
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function TabLayout() {
  // insets hook call kiya
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: '#38bdf8', 
        tabBarInactiveTintColor: '#64748b', 
        // Dynamic style array use kiya
        tabBarStyle: [styles.tabBar, {
          height: (Platform.OS === 'ios' ? 85 : 70) + insets.bottom,
          paddingBottom: (Platform.OS === 'ios' ? 25 : 10) + insets.bottom
        }],
        tabBarLabelStyle: styles.tabBarLabel,
        tabBarBackground: () => (
          <View style={{ flex: 1, backgroundColor: '#0f172a' }} />
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Chats',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons 
              name={focused ? "chatbubbles" : "chatbubbles-outline"} 
              size={24} 
              color={color} 
            />
          ),
        }}
      />

      <Tabs.Screen
        name="vscode"
        options={{
          title: 'Editor',
          tabBarIcon: ({ focused }) => (
            <View style={[styles.middleIconWrapper, focused && styles.middleIconActive]}>
              <Ionicons 
                name={focused ? "code-slash" : "code-slash-outline"} 
                size={22} 
                color={focused ? "#fff" : "#38bdf8"} 
              />
            </View>
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons 
              name={focused ? "person" : "person-outline"} 
              size={24} 
              color={color} 
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#0f172a',
    borderTopWidth: 1.5,
    borderTopColor: 'rgba(56, 189, 248, 0.25)', 
   
    paddingTop: 10,
    elevation: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
  },
  tabBarLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    marginTop: Platform.OS === 'android' ? 2 : 0,
  },
  middleIconWrapper: {
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
    marginBottom: Platform.OS === 'android' ? 2 : 0,
  },
  middleIconActive: {
    backgroundColor: '#38bdf8',
    borderColor: '#38bdf8',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8,
  }
});