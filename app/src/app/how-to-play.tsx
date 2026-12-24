import React from 'react';
import { Accordion, BackHeader, Screen, Section } from '@/components/ui/Guide';

const SECTIONS: Section[] = [
  {
    title: 'The basics',
    blocks: [
      'Bridge is a game for four players in two partnerships. You sit South and your partner sits North, opposite you. East and West are your opponents.',
      'Each deal has two parts. First the auction: the players bid to decide how many tricks one side promises to take and which suit will be trumps. Then the play: thirteen tricks, one card from each player per trick.',
      'The side that wins the auction tries to take the tricks they promised. Their opponents try to stop them. Every promise and every result scores points.',
    ],
  },
  {
    title: 'Bidding',
    blocks: [
      'The dealer calls first, then the auction goes round clockwise. Each call is a bid, Pass, Double or Redouble.',
      'A bid names a number of tricks over six and a strain: a suit to be trumps, or NT (no trumps). "2♥" promises 6 + 2 = 8 tricks with hearts as trumps.',
      { bullets: [
        'Every bid must be higher than the last: a higher level, or the same level in a higher strain. The order is ♣ < ♦ < ♥ < ♠ < NT.',
        'You may Double only the opponents’ last bid. Doubling raises the stakes if they fail (and if they make it).',
        'You may Redouble only after the opponents have doubled your side.',
        'Three passes in a row after a bid end the auction. If all four players pass at the start, the cards are dealt again (in Duplicate the board scores 0).',
      ] },
      'Count your high-card points: Ace 4, King 3, Queen 2, Jack 1. With 12 or more you usually open the bidding. Add a point for each card over four in a long suit.',
      'Look for a fit: eight or more cards in a suit between you and partner make good trumps. With about 25 points between you, bid game (3NT, 4♥, 4♠, 5♣ or 5♦). With 33 or more, think about a slam.',
      'Tap Hint any time to see what the computer would bid and why.',
    ],
  },
  {
    title: 'Playing',
    blocks: [
      'The declarer is the player on the winning side who first named the final strain. The player on declarer’s left makes the opening lead.',
      'Then declarer’s partner, the dummy, lays their cards face up and takes no further part. Declarer plays both hands.',
      { bullets: [
        'Everyone must follow suit if they can. If you cannot, you may play any card, including a trump.',
        'The highest trump wins the trick. If no trumps were played, the highest card of the suit that was led wins.',
        'The winner of each trick leads to the next one, until all thirteen tricks are played.',
      ] },
      'Useful habits: as declarer, count your sure tricks and draw the opponents’ trumps early. As a defender, play second hand low, third hand high, and don’t overtake your partner’s winner.',
      'When your side wins the auction you play both hands, even if your partner is declarer.',
    ],
  },
  {
    title: 'Types of bridge',
    blocks: [
      { bullets: [
        'Easy bridge: plain scoring with no doubles and no vulnerability. Ideal to learn.',
        'Minibridge: no auction. Everyone shows their points. The side with more points declares; its stronger hand chooses trumps (or NT) and part-score or game. 20–20 means a new deal.',
        'Rubber bridge: a game is 100 trick points below the line. The first side to win two games wins the rubber: 700 if 2–0, 500 if 2–1. A side with a game is vulnerable.',
        'Chicago: rounds of four deals. Deal 1 nobody is vulnerable, deals 2 and 3 the dealer’s side, deal 4 both. Each game scores 300 (500 vulnerable) at once; part-scores carry over, and an unfinished part-score is worth 100 after deal 4.',
        'Duplicate: the same cards are played at another table. You score IMPs for how much better (or worse) you do. Boards follow the standard 16-board cycle of dealers and vulnerability.',
        'Bridge for two: you and a friend are partners against two computer players.',
      ] },
    ],
  },
  {
    title: 'Scoring table',
    blocks: [
      'Trick points for each trick over six that you bid and make:',
      { table: [['Strain', 'Each trick'], ['♣ ♦ (minors)', '20'], ['♥ ♠ (majors)', '30'], ['NT', '40 first, then 30']] },
      'Doubled: trick points ×2. Redoubled: ×4. Making a doubled contract adds 50 (redoubled 100).',
      { table: [['Bonus', 'Not vul.', 'Vul.'], ['Part-score (under 100)', '50', '50'], ['Game (100+)', '300', '500'], ['Small slam (12 tricks)', '500', '750'], ['Grand slam (13 tricks)', '1000', '1500']] },
      { table: [['Overtricks', 'Not vul.', 'Vul.'], ['Undoubled', 'trick value', 'trick value'], ['Doubled', '100 each', '200 each'], ['Redoubled', '200 each', '400 each']] },
      { table: [['Undertricks', 'Not vul.', 'Vul.'], ['Undoubled', '50 each', '100 each'], ['Doubled: 1st', '100', '200'], ['2nd and 3rd', '200 each', '300 each'], ['4th and more', '300 each', '300 each']] },
      'Redoubled undertricks score twice the doubled amounts.',
      'Rubber bridge only: honours. 4 of the 5 top trumps (A K Q J 10) in one hand score 100, all 5 score 150, and all four aces in one hand at no trumps score 150.',
      'XP: every hand +10, a hand your team won +15, a contract your team declared and made +5, a slam made +25. Level = ⌊√(XP ÷ 40)⌋ + 1.',
    ],
  },
  {
    title: 'Common conventions',
    blocks: [
      { bullets: [
        'Stayman: after partner opens 1NT, 2♣ asks "do you have a four-card major?". Opener bids 2♥ or 2♠, or 2♦ with neither.',
        'Jacoby transfers: after 1NT, 2♦ shows five or more hearts and 2♥ shows five or more spades. Opener bids the next suit up, so the strong hand becomes declarer.',
        'Blackwood: 4NT asks partner how many aces they hold, on the way to a slam. Replies: 5♣ 0 or 4, 5♦ 1, 5♥ 2, 5♠ 3.',
        'Takeout double: a double of an opening bid at a low level, before your partner has bid, asks partner to choose one of the other suits.',
        'Weak two: an opening 2♦, 2♥ or 2♠ shows a good six-card suit and only 6–10 points. 2♣ is kept for very strong hands.',
      ] },
      'The computer players use these conventions too, along with 1NT openings of 15–17 and 2NT of 20–21.',
    ],
  },
  {
    title: 'Playing with friends',
    blocks: [
      'Every account has a 6-digit Player ID. Share yours and add friends by theirs; they accept or decline your request.',
      'Invite a friend from the Friends tab: this makes a table and sends them an invite. Friends can also join with the table’s 4-letter code.',
      'Empty seats are filled by computer players. If someone loses connection, a computer plays for them after 15 seconds until they come back.',
      'Online play arrives in an update soon.',
    ],
  },
];

export default function HowToPlay() {
  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <BackHeader title="How to play" />
      <Accordion sections={SECTIONS} />
    </Screen>
  );
}
