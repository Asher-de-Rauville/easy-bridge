import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Screen } from '@/components/ui';
import { BackHeader } from '@/components/ui/Guide';
import { Field, InputRef, Message, PhoneField, checkPhone, deviceCallingCode, normalizePhone } from '@/components/ui/Form';
import { useAccount } from '@/state/account';

export default function LogIn() {
  const { signIn } = useAccount();
  const [code, setCode] = useState(deviceCallingCode);
  const [number, setNumber] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ phone?: string | null; password?: string | null }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<InputRef>(null);

  const submit = async () => {
    const e = { phone: checkPhone(number, code), password: password ? null : 'Please enter your password.' };
    setErrors(e);
    setProblem(null);
    if (e.phone || e.password) return;
    setBusy(true);
    const r = await signIn(normalizePhone(number, code)!, password);
    setBusy(false);
    // On success the app moves to the PLAY tab by itself.
    if (!r.ok) setProblem(r.message);
  };

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} keyboardShouldPersistTaps="handled">
      <BackHeader title="Log in" />
      <View style={{ gap: 14 }}>
        <PhoneField code={code} onCode={setCode} number={number} onNumber={(v) => { setNumber(v); setErrors({ ...errors, phone: null }); }}
          error={errors.phone} returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} />
        <Field ref={passwordRef} label="Password" password value={password} onChangeText={(v) => { setPassword(v); setErrors({ ...errors, password: null }); }}
          error={errors.password} autoComplete="current-password" textContentType="password" autoCapitalize="none" returnKeyType="go" onSubmitEditing={submit} />
      </View>
      <Message text={problem} />
      <Button label={busy ? 'Logging in…' : 'Log in'} size="lg" disabled={busy} onPress={submit} />
      <Button label="Forgot password?" kind="ghost" onPress={() => setForgot(!forgot)} />
      {forgot && (
        <Message kind="ok" text="Your account has no e-mail and we don’t send text messages, so a forgotten password can’t be reset. If you can’t remember it, create a new account." />
      )}
      <Button label="Create an account" kind="ghost" size="sm" onPress={() => router.replace('/sign-up')} />
    </Screen>
  );
}
