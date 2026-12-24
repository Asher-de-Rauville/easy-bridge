/**
 * What an account is made of: a name (what friends see), a phone number (how you log in)
 * and a password. The app and the server use the same checks.
 *
 * Supabase accounts need an e-mail address, so each phone number is turned into a made-up
 * address that is never shown and never receives mail. No text messages are sent.
 */

const PLAYER_EMAIL_DOMAIN = 'players.easybridge.invalid';

/** Trim the ends and squeeze repeated spaces. */
export function tidyName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/** A sentence saying what is wrong with the name, or null if it is fine. Names need not be unique. */
export function checkPlayerName(raw: string): string | null {
  const n = tidyName(raw);
  if (!n) return 'Please enter your name.';
  if (n.length < 2) return 'Use at least 2 letters.';
  if (n.length > 40) return 'Use at most 40 characters.';
  if (!/^\p{L}[\p{L}\p{M}' .-]*$/u.test(n)) return 'Please use letters only (spaces, hyphens and apostrophes are fine).';
  return null;
}

/** A sentence saying what is wrong with the password, or null if it is fine. */
export function checkPlayerPassword(v: string): string | null {
  if (v.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(v) || !/[0-9]/.test(v)) return 'Use at least one letter and one number.';
  if (v.length > 72) return 'Use at most 72 characters.';
  return null;
}

/**
 * A phone number in international form ("+27821234567"), or null if it can't be one.
 * `countryCode` is the calling code used when the number is typed without one, e.g. "27":
 * "082 123 4567" becomes "+27821234567". Numbers starting with + or 00 keep their own code.
 */
export function normalizePhone(raw: string, countryCode = ''): string | null {
  let s = raw.trim().replace(/[\s\-().\/]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  let digits: string;
  if (s.startsWith('+')) digits = s.slice(1);
  else {
    const cc = countryCode.replace(/\D/g, '');
    if (!cc) return null;
    digits = cc + s.replace(/^0/, '');
  }
  if (!/^[1-9][0-9]{7,14}$/.test(digits)) return null;
  return '+' + digits;
}

/** A sentence saying what is wrong with the phone number, or null if it is fine. */
export function checkPhone(raw: string, countryCode = ''): string | null {
  if (!raw.trim()) return 'Please enter your phone number.';
  if (/[^\d\s\-().\/+]/.test(raw)) return 'Use numbers only.';
  if (!normalizePhone(raw, countryCode)) {
    return countryCode.replace(/\D/g, '') ? 'That doesn’t look like a phone number.' : 'Please add your country code, e.g. +27.';
  }
  return null;
}

/** The hidden sign-in address for a phone number in international form. */
export function phoneToEmail(e164: string): string {
  return `p${e164.replace(/\D/g, '')}@${PLAYER_EMAIL_DOMAIN}`;
}
