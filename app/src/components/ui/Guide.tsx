import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Body, H1, H3, Screen } from '@/components/ui';
import { fonts, radius, useTheme } from '@/theme';
import { tap } from '@/sound/feedback';

export type Block = string | { table: string[][] } | { bullets: string[] };
export interface Section { title: string; blocks: Block[]; }

export function BackHeader({ title }: { title: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => { tap(); if (router.canGoBack()) router.back(); else router.replace('/'); }}
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.panel, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: '#fff' }}>‹</Text>
      </Pressable>
      <H1 style={{ flex: 1 }}>{title}</H1>
    </View>
  );
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {blocks.map((b, i) => {
        if (typeof b === 'string') return <Body key={i}>{b}</Body>;
        if ('bullets' in b) {
          return (
            <View key={i} style={{ gap: 6 }}>
              {b.bullets.map((x, j) => (
                <View key={j} style={{ flexDirection: 'row', gap: 8 }}>
                  <Text style={{ color: t.gold, fontFamily: fonts.bold, fontSize: 16 }}>•</Text>
                  <Body style={{ flex: 1 }}>{x}</Body>
                </View>
              ))}
            </View>
          );
        }
        return (
          <View key={i} style={{ borderRadius: radius.sm, overflow: 'hidden', borderWidth: 1, borderColor: t.line }}>
            {b.table.map((row, r) => (
              <View key={r} style={{ flexDirection: 'row', backgroundColor: r === 0 ? 'rgba(255,201,74,0.18)' : r % 2 ? 'rgba(0,0,0,0.15)' : 'transparent' }}>
                {row.map((c, k) => (
                  <Text key={k} style={{ flex: k === 0 ? 1.6 : 1, padding: 8, fontFamily: r === 0 ? fonts.bold : fonts.body, fontSize: 14, color: '#fff' }}>{c}</Text>
                ))}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

/** Sections that open and close, one at a time. */
export function Accordion({ sections, initial = 0 }: { sections: Section[]; initial?: number }) {
  const t = useTheme();
  const [open, setOpen] = useState<number | null>(initial);
  return (
    <View style={{ gap: 10 }}>
      {sections.map((s, i) => {
        const on = open === i;
        return (
          <View key={s.title} style={{ backgroundColor: t.panel, borderRadius: radius.md, overflow: 'hidden' }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={s.title}
              onPress={() => { tap(); setOpen(on ? null : i); }}
              style={{ minHeight: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <H3 style={{ color: on ? t.gold : '#fff' }}>{s.title}</H3>
              <Text style={{ fontFamily: fonts.bold, color: t.gold, fontSize: 20 }}>{on ? '–' : '+'}</Text>
            </Pressable>
            {on && <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}><Blocks blocks={s.blocks} /></View>}
          </View>
        );
      })}
    </View>
  );
}

export { Screen };
