import React, { useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { WEB_URL } from '@/config';
import { router } from 'expo-router';
import { Body, Button, Screen } from '@/components/ui';
import { BackHeader } from '@/components/ui/Guide';
import { Field, InputRef, Message, PhoneField, checkName, checkPassword, checkPhone, deviceCallingCode, normalizePhone } from '@/components/ui/Form';
import { useAccount } from '@/state/account';

export default function SignUp() {
  const { signUp } = useAccount();
  const [name, setName] = useState('');
  const [code, setCode] = useState(deviceCallingCode);
  const [number, setNumber] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string | null; phone?: string | null; password?: string | null }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const phoneRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  const submit = async () => {
    const e = { name: checkName(name), phone: checkPhone(number, code), password: checkPassword(password) };
    setErrors(e);
    setProblem(null);
    if (e.name || e.phone || e.password) return;
    setBusy(true);
    const r = await signUp(name, normalizePhone(number, code)!, password);
    setBusy(false);
    // On success the app moves to the PLAY tab by itself.
    if (!r.ok) setProblem(r.message);
  };

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} keyboardShouldPersistTaps="handled">
      <BackHeader title="Create account" />
      <View style={{ gap: 14 }}>
        <Field label="Name" value={name} onChangeText={(v) => { setName(v); setErrors({ ...errors, name: null }); }} error={errors.name}
          autoComplete="name" textContentType="name" autoCapitalize="words" returnKeyType="next" onSubmitEditing={() => phoneRef.current?.focus()} />
        <Body dim style={{ fontSize: 14, marginTop: -6 }}>This is what your friends will see.</Body>
        <PhoneField ref={phoneRef} code={code} onCode={setCode} number={number} onNumber={(v) => { setNumber(v); setErrors({ ...errors, phone: null }); }}
          error={errors.phone} returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} />
        <Body dim style={{ fontSize: 14, marginTop: -6 }}>You log in with it. Only you can see it, and we never text you.</Body>
        <Field ref={passwordRef} label="Password" password value={password} onChangeText={(v) => { setPassword(v); setErrors({ ...errors, password: null }); }}
          error={errors.password} autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" returnKeyType="go" onSubmitEditing={submit} />
        <Body dim style={{ fontSize: 14, marginTop: -6 }}>
          At least 8 characters, with a letter and a number. Keep it safe: a forgotten password can’t be reset.
        </Body>
      </View>
      <Message text={problem} />
      <Button label={busy ? 'Creating…' : 'Create account'} size="lg" disabled={busy} onPress={submit} />
      <Button label="I already have an account" kind="ghost" onPress={() => router.replace('/log-in')} />
      <Body dim style={{ textAlign: 'center', fontSize: 13 }}>
        Your phone number is only for logging in: nobody else sees it.{' '}
        <Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => Linking.openURL(WEB_URL + '/privacy.html')}>Privacy policy</Text>
      </Body>
    </Screen>
  );
}
