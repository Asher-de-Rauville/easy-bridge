/**
 * The Supabase project the app talks to. Both values are public by design:
 * the publishable key only allows what the database's access rules allow.
 * (Never put the secret key here.) EXPO_PUBLIC_* variables override them.
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://vuekpcqajiurpuocvzuj.supabase.co';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY || 'sb_publishable_nI10Hk0mYF5pf5S6zQatsw_W8kjq6fA';
export const serverConfigured = SUPABASE_URL.startsWith('https://') && SUPABASE_KEY.length > 20;

/** Where links in e-mails (confirm address, reset password) open. */
export const WEB_URL = 'https://asher-de-rauville.github.io/easy-bridge';
