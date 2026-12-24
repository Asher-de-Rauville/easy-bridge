import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Body, Button, H1, H3, Panel, Screen } from '@/components/ui';
import { useAccount } from '@/state/account';
import { buzz } from '@/sound/feedback';
import { fonts, radius, useTheme } from '@/theme';

/** Friends. Your Player ID works now; adding friends, the leaderboard and invites come in the next stage. */
export default function Friends() {
  const t = useTheme();
  const { profile, mode } = useAccount();
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const pid = profile.playerId;
  const copy = async () => {
    if (!pid) return;
    await Clipboard.setStringAsync(pid).catch(() => {});
    buzz('success');
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <Screen>
      <H1 style={{ marginTop: 8 }}>Friends</H1>
      {mode === 'server' && (
        <Panel style={{ alignItems: 'center' }}>
          <Body dim>Your Player ID</Body>
          <Text accessibilityLabel={`Your Player ID is ${pid ? pid.split('').join(' ') : 'loading'}`} selectable
            style={{ fontFamily: fonts.heading, fontSize: 48, letterSpacing: 6, color: t.gold }}>
            {pid ? pid.replace(/(\d{3})(\d{3})/, '$1 $2') : '··· ···'}
          </Text>
          <Button label={copied ? 'Copied!' : 'Copy'} size="sm" onPress={copy} disabled={!pid} accessibilityLabel="Copy your Player ID" />
          <Body dim style={{ textAlign: 'center', fontSize: 14 }}>Share it with friends so they can add you.</Body>
        </Panel>
      )}
      <Panel>
        <H3>Coming next</H3>
        <Body dim>
          Add friends by their Player ID, see who tops your leaderboard, and invite them to a table. This arrives in the next update.
        </Body>
      </Panel>
      <Panel>
        <H3>Join a table</H3>
        <Body dim>Got a 4-letter table code from a friend? You’ll be able to join with it once online play is switched on.</Body>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TextInput
            value={code}
            onChangeText={(v) => setCode(v.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 4))}
            placeholder="ABCD"
            placeholderTextColor="rgba(255,255,255,0.35)"
            autoCapitalize="characters"
            accessibilityLabel="Table code"
            style={{ flex: 1, minHeight: 52, borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.3)', color: '#fff', paddingHorizontal: 16,
              fontFamily: fonts.heading, fontSize: 26, letterSpacing: 8 }}
          />
          <Button label="Join" disabled />
        </View>
      </Panel>
    </Screen>
  );
}
