import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Body, Button, H2, Screen } from '@/components/ui';
import { BackHeader } from '@/components/ui/Guide';
import { Field, InputRef, Message, checkEmail, checkName, checkPassword } from '@/components/ui/Form';
import { useAccount } from '@/state/account';

export default function SignUp() {
  const { signUp, resendConfirmation } = useAccount();
  const [f, setF] = useState({ name: '', surname: '', email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const surnameRef = useRef<InputRef>(null);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);
  const set = (k: keyof typeof f) => (v: string) => { setF({ ...f, [k]: v }); if (errors[k]) setErrors({ ...errors, [k]: null }); };

  const submit = async () => {
    const e = {
      name: checkName(f.name, 'name'),
      surname: checkName(f.surname, 'surname'),
      email: checkEmail(f.email),
      password: checkPassword(f.password),
    };
    setErrors(e);
    setProblem(null);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    const email = f.email.trim().toLowerCase();
    const r = await signUp({ name: f.name.trim(), surname: f.surname.trim(), email, password: f.password });
    setBusy(false);
    if (r.ok) setSentTo(email);
    else setProblem(r.message);
  };

  if (sentTo) {
    return (
      <Screen edges={['top', 'bottom', 'left', 'right']}>
        <BackHeader title="Check your e-mail" />
        <Body>We sent a link to <Body bold>{sentTo}</Body>. Tap it to confirm your address, then come back and log in.</Body>
        <Body dim>Can’t find it? Look in your spam or junk folder.</Body>
        <Message text={info} kind="ok" />
        <Button label="Go to log in" size="lg" onPress={() => router.replace('/log-in')} />
        <Button label="Send the link again" kind="ghost" onPress={async () => { const r = await resendConfirmation(sentTo); setInfo(r.message ?? null); }} />
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} keyboardShouldPersistTaps="handled">
      <BackHeader title="Create account" />
      <View style={{ gap: 14 }}>
        <Field label="Name" value={f.name} onChangeText={set('name')} error={errors.name} autoComplete="given-name" textContentType="givenName"
          autoCapitalize="words" returnKeyType="next" onSubmitEditing={() => surnameRef.current?.focus()} />
        <Field ref={surnameRef} label="Surname" value={f.surname} onChangeText={set('surname')} error={errors.surname} autoComplete="family-name"
          textContentType="familyName" autoCapitalize="words" returnKeyType="next" onSubmitEditing={() => emailRef.current?.focus()} />
        <Field ref={emailRef} label="E-mail" value={f.email} onChangeText={set('email')} error={errors.email} autoComplete="email" textContentType="emailAddress"
          keyboardType="email-address" autoCapitalize="none" returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} />
        <Field ref={passwordRef} label="Password" password value={f.password} onChangeText={set('password')} error={errors.password}
          autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" returnKeyType="go" onSubmitEditing={submit} />
        <Body dim style={{ fontSize: 14 }}>At least 8 characters, with a letter and a number.</Body>
      </View>
      <Message text={problem} />
      <Button label={busy ? 'Creating…' : 'Create account'} size="lg" disabled={busy} onPress={submit} />
      <Button label="I already have an account" kind="ghost" onPress={() => router.replace('/log-in')} />
    </Screen>
  );
}
