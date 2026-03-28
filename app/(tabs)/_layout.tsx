import 'react-native-get-random-values';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#020617',
          borderTopColor: '#1e293b', 
          borderTopWidth: 1,
        },
        tabBarActiveTintColor: '#38bdf8', 
        tabBarInactiveTintColor: '#94a3b8',
      }}
    >
      {/* CHAT TAB */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Workspace',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubbles" size={size} color={color} />
          ),
        }}
      />

      {/* PROFILE TAB */}
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />

          
          ),
        }}
      />
      <Tabs.Screen
  name="vscode"
  options={{
    title: 'Cloud Editor',
    tabBarIcon: ({ color }) => <Ionicons name="code-slash" size={24} color={color} />,
  }}
/>
    </Tabs>
  );
}