import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect } from 'expo-router';
import { levelForXp, rankLeaderboard } from '@easy-bridge/engine';
import { Body, Button, H1, H3, Panel, Screen } from '@/components/ui';
import { Initials } from '@/components/ui/Initials';
import { Message } from '@/components/ui/Form';
import { Sheet } from '@/components/table/Modals';
import { fullName, initialsOf, useAccount } from '@/state/account';
import { Friend, FriendRequest, useFriends } from '@/state/friends';
import { useTables } from '@/state/tables';
import { buzz, tap } from '@/sound/feedback';
import { fonts, radius, useTheme } from '@/theme';

const spacedId = (id: string) => id.replace(/(\d{3})(\d{3})/, '$1 $2');
const nameOf = (p: { name: string; surname: string }) => [p.name, p.surname].filter(Boolean).join(' ') || 'Player';

/** A row on the leaderboard: you or a friend. */
interface Row {
  id: string;
  name: string;
  surname: string;
  playerId: string;
  xp: number;
  played: number;
  won: number;
  me: boolean;
}

export default function Friends() {
  const t = useTheme();
  const { profile, mode, session } = useAccount();
  const friends = useFriends();
  const [copied, setCopied] = useState(false);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Friend | null>(null);
  const tables = useTables();
  /** Invite a friend to your open table, or open one for them. */
  const invite = async (id: string, name: string) => {
    const first = name.trim().split(/\s+/)[0] || name;
    const text = await tables.inviteFriend(id, first);
    if (text) setNotice({ ok: !text.startsWith('Could not'), text });
    else router.push({ pathname: '/new-game', params: { online: '1', invite: id } });
  };
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Catch up whenever you open the tab: friends' stats change as they play.
  useFocusEffect(useCallback(() => { friends.refresh(); }, [friends.refresh]));

  if (mode !== 'server') {
    return (
      <Screen>
        <H1 style={{ marginTop: 8 }}>Friends</H1>
        <Panel><Body>Friends need an account. Accounts aren’t switched on in this version of the app.</Body></Panel>
      </Screen>
    );
  }

  const pid = profile.playerId;
  const copy = async () => {
    if (!pid) return;
    await Clipboard.setStringAsync(pid).catch(() => {});
    buzz('success');
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const me: Row = { id: session?.user.id ?? 'me', name: profile.name, surname: profile.surname, playerId: pid ?? '', xp: profile.xp,
    played: profile.played, won: profile.won, me: true };
  const board = rankLeaderboard<Row & { name: string }>([
    { ...me, name: fullName(profile) || 'You' },
    ...friends.friends.map((f) => ({ ...f, name: nameOf(f), me: false })),
  ]);

  const answer = async (r: FriendRequest, accept: boolean) => {
    tap();
    const res = await friends.answer(r.id, accept);
    if (res.ok && accept) buzz('success');
    setNotice({ ok: res.ok, text: res.message });
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} tintColor={t.gold}
      onRefresh={async () => { setRefreshing(true); await friends.refresh(); setRefreshing(false); }} />}>
      <H1 style={{ marginTop: 8 }}>Friends</H1>

      <Panel style={{ alignItems: 'center' }}>
        <Body dim>Your Player ID</Body>
        <Text accessibilityLabel={`Your Player ID is ${pid ? pid.split('').join(' ') : 'loading'}`} selectable
          style={{ fontFamily: fonts.heading, fontSize: 48, letterSpacing: 6, color: t.gold }}>
          {pid ? spacedId(pid) : '··· ···'}
        </Text>
        <Button label={copied ? 'Copied!' : 'Copy'} size="sm" onPress={copy} disabled={!pid} accessibilityLabel="Copy your Player ID" />
        <Body dim style={{ textAlign: 'center', fontSize: 14 }}>Share it with friends so they can add you.</Body>
      </Panel>

      <Button label="+ Add friend" size="lg" onPress={() => { setNotice(null); setAdding(true); }} />

      <Message text={notice?.text} kind={notice?.ok ? 'ok' : 'error'} />
      {friends.error && <Message text={friends.error} />}

      {friends.incoming.length > 0 && (
        <Panel>
          <H3>Friend requests</H3>
          {friends.incoming.map((r) => (
            <View key={r.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Initials name={nameOf(r)} />
                <View style={{ flex: 1 }}>
                  <Body bold numberOfLines={1}>{nameOf(r)}</Body>
                  <Body dim style={{ fontSize: 14 }}>wants to be friends · ID {spacedId(r.playerId)}</Body>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button label="Accept" size="sm" style={{ flex: 1 }} onPress={() => answer(r, true)} accessibilityLabel={`Accept ${nameOf(r)}`} />
                <Button label="Decline" size="sm" kind="ghost" style={{ flex: 1 }} onPress={() => answer(r, false)} accessibilityLabel={`Decline ${nameOf(r)}`} />
              </View>
            </View>
          ))}
        </Panel>
      )}

      <Panel style={{ gap: 8 }}>
        <H3>Leaderboard</H3>
        {board.map(({ player, rank, winRate }) => (
          <LeaderRow key={player.id} rank={rank} name={player.name} xp={player.xp} played={player.played} won={player.won}
            winRate={winRate} me={player.me}
            onPress={player.me ? undefined : () => { tap(); setOpen(friends.friends.find((f) => f.id === player.id) ?? null); }}
            onInvite={player.me ? undefined : () => { tap(); invite(player.id, player.name); }} />
        ))}
        {friends.loaded && friends.friends.length === 0 && (
          <Body dim style={{ fontSize: 14, textAlign: 'center', marginTop: 4 }}>Add friends to see who comes out on top.</Body>
        )}
        {friends.friends.length > 0 && (
          <Body dim style={{ fontSize: 13, textAlign: 'center' }}>Ranked by win rate, then XP, then games played. Tap a friend for more.</Body>
        )}
      </Panel>

      {friends.outgoing.length > 0 && (
        <Panel>
          <H3>Waiting for an answer</H3>
          {friends.outgoing.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Initials name={nameOf(r)} />
              <View style={{ flex: 1 }}>
                <Body bold numberOfLines={1}>{nameOf(r)}</Body>
                <Body dim style={{ fontSize: 14 }}>ID {spacedId(r.playerId)}</Body>
              </View>
              <Button label="Cancel" size="sm" kind="ghost" accessibilityLabel={`Cancel request to ${nameOf(r)}`}
                onPress={async () => { tap(); const res = await friends.remove(r.id); if (!res.ok) setNotice({ ok: false, text: res.message }); }} />
            </View>
          ))}
        </Panel>
      )}

      <JoinTable />

      {adding && <AddFriend onClose={() => setAdding(false)} />}
      {open && <FriendSheet friend={open} onClose={() => setOpen(null)} onRemoved={(text) => { setOpen(null); setNotice({ ok: true, text }); }}
        onInvite={() => { const f = open; setOpen(null); invite(f.id, nameOf(f)); }} />}
    </Screen>
  );
}


function LeaderRow({ rank, name, xp, played, won, winRate, me, onPress, onInvite }: {
  rank: number; name: string; xp: number; played: number; won: number; winRate: number; me: boolean; onPress?: () => void; onInvite?: () => void;
}) {
  const t = useTheme();
  const medal = rank <= 3 ? t.medals[rank - 1] : null;
  const level = levelForXp(xp);
  const label = `${rank}${['st', 'nd', 'rd'][rank - 1] ?? 'th'} place: ${me ? 'you' : name}, level ${level}, won ${won} of ${played}, ${winRate} percent, ${xp} XP`;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={label}
      accessibilityHint={onPress ? 'Shows options for this friend' : undefined}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.md,
        backgroundColor: me ? 'rgba(255,201,74,0.18)' : pressed ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.16)',
        borderWidth: me ? 2 : 0, borderColor: t.gold })}>
      <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: medal ?? 'transparent' }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 16, color: medal ? '#3a2a00' : t.textDim }}>{rank}</Text>
      </View>
      <Initials name={name} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 16, color: '#fff' }}>
          {name}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 13, color: t.textDim }}>
          {me ? <Text style={{ fontFamily: fonts.bold, color: t.gold }}>You · </Text> : null}Level {level}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 13, color: t.textDim }}>won {won} of {played}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 20, color: t.gold }}>{winRate}%</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 12, color: t.textDim }}>{xp} XP</Text>
      </View>
      {onInvite && (
        <Pressable onPress={onInvite} accessibilityRole="button" accessibilityLabel={`Invite ${name} to play`} hitSlop={6}
          style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 10, borderRadius: 20, justifyContent: 'center', backgroundColor: t.gold, opacity: pressed ? 0.8 : 1 })}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: t.goldInk }}>Invite</Text>
        </Pressable>
      )}
    </Pressable>
  );
}

function AddFriend({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const { add } = useFriends();
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const digits = id.replace(/\D/g, '');
  const send = async () => {
    if (digits.length !== 6 || busy) return;
    setBusy(true);
    const r = await add(digits);
    setBusy(false);
    setResult({ ok: r.ok, text: r.message });
    if (r.ok) { buzz('success'); setId(''); } else buzz('warning');
  };
  return (
    <Sheet visible onClose={onClose} title="Add a friend">
      <Body dim>Ask your friend for their 6-digit Player ID. It’s on their FRIENDS tab.</Body>
      <TextInput
        value={digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits}
        onChangeText={(v) => { setId(v.replace(/\D/g, '').slice(0, 6)); setResult(null); }}
        placeholder="000 000"
        placeholderTextColor="rgba(255,255,255,0.3)"
        keyboardType="number-pad"
        autoFocus
        accessibilityLabel="Friend's Player ID"
        returnKeyType="send"
        onSubmitEditing={send}
        style={{ minHeight: 64, borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.3)', color: t.gold, textAlign: 'center',
          fontFamily: fonts.heading, fontSize: 36, letterSpacing: 6 }}
      />
      <Message text={result?.text} kind={result?.ok ? 'ok' : 'error'} />
      <Button label={busy ? 'Sending…' : 'Send request'} disabled={digits.length !== 6 || busy} onPress={send} />
      <Button label={result?.ok ? 'Done' : 'Cancel'} kind="ghost" onPress={onClose} />
    </Sheet>
  );
}

function FriendSheet({ friend, onClose, onRemoved, onInvite }: {
  friend: Friend; onClose: () => void; onRemoved: (text: string) => void; onInvite: () => void;
}) {
  const { remove } = useFriends();
  const [confirm, setConfirm] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const name = nameOf(friend);
  const rate = friend.played ? Math.round((100 * friend.won) / friend.played) : 0;
  return (
    <Sheet visible onClose={onClose} title={name}>
      <Body dim>Player ID {spacedId(friend.playerId)} · Level {levelForXp(friend.xp)}</Body>
      <Body>Won {friend.won} of {friend.played} games ({rate}%) · {friend.xp} XP</Body>
      <Message text={problem} />
      {confirm ? (
        <>
          <Body bold>Remove {name} from your friends? You can add each other again later.</Body>
          <Button label="Yes, remove" kind="danger" onPress={async () => {
            const r = await remove(friend.id);
            if (r.ok) onRemoved(`${name} is no longer on your friends list.`); else setProblem(r.message);
          }} />
          <Button label="Keep" kind="ghost" onPress={() => setConfirm(false)} />
        </>
      ) : (
        <>
          <Button label="Invite to play" onPress={onInvite} />
          <Button label="Remove friend" kind="danger" onPress={() => setConfirm(true)} />
          <Button label="Close" kind="ghost" onPress={onClose} />
        </>
      )}
    </Sheet>
  );
}

/** Join a friend's table with its 4-letter code. */
function JoinTable() {
  const { joinByCode } = useTables();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const join = async () => {
    if (code.length !== 4 || busy) return;
    setBusy(true);
    setProblem(null);
    const p = await joinByCode(code);
    setBusy(false);
    if (p) { setProblem(p); buzz('warning'); } else setCode('');
  };
  return (
    <Panel>
      <H3>Join a table</H3>
      <Body dim>Got a 4-letter table code from a friend? Type it here.</Body>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TextInput
          value={code}
          onChangeText={(v) => { setCode(v.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 4)); setProblem(null); }}
          onSubmitEditing={join}
          returnKeyType="go"
          placeholder="ABCD"
          placeholderTextColor="rgba(255,255,255,0.35)"
          autoCapitalize="characters"
          accessibilityLabel="Table code"
          style={{ flex: 1, minHeight: 52, borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.3)', color: '#fff', paddingHorizontal: 16,
            fontFamily: fonts.heading, fontSize: 26, letterSpacing: 8 }}
        />
        <Button label={busy ? '…' : 'Join'} disabled={code.length !== 4 || busy} onPress={join} accessibilityLabel="Join the table" />
      </View>
      <Message text={problem} />
    </Panel>
  );
}
