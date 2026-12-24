import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Body, Button, H1, H3, Panel, Screen } from '@/components/ui';
import { fonts, radius, useTheme } from '@/theme';

/**
 * Friends need an account, which comes in the next stage. This screen already
 * shows what it will hold, so the layout can be checked now.
 */
export default function Friends() {
  const t = useTheme();
  const [code, setCode] = useState('');
  return (
    <Screen>
      <H1 style={{ marginTop: 8 }}>Friends</H1>
      <Panel>
        <H3>Coming soon</H3>
        <Body dim>
          Soon you will create an account and get your own 6-digit Player ID. Share it, add friends, see who is top of your
          leaderboard, and invite them to a table.
        </Body>
      </Panel>
      <Panel>
        <H3>Join a table</H3>
        <Body dim>Got a 4-letter table code from a friend? You can join with it once accounts are switched on.</Body>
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
