import React, { useState } from 'react';
import { router } from 'expo-router';
import { Body, Button, Screen } from '@/components/ui';
import { BackHeader } from '@/components/ui/Guide';
import { Field, Message, checkPassword } from '@/components/ui/Form';
import { useAccount } from '@/state/account';

/** Opened from the "choose a new password" e-mail. The link signs you in for this one purpose. */
export default function ResetPassword() {
  const { session, setNewPassword } = useAccount();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const e = checkPassword(password);
    setError(e);
    if (e) return;
    setBusy(true);
    const r = await setNewPassword(password);
    setBusy(false);
    setResult({ ok: r.ok, text: r.message ?? '' });
  };

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} keyboardShouldPersistTaps="handled">
      <BackHeader title="New password" />
      {!session ? (
        <>
          <Body>This page works from the link in your “reset password” e-mail. Open that link again, or ask for a new one.</Body>
          <Button label="Ask for a new link" onPress={() => router.replace('/forgot-password')} />
        </>
      ) : result?.ok ? (
        <>
          <Message text={result.text} kind="ok" />
          <Button label="Start playing" size="lg" onPress={() => router.replace('/')} />
        </>
      ) : (
        <>
          <Body dim>Choose a new password for {session.user.email}.</Body>
          <Field label="New password" password value={password} onChangeText={(v) => { setPassword(v); setError(null); }} error={error}
            autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" returnKeyType="done" onSubmitEditing={submit} />
          <Body dim style={{ fontSize: 14 }}>At least 8 characters, with a letter and a number.</Body>
          <Message text={result?.text} />
          <Button label={busy ? 'Saving…' : 'Save new password'} size="lg" disabled={busy} onPress={submit} />
        </>
      )}
    </Screen>
  );
}
