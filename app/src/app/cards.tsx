import React, { useState } from 'react';
import { Modal, Pressable, View, useWindowDimensions } from 'react-native';
import { CardId, SUIT_NAMES, Suit, cardName, makeCard, Rank } from '@easy-bridge/engine';
import { PlayingCard } from '@/components/cards/PlayingCard';
import { Blocks, BackHeader, Screen, Section } from '@/components/ui/Guide';
import { Body, H3, Panel } from '@/components/ui';
import { useTheme } from '@/theme';

const ORDER: Suit[] = [3, 2, 1, 0];
const RANKS: Rank[] = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

const TEXT: Section[] = [
  { title: 'Card order', blocks: ['In each suit the Ace is highest, then King, Queen, Jack, 10, 9 … down to the 2. A card only beats cards of its own suit, unless it is a trump.'] },
  { title: 'Bidding order of the suits', blocks: ['When you bid, the strains rank ♣ clubs < ♦ diamonds < ♥ hearts < ♠ spades < NT (no trumps). So 1♠ is higher than 1♥, and 2♣ is higher than 1NT.'] },
  { title: 'Majors and minors', blocks: ['Hearts and spades are the major suits: each trick is worth 30 and game is 4♥ or 4♠. Clubs and diamonds are the minor suits: 20 a trick, and game is 5♣ or 5♦.'] },
  { title: 'Honours and points', blocks: ['The Ace, King, Queen, Jack and 10 are the honours. To judge a hand, count high-card points (HCP):', { table: [['Card', 'Points'], ['Ace', '4'], ['King', '3'], ['Queen', '2'], ['Jack', '1']] }, 'There are 40 points in the pack, so an average hand has 10.'] },
  { title: 'The deal', blocks: ['The dealer shuffles and deals the cards one at a time, face down, clockwise, starting with the player on their left, until everyone has 13. The dealer moves one seat to the left each hand.'] },
  { title: 'Tricks', blocks: ['A trick is one card from each player, clockwise. Everyone must follow the suit that was led if they can. The highest card of that suit wins, unless someone played a trump: then the highest trump wins.'] },
  { title: 'Dummy', blocks: ['After the opening lead, declarer’s partner puts their hand face up on the table in one column per suit, trumps first. That hand is the dummy, and declarer plays its cards.'] },
];

export default function Cards() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const [big, setBig] = useState<CardId | null>(null);
  const avail = Math.min(width, 700) - 40;
  const w = Math.floor((avail - 6 * 6) / 7);
  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <BackHeader title="The cards" />
      <Body dim>A standard pack has 52 cards in four suits of 13. Tap any card to see it bigger.</Body>
      {ORDER.map((s) => (
        <View key={s} style={{ gap: 8 }}>
          <H3 style={{ textTransform: 'capitalize' }}>{SUIT_NAMES[s]}</H3>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {RANKS.map((r) => {
              const c = makeCard(s, r);
              return <PlayingCard key={c} card={c} width={w} onPress={() => setBig(c)} accessibilityHint="Shows the card bigger" />;
            })}
          </View>
        </View>
      ))}
      {TEXT.map((sec) => (
        <Panel key={sec.title}>
          <H3>{sec.title}</H3>
          <Blocks blocks={sec.blocks} />
        </Panel>
      ))}
      <Modal visible={big !== null} transparent animationType="fade" onRequestClose={() => setBig(null)}>
        <Pressable onPress={() => setBig(null)} accessibilityRole="button" accessibilityLabel={`Close ${big !== null ? cardName(big) : ''}`}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' }}>
          {big !== null && <PlayingCard card={big} width={Math.min(260, width * 0.7)} />}
        </Pressable>
      </Modal>
    </Screen>
  );
}
