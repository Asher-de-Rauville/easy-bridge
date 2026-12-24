import React from 'react';
import { Pressable, StyleSheet, Text, TextProps, View, ViewStyle, StyleProp, TextStyle, ScrollView, ScrollViewProps } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { SafeAreaView, Edge } from 'react-native-safe-area-context';
import { fonts, radius, useTheme } from '@/theme';
import { tap } from '@/sound/feedback';

/** Full-screen felt background with a soft light from the top. */
export function Felt({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ flex: 1, backgroundColor: t.felt2 }, style]}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="felt" cx="50" cy="0" rx="90" ry="85" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={t.felt} />
            <Stop offset="1" stopColor={t.felt2} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#felt)" />
      </Svg>
      {children}
    </View>
  );
}

export function Screen({ children, scroll = true, edges = ['top', 'left', 'right'], contentStyle, ...rest }: {
  children: React.ReactNode; scroll?: boolean; edges?: Edge[]; contentStyle?: StyleProp<ViewStyle>;
} & ScrollViewProps) {
  return (
    <Felt>
      <SafeAreaView edges={edges} style={{ flex: 1 }}>
        {scroll ? (
          <ScrollView contentContainerStyle={[{ padding: 20, paddingBottom: 40, gap: 16 }, contentStyle]} {...rest}>
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
        )}
      </SafeAreaView>
    </Felt>
  );
}

export function H1({ style, ...p }: TextProps) {
  const t = useTheme();
  return <Text accessibilityRole="header" {...p} style={[{ fontFamily: fonts.heading, fontSize: 34, color: t.text, lineHeight: 38 }, style]} />;
}
export function H2({ style, ...p }: TextProps) {
  const t = useTheme();
  return <Text accessibilityRole="header" {...p} style={[{ fontFamily: fonts.heading, fontSize: 24, color: t.text, lineHeight: 28 }, style]} />;
}
export function H3({ style, ...p }: TextProps) {
  const t = useTheme();
  return <Text accessibilityRole="header" {...p} style={[{ fontFamily: fonts.heading, fontSize: 19, color: t.text }, style]} />;
}
export function Body({ style, dim, bold, ...p }: TextProps & { dim?: boolean; bold?: boolean }) {
  const t = useTheme();
  return <Text {...p} style={[{ fontFamily: bold ? fonts.bold : fonts.body, fontSize: 16, lineHeight: 23, color: dim ? t.textDim : t.text }, style]} />;
}

type ButtonKind = 'gold' | 'ghost' | 'danger';
export function Button({ label, onPress, kind = 'gold', size = 'md', disabled, style, icon, accessibilityLabel, textStyle }: {
  label: string; onPress?: () => void; kind?: ButtonKind; size?: 'sm' | 'md' | 'lg'; disabled?: boolean;
  style?: StyleProp<ViewStyle>; icon?: React.ReactNode; accessibilityLabel?: string; textStyle?: StyleProp<TextStyle>;
}) {
  const t = useTheme();
  const h = size === 'lg' ? 64 : size === 'sm' ? 44 : 52;
  const bg = kind === 'gold' ? t.gold : kind === 'danger' ? '#c0392b' : 'rgba(255,255,255,0.14)';
  const fg = kind === 'gold' ? t.goldInk : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [
        {
          minHeight: h, paddingHorizontal: size === 'sm' ? 14 : 22, borderRadius: radius.pill, backgroundColor: bg,
          alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: disabled ? 0.45 : 1,
          borderBottomWidth: kind === 'gold' ? (pressed ? 1 : 4) : 0, borderBottomColor: t.goldDeep,
          transform: [{ translateY: pressed && kind === 'gold' ? 3 : 0 }],
        },
        style,
      ]}
    >
      {icon}
      <Text style={[{ fontFamily: fonts.bold, fontSize: size === 'lg' ? 20 : size === 'sm' ? 15 : 17, color: fg }, textStyle]}>{label}</Text>
    </Pressable>
  );
}

export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.panel, borderRadius: radius.md, padding: 16, gap: 10 }, style]}>{children}</View>;
}

/** XP progress bar. */
export function ProgressBar({ fraction, height = 12, label }: { fraction: number; height?: number; label?: string }) {
  const t = useTheme();
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(f * 100) }}
      style={{ height, borderRadius: height, backgroundColor: 'rgba(0,0,0,0.3)', overflow: 'hidden' }}>
      <View style={{ width: `${f * 100}%`, height: '100%', backgroundColor: t.gold, borderRadius: height }} />
    </View>
  );
}

/** A row of choices (segmented control). */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  const t = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: radius.pill, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={o.label}
            onPress={() => { tap(); onChange(o.value); }}
            style={{ flex: 1, minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.gold : 'transparent', paddingHorizontal: 6 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 15, color: on ? t.goldInk : '#fff' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A tappable link-style row. */
export function LinkRow({ label, onPress, hint }: { label: string; onPress: () => void; hint?: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} accessibilityHint={hint} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ minHeight: 52, borderRadius: radius.md, backgroundColor: pressed ? t.panelStrong : t.panel, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' })}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: '#fff' }}>{label}</Text>
      <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: t.gold }}>›</Text>
    </Pressable>
  );
}
