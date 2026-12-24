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

// ---- Phone numbers -------------------------------------------------------------------------------

/** Calling codes for the regions people are most likely to play from. */
const CALLING_CODES: Record<string, string> = {
  ZA: '27', NA: '264', BW: '267', ZW: '263', ZM: '260', MZ: '258', KE: '254', NG: '234', GH: '233', EG: '20',
  GB: '44', IE: '353', US: '1', CA: '1', AU: '61', NZ: '64', IN: '91', PK: '92', SG: '65', HK: '852',
  NL: '31', BE: '32', FR: '33', ES: '34', PT: '351', IT: '39', DE: '49', AT: '43', CH: '41', SE: '46',
  NO: '47', DK: '45', FI: '358', PL: '48', CZ: '420', GR: '30', TR: '90', IL: '972', AE: '971', BR: '55',
  AR: '54', MX: '52', JP: '81', CN: '86', KR: '82',
};

/** The calling code for this device's region, e.g. "+27", or "+" when unknown. */
export function deviceCallingCode(): string {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
    const region = locale.split(/[-_]/).find((part, i) => i > 0 && /^[A-Z]{2}$/.test(part));
    return region && CALLING_CODES[region] ? '+' + CALLING_CODES[region] : '+';
  } catch {
    return '+';
  }
}

/** Country code and phone number side by side. */
export const PhoneField = forwardRef<InputRef, {
  code: string; onCode: (v: string) => void; number: string; onNumber: (v: string) => void;
  error?: string | null; onSubmitEditing?: () => void; returnKeyType?: TextInputProps['returnKeyType'];
}>(function PhoneField({ code, onCode, number, onNumber, error, onSubmitEditing, returnKeyType }, ref) {
  const box = { minHeight: 52, borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.3)', borderWidth: 2,
    borderColor: error ? '#ff8a80' : 'transparent', color: '#fff', fontFamily: fonts.body, fontSize: 17, paddingHorizontal: 14 } as const;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: '#fff' }}>Phone number</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          value={code}
          onChangeText={(v) => onCode('+' + v.replace(/\D/g, '').slice(0, 4))}
          keyboardType="phone-pad"
          accessibilityLabel="Country code"
          style={[box, { width: 84, textAlign: 'center' }]}
        />
        <TextInput
          ref={ref}
          value={number}
          onChangeText={onNumber}
          placeholder="82 123 4567"
          placeholderTextColor="rgba(255,255,255,0.38)"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          accessibilityLabel="Phone number"
          accessibilityHint={error ?? undefined}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          style={[box, { flex: 1 }]}
        />
      </View>
      {error ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.body, color: '#ffb4ab', fontSize: 14 }}>{error}</Text> : null}
    </View>
  );
});

// ---- Checks, shared with the server (see engine/src/identity.ts) ----------------------------------

export { checkPhone, checkPlayerName as checkName, checkPlayerPassword as checkPassword, normalizePhone } from '@easy-bridge/engine';
