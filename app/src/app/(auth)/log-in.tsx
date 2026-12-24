import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Screen } from '@/components/ui';
import { BackHeader } from '@/components/ui/Guide';
import { Field, InputRef, Message, checkEmail } from '@/components/ui/Form';
import { useAccount } from '@/state/account';

export default function LogIn() {
  const { signIn, resendConfirmation } = useAccount();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [problem, setProblem] = useState<{ text: string; unconfirmed?: boolean } | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<InputRef>(null);

  const submit = async () => {
    const e = { email: checkEmail(email), password: password ? null : 'Please enter your password.' };
    setErrors(e);
    setProblem(null);
    setInfo(null);
    if (e.email || e.password) return;
    setBusy(true);
    const r = await signIn(email.trim().toLowerCase(), password);
    setBusy(false);
    // On success the app moves to the PLAY tab by itself.
    if (!r.ok) setProblem({ text: r.message, unconfirmed: r.code === 'unconfirmed' });
  };

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} keyboardShouldPersistTaps="handled">
      <BackHeader title="Log in" />
      <View style={{ gap: 14 }}>
        <Field label="E-mail" value={email} onChangeText={(v) => { setEmail(v); setErrors({ ...errors, email: null }); }} error={errors.email}
          autoComplete="email" textContentType="emailAddress" keyboardType="email-address" autoCapitalize="none" returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()} />
        <Field ref={passwordRef} label="Password" password value={password} onChangeText={(v) => { setPassword(v); setErrors({ ...errors, password: null }); }}
          error={errors.password} autoComplete="current-password" textContentType="password" autoCapitalize="none" returnKeyType="go" onSubmitEditing={submit} />
      </View>
      <Message text={problem?.text} />
      {problem?.unconfirmed && (
        <Button label="Send the confirmation link again" kind="ghost" onPress={async () => {
          const r = await resendConfirmation(email.trim().toLowerCase());
          setInfo(r.message ?? null);
        }} />
      )}
      <Message text={info} kind="ok" />
      <Button label={busy ? 'Logging in…' : 'Log in'} size="lg" disabled={busy} onPress={submit} />
      <Button label="Forgot password?" kind="ghost" onPress={() => router.push({ pathname: '/forgot-password', params: { email } })} />
      <Button label="Create an account" kind="ghost" size="sm" onPress={() => router.replace('/sign-up')} />
    </Screen>
  );
}
