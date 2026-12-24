import { useColorScheme } from 'react-native';

/** Green card-table felt, crisp white cards, card red, gold chips. */
export interface Theme {
  dark: boolean;
  felt: string;
  felt2: string;
  panel: string;
  panelStrong: string;
  line: string;
  text: string;
  textDim: string;
  red: string; // red suits on the felt
  card: string;
  cardInk: string;
  cardRed: string;
  gold: string;
  goldDeep: string;
  goldInk: string;
  danger: string;
  good: string;
  medals: [string, string, string];
}

const light: Theme = {
  dark: false,
  felt: '#17744c',
  felt2: '#0d5536',
  panel: 'rgba(0,0,0,0.18)',
  panelStrong: 'rgba(0,0,0,0.32)',
  line: 'rgba(255,255,255,0.16)',
  text: '#ffffff',
  textDim: 'rgba(255,255,255,0.78)',
  red: '#ffb4bc',
  card: '#fffdf8',
  cardInk: '#15171c',
  cardRed: '#d22b3a',
  gold: '#ffc94a',
  goldDeep: '#b8871a',
  goldInk: '#271c00',
  danger: '#ff8a80',
  good: '#9be7a8',
  medals: ['#ffd24a', '#d9dee6', '#e0a066'],
};

const dark: Theme = {
  ...light,
  dark: true,
  felt: '#0f4c33',
  felt2: '#072a1b',
  panel: 'rgba(0,0,0,0.28)',
  panelStrong: 'rgba(0,0,0,0.42)',
  card: '#f4efe4',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const fonts = {
  heading: 'LilitaOne_400Regular',
  body: 'Nunito_600SemiBold',
  bold: 'Nunito_800ExtraBold',
} as const;

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;
