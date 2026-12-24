import React, { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { levelProgress } from '@easy-bridge/engine';
import { Body, Button, H1, H3, Panel, ProgressBar, Screen, Segmented } from '@/components/ui';
import { Field, Message, checkEmail, checkName, checkPassword } from '@/components/ui/Form';
import { Sheet } from '@/components/table/Modals';
import { PlayingCard } from '@/components/cards/PlayingCard';
import { CardBack, GameSpeed, useSettings } from '@/state/settings';
import { fullName, initialsOf, useAccount } from '@/state/account';
import { fonts, radius, useTheme } from '@/theme';
import { buzz, playSound, tap } from '@/sound/feedback';

function Row({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Body bold>{label}</Body>
        {hint && <Body dim style={{ fontSize: 14, lineHeight: 19 }}>{hint}</Body>}
      </View>
      <Switch value={value} onValueChange={(v) => { tap(); onChange(v); }} accessibilityLabel={label}
        trackColor={{ true: t.gold, false: 'rgba(255,255,255,0.25)' }} thumbColor="#fff" />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: radius.md, paddingVertical: 12 }}>
      <Text style={{ fontFamily: fonts.heading, fontSize: 26, color: t.gold }}>{value}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: t.textDim }}>{label}</Text>
    </View>
  );
}

function Detail({ label, value, action }: { label: string; value: string; action?: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: t.textDim }}>{label}</Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: '#fff' }} selectable>{value || '—'}</Text>
      </View>
      {action}
    </View>
  );
}

type Edit = null | 'name' | 'email' | 'password' | 'delete' | 'logout';

export default function You() {
  const t = useTheme();
  const { settings, update } = useSettings();
  const account = useAccount();
  const { profile } = account;
  const [edit, setEdit] = useState<Edit>(null);
  const [copied, setCopied] = useState(false);
  const p = levelProgress(profile.xp);
  const rate = profile.played ? Math.round((100 * profile.won) / profile.played) : 0;
  const volumes = [0.25, 0.5, 0.75, 1];
  const server = account.mode === 'server';

  const copyId = async () => {
    if (!profile.playerId) return;
    await Clipboard.setStringAsync(profile.playerId).catch(() => {});
    buzz('success');
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Screen keyboardShouldPersistTaps="handled">
      <H1 style={{ marginTop: 8 }}>You</H1>
      <Panel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
            style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: t.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 26, color: t.goldInk }}>{initialsOf(profile)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 24, color: '#fff' }} numberOfLines={2}>{fullName(profile) || 'Add your name'}</Text>
            <Text style={{ fontFamily: fonts.heading, fontSize: 19, color: t.gold }}>Level {p.level}</Text>
          </View>
        </View>
        <ProgressBar fraction={p.fraction} label={`Level ${p.level}: ${profile.xp - p.from} of ${p.to - p.from} XP to the next level`} />
        <Body dim style={{ fontSize: 14 }}>{profile.xp} XP · {p.to - profile.xp} XP to level {p.level + 1}</Body>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat label="Played" value={String(profile.played)} />
          <Stat label="Won" value={String(profile.won)} />
          <Stat label="Win rate" value={`${rate}%`} />
        </View>
      </Panel>

      <Panel>
        <H3>Your details</H3>
        <Detail label="Name" value={profile.name} />
        <Detail label="Surname" value={profile.surname} />
        {server && <Detail label="E-mail" value={account.email ?? ''} />}
        {server && (
          <Detail label="Player ID" value={profile.playerId ? profile.playerId.replace(/(\d{3})(\d{3})/, '$1 $2') : '…'}
            action={<Button label={copied ? 'Copied!' : 'Copy'} size="sm" kind="ghost" onPress={copyId} accessibilityLabel="Copy your Player ID" />} />
        )}
        <Button label="Edit name" kind="ghost" size="sm" onPress={() => setEdit('name')} />
        {!server && <Body dim style={{ fontSize: 14 }}>Accounts are not switched on yet, so your progress is kept on this phone only.</Body>}
      </Panel>

      <Panel>
        <H3>Sound and feel</H3>
        <Row label="Sound" value={settings.sound} onChange={(v) => update({ sound: v })} />
        {settings.sound && (
          <View style={{ gap: 6 }}>
            <Body bold>Volume</Body>
            <Segmented label="Volume" value={String(settings.volume)} onChange={(v) => { update({ volume: Number(v) }); setTimeout(() => playSound('card'), 50); }}
              options={volumes.map((v) => ({ value: String(v), label: `${v * 100}%` }))} />
          </View>
        )}
        <Row label="Vibration" value={settings.vibration} onChange={(v) => update({ vibration: v })} />
        <Row label="Notifications" hint="Game invites from friends" value={settings.notifications} onChange={(v) => update({ notifications: v })} />
      </Panel>

      <Panel>
        <H3>Game</H3>
        <Body bold>Game speed</Body>
        <Segmented<GameSpeed> label="Game speed" value={settings.speed} onChange={(v) => update({ speed: v })}
          options={[{ value: 'relaxed', label: 'Relaxed' }, { value: 'normal', label: 'Normal' }, { value: 'quick', label: 'Quick' }]} />
        <Body bold style={{ marginTop: 6 }}>Card back</Body>
        <View style={{ flexDirection: 'row', gap: 14 }} accessibilityRole="radiogroup" accessibilityLabel="Card back">
          {(['red', 'blue', 'green'] as CardBack[]).map((b) => (
            <Pressable key={b} accessibilityRole="radio" accessibilityLabel={`${b} card back`} accessibilityState={{ checked: settings.cardBack === b }}
              onPress={() => { tap(); update({ cardBack: b }); }}
              style={{ padding: 4, borderRadius: 12, borderWidth: 3, borderColor: settings.cardBack === b ? t.gold : 'transparent' }}>
              <PlayingCard faceDown back={b} width={52} />
            </Pressable>
          ))}
        </View>
        <Row label="Bigger cards" value={settings.bigCards} onChange={(v) => update({ bigCards: v })} />
        <Row label="Auto-play" hint="Play your card for you when only one is allowed" value={settings.autoPlay} onChange={(v) => update({ autoPlay: v })} />
        {server && <Body dim style={{ fontSize: 14 }}>Settings are saved to your account.</Body>}
      </Panel>

      <Panel>
        <H3>Account</H3>
        {server ? (
          <>
            <Button label="Change e-mail" kind="ghost" onPress={() => setEdit('email')} />
            <Button label="Change password" kind="ghost" onPress={() => setEdit('password')} />
            <Button label="Log out" kind="ghost" onPress={() => setEdit('logout')} />
            <Button label="Delete account" kind="danger" onPress={() => setEdit('delete')} />
          </>
        ) : (
          <Button label="Reset stats" kind="ghost" onPress={() => setEdit('delete')} />
        )}
      </Panel>

      {edit === 'name' && <EditName onClose={() => setEdit(null)} />}
      {edit === 'email' && <EditEmail onClose={() => setEdit(null)} />}
      {edit === 'password' && <ChangePassword onClose={() => setEdit(null)} />}
      {edit === 'logout' && (
        <Sheet visible onClose={() => setEdit(null)} title="Log out?">
          <Body dim>Your progress is saved to your account. Log in again any time.</Body>
          <Button label="Log out" onPress={() => { setEdit(null); account.signOut(); }} />
          <Button label="Cancel" kind="ghost" onPress={() => setEdit(null)} />
        </Sheet>
      )}
      {edit === 'delete' && (server ? <DeleteAccount onClose={() => setEdit(null)} /> : (
        <Sheet visible onClose={() => setEdit(null)} title="Reset stats?">
          <Body>Reset your level, XP and stats on this phone?</Body>
          <Button label="Yes, reset" kind="danger" onPress={() => { account.resetLocal(); setEdit(null); }} />
          <Button label="Cancel" kind="ghost" onPress={() => setEdit(null)} />
        </Sheet>
      ))}
    </Screen>
  );
}

function EditName({ onClose }: { onClose: () => void }) {
  const { profile, updateName } = useAccount();
  const [name, setName] = useState(profile.name);
  const [surname, setSurname] = useState(profile.surname);
  const [errors, setErrors] = useState<{ name?: string | null; surname?: string | null }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const e = { name: checkName(name, 'name'), surname: checkName(surname, 'surname') };
    setErrors(e);
    if (e.name || e.surname) return;
    setBusy(true);
    const r = await updateName(name.trim(), surname.trim());
    setBusy(false);
    if (r.ok) onClose(); else setProblem(r.message);
  };
  return (
    <Sheet visible onClose={onClose} title="Your name">
      <Field label="Name" value={name} onChangeText={setName} error={errors.name} autoCapitalize="words" autoComplete="given-name" />
      <Field label="Surname" value={surname} onChangeText={setSurname} error={errors.surname} autoCapitalize="words" autoComplete="family-name" />
      <Message text={problem} />
      <Button label={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} />
      <Button label="Cancel" kind="ghost" onPress={onClose} />
    </Sheet>
  );
}

function EditEmail({ onClose }: { onClose: () => void }) {
  const { email: current, updateEmail } = useAccount();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const v = email.trim().toLowerCase();
    const e = checkEmail(v) ?? (v === current ? 'That is already your e-mail.' : null);
    setError(e);
    if (e) return;
    setBusy(true);
    const r = await updateEmail(v);
    setBusy(false);
    setResult({ ok: r.ok, text: r.message ?? '' });
  };
  return (
    <Sheet visible onClose={onClose} title="Change e-mail">
      <Body dim>Now: {current}</Body>
      {result?.ok ? (
        <>
          <Message text={result.text} kind="ok" />
          <Button label="Done" onPress={onClose} />
        </>
      ) : (
        <>
          <Field label="New e-mail" value={email} onChangeText={(v) => { setEmail(v); setError(null); }} error={error}
            keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
          <Message text={result?.text} />
          <Button label={busy ? 'Sending…' : 'Send confirmation link'} disabled={busy} onPress={save} />
          <Button label="Cancel" kind="ghost" onPress={onClose} />
        </>
      )}
    </Sheet>
  );
}

function ChangePassword({ onClose }: { onClose: () => void }) {
  const { changePassword } = useAccount();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<{ current?: string | null; next?: string | null }>({});
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const e = { current: current ? null : 'Please enter your current password.', next: checkPassword(next) };
    setErrors(e);
    if (e.current || e.next) return;
    setBusy(true);
    const r = await changePassword(current, next);
    setBusy(false);
    setResult({ ok: r.ok, text: r.message ?? '' });
  };
  return (
    <Sheet visible onClose={onClose} title="Change password">
      {result?.ok ? (
        <>
          <Message text={result.text} kind="ok" />
          <Button label="Done" onPress={onClose} />
        </>
      ) : (
        <>
          <Field label="Current password" password value={current} onChangeText={setCurrent} error={errors.current} autoCapitalize="none"
            autoComplete="current-password" textContentType="password" />
          <Field label="New password" password value={next} onChangeText={setNext} error={errors.next} autoCapitalize="none"
            autoComplete="new-password" textContentType="newPassword" />
          <Body dim style={{ fontSize: 14 }}>At least 8 characters, with a letter and a number.</Body>
          <Message text={result?.text} />
          <Button label={busy ? 'Saving…' : 'Change password'} disabled={busy} onPress={save} />
          <Button label="Cancel" kind="ghost" onPress={onClose} />
        </>
      )}
    </Sheet>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const { deleteAccount, email } = useAccount();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ok = typed.trim().toUpperCase() === 'DELETE';
  const go = async () => {
    setBusy(true);
    const r = await deleteAccount();
    setBusy(false);
    if (!r.ok) setProblem(r.message);
    // On success you are logged out and the welcome screen appears.
  };
  return (
    <Sheet visible onClose={onClose} title="Delete your account?">
      <Body>This deletes the account for {email}: your profile, Player ID, XP, stats, settings and games. It cannot be undone.</Body>
      <Field label='Type DELETE to confirm' value={typed} onChangeText={setTyped} autoCapitalize="characters" />
      <Message text={problem} />
      <Button label={busy ? 'Deleting…' : 'Delete my account forever'} kind="danger" disabled={!ok || busy} onPress={go} />
      <Button label="Keep my account" kind="ghost" onPress={onClose} />
      <Text style={{ fontFamily: fonts.body, color: t.textDim, fontSize: 13 }}>Friends and online play, coming next, will be removed with it too.</Text>
    </Sheet>
  );
}
