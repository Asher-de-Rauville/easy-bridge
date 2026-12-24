import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Body, Button, Screen } from '@/components/ui';
import { BackHeader } from '@/components/ui/Guide';
import { Field, Message, checkEmail } from '@/components/ui/Form';
import { useAccount } from '@/state/account';

export default function ForgotPassword() {
  const { sendPasswordReset } = useAccount();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const e = checkEmail(email);
    setError(e);
    if (e) return;
    setBusy(true);
    const r = await sendPasswordReset(email.trim().toLowerCase());
    setBusy(false);
    setResult({ ok: r.ok, text: r.message ?? '' });
  };

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} keyboardShouldPersistTaps="handled">
      <BackHeader title="Forgot password" />
      <Body dim>Enter the e-mail you signed up with. We’ll send you a link to choose a new password.</Body>
      <Field label="E-mail" value={email} onChangeText={(v) => { setEmail(v); setError(null); }} error={error} autoComplete="email"
        textContentType="emailAddress" keyboardType="email-address" autoCapitalize="none" returnKeyType="send" onSubmitEditing={submit} />
      <Message text={result?.text} kind={result?.ok ? 'ok' : 'error'} />
      <Button label={busy ? 'Sending…' : 'Send the link'} size="lg" disabled={busy} onPress={submit} />
    </Screen>
  );
}
