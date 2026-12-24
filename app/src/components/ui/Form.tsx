import React, { forwardRef, useState } from 'react';
import { Pressable, Text, TextInput, TextInputProps, View } from 'react-native';
import { fonts, radius, useTheme } from '@/theme';

/** A labelled text box with an error message under it. Passwords get a Show/Hide button. */
/** What a ref to a Field points at. */
export type InputRef = React.ComponentRef<typeof TextInput>;

export const Field = forwardRef<InputRef, TextInputProps & { label: string; error?: string | null; password?: boolean }>(
  function Field({ label, error, password, style, ...props }, ref) {
    const t = useTheme();
    const [hidden, setHidden] = useState(true);
    return (
      <View style={{ gap: 6 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: '#fff' }}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.3)',
          borderWidth: 2, borderColor: error ? '#ff8a80' : 'transparent' }}>
          <TextInput
            ref={ref}
            accessibilityLabel={label}
            accessibilityHint={error ?? undefined}
            placeholderTextColor="rgba(255,255,255,0.38)"
            secureTextEntry={password && hidden}
            autoCorrect={false}
            style={[{ flex: 1, minHeight: 52, paddingHorizontal: 16, color: '#fff', fontFamily: fonts.body, fontSize: 17 }, style]}
            {...props}
          />
          {password && (
            <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'} onPress={() => setHidden(!hidden)}
              style={{ paddingHorizontal: 14, minHeight: 52, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, color: t.gold, fontSize: 14 }}>{hidden ? 'Show' : 'Hide'}</Text>
            </Pressable>
          )}
        </View>
        {error ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.body, color: '#ffb4ab', fontSize: 14 }}>{error}</Text> : null}
      </View>
    );
  },
);

/** A box for a message after an action: green for success, red for a problem. */
export function Message({ text, kind = 'error' }: { text: string | null | undefined; kind?: 'error' | 'ok' }) {
  if (!text) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ borderRadius: radius.md, padding: 14, backgroundColor: kind === 'ok' ? 'rgba(155,231,168,0.18)' : 'rgba(255,138,128,0.18)',
      borderWidth: 1, borderColor: kind === 'ok' ? '#9be7a8' : '#ff8a80' }}>
      <Text style={{ fontFamily: fonts.body, color: '#fff', fontSize: 15, lineHeight: 21 }}>{text}</Text>
    </View>
  );
}

// ---- Checks, shared by sign-up and the account screens -------------------------------------------

const NAME = /^[\p{L}][\p{L}\p{M}' .-]*$/u;

export function checkName(v: string, what: 'name' | 'surname'): string | null {
  const s = v.trim();
  if (!s) return what === 'name' ? 'Please enter your name.' : 'Please enter your surname.';
  if (s.length > 40) return 'That is too long (40 letters at most).';
  if (!NAME.test(s)) return 'Please use letters only (spaces, hyphens and apostrophes are fine).';
  return null;
}

export function checkEmail(v: string): string | null {
  const s = v.trim();
  if (!s) return 'Please enter your e-mail.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return 'That doesn’t look like an e-mail address.';
  return null;
}

export function checkPassword(v: string): string | null {
  if (v.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(v) || !/[0-9]/.test(v)) return 'Use at least one letter and one number.';
  if (v.length > 72) return 'That is too long (72 characters at most).';
  return null;
}
