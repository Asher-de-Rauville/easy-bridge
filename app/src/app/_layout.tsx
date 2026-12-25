import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { LilitaOne_400Regular } from '@expo-google-fonts/lilita-one';
import { Nunito_600SemiBold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsProvider, useSettings } from '@/state/settings';
import { AccountProvider, useAccount } from '@/state/account';
import { TablesProvider, useTables } from '@/state/tables';
import { usePush } from '@/lib/push';
import { InvitePopup } from '@/components/InvitePopup';
import { FriendsProvider } from '@/state/friends';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ LilitaOne_400Regular, Nunito_600SemiBold, Nunito_800ExtraBold });
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <AccountProvider>
        <SettingsProvider>
          <FriendsProvider>
            <StatusBar style="light" />
            <TablesProvider>
              <Routes />
            </TablesProvider>
          </FriendsProvider>
        </SettingsProvider>
      </AccountProvider>
    </SafeAreaProvider>
  );
}

/** Logged out: the welcome screens. Logged in: straight to PLAY. Stays logged in until you log out. */
function Routes() {
  const t = useTheme();
  const { ready, signedIn } = useAccount();
  const { settings } = useSettings();
  const tables = useTables();
  usePush(signedIn, settings.notifications, () => { tables.refresh(); });
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.felt2 }, animation: 'slide_from_right' }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="new-game" />
        <Stack.Screen name="game-options" />
        <Stack.Screen name="game" options={{ animation: 'fade' }} />
        <Stack.Screen name="table" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Screen name="how-to-play" />
      <Stack.Screen name="cards" />
    </Stack>
    {signedIn && <InvitePopup />}
    </>
  );
}
