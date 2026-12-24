# Easy Bridge

Contract bridge for iPhone and Android: play against the computer or with friends,
with the full official rules and scoring.

## Layout

| Folder | What it is |
|---|---|
| `engine/` | The rules engine, in plain TypeScript: dealing, auction, play, every scoring method, IMPs, XP, and the computer players. The app and the server both use it. |
| `app/` | The Expo (React Native) app |
| `functions/` | Firebase Cloud Functions, the game server *(stage 3)* |

## Run the app on your phone (Expo Go)

You need [Node.js](https://nodejs.org) 20 or newer on your computer, and the **Expo Go** app on your phone
(App Store or Google Play). Phone and computer must be on the same Wi-Fi.

```bash
git clone https://github.com/Asher-de-Rauville/easy-bridge.git
cd easy-bridge
npm install
npm start
```

A QR code appears. On iPhone, scan it with the Camera app; on Android, scan it from inside Expo Go.
If your Wi-Fi blocks devices from seeing each other, run `npm start -- --tunnel` instead.

What works so far (stage 2): playing against the computer in every type of bridge, with hints, undo, last trick,
play-out, score sheets, all four hands after the deal, XP and levels, sound, vibration, settings, How to play and The cards.
Progress and settings are kept on the phone for now; accounts, friends and online play come in the next stages.

## Engine

```bash
npm install
npm test            # unit tests: bidding legality, tricks, every scoring rule, match flows, XP, computer players
npm run typecheck
```

What it covers:

- **Rules:** the 52-card deck; dealing one card at a time clockwise from the dealer's left; bidding legality (sufficient bids, Double and Redouble only of the opponents' calls); declarer (first of the side to name the strain); following suit; trumps; 13 tricks; dummy face up after the opening lead.
- **Scoring:** trick values, doubled and redoubled scores, overtricks, undertricks, insult, slams, game and part-score bonuses, honours, and the IMP table.
- **Game types:** Easy, Rubber, Chicago, Duplicate (16-board cycle), Minibridge, and Bridge for two.
- **Computer players, three levels:**
  - Bidding is natural point-count bidding with Stayman, Jacoby transfers, Blackwood, takeout doubles, weak twos and penalty doubles. Every call comes with a plain-English reason, which hints reuse.
  - Card play: Beginner uses rules of thumb; Normal and Expert look ahead over sampled layouts of the unseen cards. Expert also uses what the bidding showed.
- **Server replays:** every computer decision is deterministic for a given deal seed, so the server can replay a game and check it.
