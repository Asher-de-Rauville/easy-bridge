import { GameType } from '@easy-bridge/engine';

export interface GameTypeInfo {
  type: GameType;
  name: string;
  short: string;
  description: string;
}

/** The kinds of bridge you can play, in the order they are offered. */
export const GAME_TYPES: GameTypeInfo[] = [
  {
    type: 'easy', name: 'Easy bridge', short: 'Easy',
    description: 'The best place to start. Simple scoring, no doubling and nobody is vulnerable.',
  },
  {
    type: 'mini', name: 'Minibridge', short: 'Mini',
    description: 'No bidding. Everyone shows their points; the stronger side’s stronger hand picks trumps and how high to go.',
  },
  {
    type: 'rubber', name: 'Rubber bridge', short: 'Rubber',
    description: 'The classic game. First side to win two games takes the rubber, with vulnerability, doubles and honours.',
  },
  {
    type: 'chicago', name: 'Chicago', short: 'Chicago',
    description: 'Rounds of four deals with set vulnerability. Part-scores carry over; a game is worth 300 or 500.',
  },
  {
    type: 'duplicate', name: 'Duplicate', short: 'Duplicate',
    description: 'Every board is also played at another table by computers. You score IMPs for doing better than them.',
  },
  {
    type: 'honeymoon', name: 'Bridge for two', short: 'For two',
    description: 'Made for two people as partners, with computers in the other seats. Invite a friend to play it together.',
  },
];
