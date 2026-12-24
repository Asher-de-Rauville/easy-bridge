import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL, WEB_URL, serverConfigured } from '@/config';

/** The Supabase client, or null while the server is not set up. Keeps you logged in between launches. */
export const supabase: SupabaseClient | null = serverConfigured
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        // The web version picks up the sign-in from links in e-mails (confirm address, reset password).
        detectSessionInUrl: Platform.OS === 'web',
      },
    })
  : null;

// Refresh the session only while the app is in the foreground.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Where links in e-mails should land: this web page when on the web, otherwise the published web version. */
export function linkBase(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const { origin, pathname } = window.location;
    const base = pathname.startsWith('/easy-bridge') ? '/easy-bridge' : '';
    return origin + base;
  }
  return WEB_URL;
}
