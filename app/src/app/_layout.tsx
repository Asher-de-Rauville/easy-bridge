import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { LilitaOne_400Regular } from '@expo-google-fonts/lilita-one';
import { Nunito_600SemiBold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsProvider } from '@/state/settings';
import { ProfileProvider } from '@/state/profile';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, error] = useFonts({ LilitaOne_400Regular, Nunito_600SemiBold, Nunito_800ExtraBold });
  const t = useTheme();
  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => {});
  }, [loaded, error]);
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <ProfileProvider>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: t.felt2 },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="new-game" />
            <Stack.Screen name="game" options={{ animation: 'fade' }} />
            <Stack.Screen name="how-to-play" />
            <Stack.Screen name="cards" />
          </Stack>
        </ProfileProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
