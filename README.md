# Easy Bridge

Contract bridge for iPhone and Android: play against the computer or with friends,
with the full official rules and scoring.

## Layout

| Folder | What it is |
|---|---|
| `engine/` | The rules engine, in plain TypeScript: dealing, auction, play, every scoring method, IMPs, XP, and the computer players. The app and the server both use it. |
| `app/` | The Expo (React Native) app *(stage 2)* |
| `functions/` | Firebase Cloud Functions, the game server *(stage 3)* |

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
