import React from 'react';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FriendsIcon, PlayIcon, YouIcon } from '@/components/ui/icons';
import { fonts, useTheme } from '@/theme';

export default function TabsLayout() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.gold,
        tabBarInactiveTintColor: 'rgba(255,255,255,0.65)',
        tabBarStyle: { backgroundColor: '#06231a', borderTopColor: 'rgba(255,255,255,0.08)', height: 64 + insets.bottom, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1 },
        sceneStyle: { backgroundColor: t.felt2 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'PLAY', tabBarAccessibilityLabel: 'Play', tabBarIcon: ({ color }) => <PlayIcon color={String(color)} /> }} />
      <Tabs.Screen name="friends" options={{ title: 'FRIENDS', tabBarAccessibilityLabel: 'Friends', tabBarIcon: ({ color }) => <FriendsIcon color={String(color)} /> }} />
      <Tabs.Screen name="you" options={{ title: 'YOU', tabBarAccessibilityLabel: 'You', tabBarIcon: ({ color }) => <YouIcon color={String(color)} /> }} />
    </Tabs>
  );
}
