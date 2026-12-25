import React, { useState } from 'react';
import { Text } from 'react-native';
import { Sheet } from '@/components/table/Modals';
import { Button } from '@/components/ui';
import { Message } from '@/components/ui/Form';
import { GAME_TYPES } from '@/game/types';
import { useTables } from '@/state/tables';
import { buzz, playSound } from '@/sound/feedback';
import { fonts, useTheme } from '@/theme';

/** "Asher invited you to play — Join / Not now", wherever you are in the app. */
export function InvitePopup() {
  const t = useTheme();
  const { invites, accept, dismiss } = useTables();
  const [later, setLater] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invite = invites.find((i) => !later.has(i.tableId + i.at)) ?? null;
  const shown = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (invite && shown.current !== invite.tableId + invite.at) {
      shown.current = invite.tableId + invite.at;
      setError(null);
      playSound('invite');
      buzz('success');
    }
  }, [invite?.tableId, invite?.at]);
  if (!invite) return null;
  const from = (invite.from.name || '').trim().split(/\s+/)[0] || 'A friend';
  const type = GAME_TYPES.find((g) => g.type === invite.type)?.name ?? 'bridge';
  const notNow = () => {
    setLater((s) => new Set(s).add(invite.tableId + invite.at));
    dismiss(invite.tableId);
  };
  return (
    <Sheet visible onClose={notNow} title={`${from} invited you to play`}>
      <Text style={{ fontFamily: fonts.body, color: t.textDim, fontSize: 16 }}>
        {type} at table {invite.code}{invite.status === 'playing' ? '. The game has started: you take over a computer’s seat.' : '.'}
      </Text>
      <Message text={error} />
      <Button label={busy ? 'Joining…' : 'Join'} size="lg" disabled={busy} onPress={async () => {
        setBusy(true);
        const problem = await accept(invite);
        setBusy(false);
        if (problem) setError(problem);
        else setLater((s) => new Set(s).add(invite.tableId + invite.at));
      }} />
      <Button label="Not now" kind="ghost" onPress={notNow} />
    </Sheet>
  );
}
