# Easy Bridge

Contract bridge for iPhone and Android: play against the computer or with friends,
with the full official rules and scoring.

## Layout

| Folder | What it is |
|---|---|
| `engine/` | The rules engine, in plain TypeScript: dealing, auction, play, every scoring method, IMPs, XP, and the computer players. The app and the server both use it. |
| `app/` | The Expo (React Native) app |
| `supabase/` | The server (Supabase): the database with its access rules (`migrations/`) and the Edge Functions that deal, check and score hands (`functions/`) |
| `scripts/` | `build-functions.mjs` bundles the engine for the Edge Functions |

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

What works so far:

- Playing against the computer in every type of bridge, with hints, undo, last trick, play-out, score sheets, all four hands after the deal, XP and levels, sound, vibration, settings, How to play and The cards.
- Accounts (name, phone number and password), Player IDs, and XP and stats checked by the server.
- Friends: add by Player ID, requests to accept or decline, and a leaderboard.
- Online play: open a table, invite friends or give them its 4-letter code, and play with the computer in any empty seat. If someone loses their connection, the computer plays for them after 15 seconds until they come back.

## Phone apps and the stores

The apps are built on Expo's servers (EAS Build), started from GitHub, so nothing has to be installed on a computer.

- `app/eas.json`: build profiles. `preview` makes a test app you install straight onto a phone (an APK for Android); `production` makes builds for the App Store and Google Play.
- `.github/workflows/app.yml`: run it by hand from GitHub › Actions › "Phone apps" › Run workflow, choosing the phones, the profile and whether to send the build to the stores. It needs the `EXPO_TOKEN` repository secret (expo.dev › Account settings › Access tokens). For iPhone builds it can also use an App Store Connect API key: `ASC_API_KEY` (the contents of the .p8 file), `ASC_KEY_ID`, `ASC_ISSUER_ID` and `APPLE_TEAM_ID`.
- Push notifications: the app saves its push address after asking permission; the database sends a notification through Expo when a friend invites you to a table, asks to be friends or accepts your request (`supabase/migrations/20261227000000_push.sql`). They only work in the store or preview apps, not on the web or in Expo Go.
- Store text, privacy answers and screenshots: `docs/store/`. The privacy policy and support pages are `app/public/privacy.html` and `app/public/support.html`, published with the web version.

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
- **Online tables** (`online.ts`, `tables.ts`, `tableService.ts`): who plays each seat, what each player may see, turning the table so every player sits South, and every request the `table` server function handles.

## Server (Supabase)

Accounts, Player IDs, XP and stats live in Supabase. The server deals every
hand against the computer and keeps the cards secret. When the hand ends, the
phone sends its calls and cards. The server replays them with the same engine
and checks that every move is legal and that every computer move is the one
the computer would really make. Only then does it score the hand and award
XP, so XP can't be made up on the phone.

- `supabase/migrations/`: tables and their access rules:
  - Players can read their own profile, their friends' and those of players they have a request with, and change only their own name.
  - Friend requests, answers and removals go through database functions that check the rules.
  - Online tables: players can see the tables they sit at or are invited to. The game itself, with every hand, is in `table_games`, which no player can read; the server sends each player only their own cards, plus dummy once it is face up.
  - XP and stats change only through the server.
- `supabase/functions/`: `sign-up` (name, phone number and password; no e-mail or text messages), `start-solo-hand`, `finish-solo-hand`, `delete-account`, and `table`, which runs online tables: it deals, checks every call and card, moves for computer seats and absent players, scores, and awards XP to each player.
- `.github/workflows/supabase.yml` deploys both on every push to `main`. It
  needs three repository secrets: `SUPABASE_ACCESS_TOKEN`,
  `SUPABASE_PROJECT_REF` and `SUPABASE_DB_PASSWORD`.
- The app reads the project URL and its public key from `app/src/config.ts`
  (or `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_KEY`). Without them
  it runs with no accounts and keeps progress on the phone.

Check the functions locally with `npm run check:functions`.
