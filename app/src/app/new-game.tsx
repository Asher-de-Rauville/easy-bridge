import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Body, H1, H3, Screen } from '@/components/ui';
import { GAME_TYPES } from '@/game/types';
import { fonts, radius, useTheme } from '@/theme';
import { tap } from '@/sound/feedback';

/** Step 1: choose the type of bridge. Each one opens its settings and the Play button. */
export default function NewGame() {
  const t = useTheme();
  const params = useLocalSearchParams<{ online?: string; invite?: string }>();
  const online = params.online === '1';
  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.panel, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: '#fff' }}>‹</Text>
        </Pressable>
        <H1>{online ? 'Play with friends' : 'Play vs computer'}</H1>
      </View>

      <H3>Choose the type of bridge</H3>
      <View style={{ gap: 10 }}>
        {GAME_TYPES.map((g) => (
          <Pressable key={g.type} accessibilityRole="button" accessibilityLabel={`${g.name}. ${g.description}`}
            onPress={() => {
              tap();
              router.push({ pathname: '/game-options', params: { type: g.type, ...(online ? { online: '1' } : {}), ...(params.invite ? { invite: params.invite } : {}) } });
            }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, padding: 14,
              backgroundColor: pressed ? 'rgba(255,201,74,0.16)' : t.panel, borderWidth: 2, borderColor: pressed ? t.gold : 'transparent' })}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 20, color: '#fff' }}>{g.name}</Text>
              <Body dim style={{ fontSize: 14, lineHeight: 20 }}>{g.description}</Body>
            </View>
            <Text importantForAccessibility="no" style={{ fontFamily: fonts.bold, fontSize: 28, color: t.gold }}>›</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
