/**
 * Where the Easy Bridge server lives.
 *
 * The project URL and the public ("anon" or "publishable") key are safe to put in the app:
 * every player's phone needs them, and the database rules decide what each player may do.
 * Never put the service_role / secret key here.
 *
 * While these are empty the app runs without accounts: progress is kept on the phone only.
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

export const serverConfigured = SUPABASE_URL.startsWith('https://') && SUPABASE_KEY.length > 20;

/** The web version of the app. Links in e-mails (confirm address, reset password) open here. */
export const WEB_URL = 'https://asher-de-rauville.github.io/easy-bridge';
