import React, { useState } from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';
import { levelProgress } from '@easy-bridge/engine';
import { Body, Button, H1, H3, Panel, ProgressBar, Screen, Segmented } from '@/components/ui';
import { PlayingCard } from '@/components/cards/PlayingCard';
import { CardBack, GameSpeed, useSettings } from '@/state/settings';
import { useProfile } from '@/state/profile';
import { fonts, radius, useTheme } from '@/theme';
import { playSound, tap } from '@/sound/feedback';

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

export default function You() {
  const t = useTheme();
  const { settings, update } = useSettings();
  const { profile, setName, reset } = useProfile();
  const [confirmReset, setConfirmReset] = useState(false);
  const p = levelProgress(profile.xp);
  const initials = profile.name.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const rate = profile.played ? Math.round((100 * profile.won) / profile.played) : 0;
  const volumes = [0.25, 0.5, 0.75, 1];

  return (
    <Screen keyboardShouldPersistTaps="handled">
      <H1 style={{ marginTop: 8 }}>You</H1>
      <Panel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: t.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 26, color: t.goldInk }}>{initials}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <TextInput value={profile.name} onChangeText={setName} placeholder="Your name" placeholderTextColor="rgba(255,255,255,0.4)"
              accessibilityLabel="Your name" maxLength={40}
              style={{ fontFamily: fonts.bold, fontSize: 20, color: '#fff', minHeight: 44, borderBottomWidth: 1, borderBottomColor: t.line }} />
            <Body dim style={{ fontSize: 14 }}>Accounts, Player ID and e-mail come in the next update.</Body>
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 22, color: t.gold }}>Level {p.level}</Text>
          <Body dim>{profile.xp} XP</Body>
        </View>
        <ProgressBar fraction={p.fraction} label={`Level ${p.level} progress`} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat label="Played" value={String(profile.played)} />
          <Stat label="Won" value={String(profile.won)} />
          <Stat label="Win rate" value={`${rate}%`} />
        </View>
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
      </Panel>

      <Panel>
        <H3>Account</H3>
        <Body dim>Sign-in, editing your details, changing your password and deleting your account arrive with accounts in the next update.</Body>
        {confirmReset ? (
          <View style={{ gap: 8 }}>
            <Body>Reset your level, XP and stats on this phone?</Body>
            <Button label="Yes, reset" kind="danger" onPress={() => { reset(); setConfirmReset(false); }} />
            <Button label="Cancel" kind="ghost" onPress={() => setConfirmReset(false)} />
          </View>
        ) : (
          <Button label="Reset stats" kind="ghost" onPress={() => setConfirmReset(true)} />
        )}
      </Panel>
    </Screen>
  );
}
