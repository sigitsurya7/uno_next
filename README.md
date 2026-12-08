# UNO Multiplayer Table (Next.js)

Next.js 15 (App Router) + TypeScript + Tailwind CSS 4 rebuild of the single-file
`uno_multiplayer_card_game.html`. 2–10 players, bots, same-browser lobbies,
animated dealing, 12 emotes, EN/ID, stats, and an in-app QA test runner.

## Run locally

```bash
npm install
npm run dev          # Next.js + WebSocket server on http://localhost:3000
```

Open the URL on two devices on the same network (use your computer's LAN IP, e.g.
`http://192.168.1.10:3000`), create a lobby on one and join with the code on the other.
`npm run dev:local` runs plain `next dev` without the game server (lobbies then only
work between tabs of the same browser).

Quality gates:

```bash
npm run typecheck    # tsc --noEmit (strict)
npm run lint         # eslint (next/core-web-vitals + typescript)
npm test             # engine + server tests (node:test via tsx)
npm run build        # production build
npm run check        # all of the above
```

## Game options

- **Penalty mode** (all games): Normal (+2 / +4, 1 deck) · Extreme (+4 / +8, 2 decks) ·
  Super Extreme (+8 / +16, 3 decks). A failed Wild +4 challenge costs both amounts added together (6 / 12 / 24).
- **Stacking house rule** (checkbox in the Extended deck's house rules, off by default):
  play several cards with the same number or the same action at once (effects add up),
  and pass +2/+4 penalties on. With stacking on, Wild +4 cannot be challenged.
- **Dealer**: in the first round every player picks one face-down card from a spread
  (10 s; no pick = random card). The cards flip together and the highest deals; ties pick
  again among the tied players. Nothing is dealt and there is no quiz in that round.
  The dealer then moves one seat each round and carries on into new matches; the player
  to the dealer's left starts. Works with bots, same-browser rooms and online rooms (card
  values stay on the server until the flip).
- **Dealer quiz** (checkbox "Dealer quiz", on by default, from round 2): while cards are dealt, the dealer
  answers up to 3 multiple-choice questions (mixed arithmetic such as `1 × 3 + 5`, or
  Nusantara trivia). Everyone sees the quiz; only the dealer answers. A wrong answer moves
  to the next question. Correct on question 1 / 2 / 3 = +7 / +5 / +3; three misses cost
  7 / 14 / 28 points (Normal / Extreme / Super Extreme). Bots answer about 70% correctly.
  The answer key never leaves the server in online rooms.
- **Nusantara events** (checkbox; off by default in Normal, on in Extreme modes): one event
  after a random 3-10 laps of turns, never the same one twice in a row; it stays for 1 lap with a
  colored table and a strip explaining it (and a "next event in N laps" pill otherwise). Gempa
  (hands pass to the next player), Banjir (everyone draws 2), Mudik (direction flips),
  Pasar Malam (everyone discards their highest number card), Kemarau (only the active
  color can be played for one lap).
- **Stacked plays** land card by card (each one stays on the pile before the next flies)
  with a caption such as "Nova stacks: Green 8 -> Blue 8"; the first card must match the
  pile and the last card sets the color. Stacked Skips never send the turn back to the
  player who played them (3+ players); with 2 players left, Skip / Reverse mean "go again"
  and the log says why.
- **Wild +4 challenge result**: everyone sees who was right and why (the old color, the
  penalty, and the challenged player's cards of that color as proof when the bluff is caught).
- **Extreme rules** (each one a checkbox in setup, all on by default; Normal has none):

  | Rule | Extreme | Super Extreme |
  |---|---|---|
  | Turn timer (timeout draws) | 15 s (20 s vs bots), draw 2 | 8 s (12 s vs bots), draw 4 |
  | Missed UNO penalty | +4 | +8 |
  | Quiz timer / difficulty | 8 s, harder | 6 s, hardest |
  | Losers lose share of own hand points | 50% | 75% |
  | Last card must be a number card | yes | yes |
  | Opponent card counts hidden until 1 card | yes | yes |
  | Hand limit (over it = out of the round) | 30 | 25 |

  Turn clocks start after card animations (+1.2 s grace) and pause while a challenge result
  is shown. Bots think 1.5-3 s per turn (about 1 s with a single option).

  Scores can go negative in Extreme modes (Normal stops at 0). An eliminated player's
  cards go back into the deck; if only one player is left, they win the round.

## Deploy (online multiplayer)

Online play needs a long-running Node process (WebSockets), so use a host that runs
servers: a VPS, Railway, Render or Fly.io, or Docker.

```bash
npm install && npm run build
PORT=3000 npm start          # Next.js app + WebSocket server at /ws on one port
```

- **Docker:** `docker build -t uno . && docker run -p 3000:3000 uno`
- **Behind nginx:** proxy `/ws` with `Upgrade`/`Connection` headers (WebSocket) and serve over HTTPS (the client uses `wss://` automatically).
- **Vercel + separate WS host:** Vercel cannot hold WebSockets. Deploy the app to Vercel with
  `NEXT_PUBLIC_WS_URL=wss://your-ws-host/ws`, and run `npm run start:ws` (WebSocket only) on a server.
- `ALLOWED_ORIGINS` restricts which sites may connect. See `.env.example`.
- Health check: `GET /healthz` returns room and connection counts.

Rooms live in the server's memory: restarting the server ends running matches. Run a
single instance (or add sticky sessions plus shared storage before scaling out).

## Architecture

```
src/
├── app/                 routes: / (entry+menu), /profile, /bots, /lobby/{create,join,room}, /game, /stats, /settings
├── engine/              PURE game logic, no React/DOM/i18n
│   ├── types.ts         Card, GameState, Phase, PendingAction, GameAction, GameEffect, LogEvent
│   ├── cards/           deck (108 classic / 112 extended), seeded shuffle, sort
│   ├── rules/           playability, Wild +4 legality
│   ├── turns/           turn order, acting player
│   ├── scoring/         official points, match end
│   ├── core/reducer.ts  applyAction(state, action, {expectedVersion}) → {state, effects} | {error}
│   ├── bots/            bot AI (original heuristics)
│   ├── layout/          perimeter seat geometry (2–10 players)
│   └── selfTests.ts     20 regression tests (npm test + Settings → Run QA Self-Tests)
├── store/               tiny external stores (useSyncExternalStore + selectors; no extra deps)
│   ├── gameStores.ts    gameStore (authoritative) | visualStore (animation-only) | lobbyStore
│   └── appStores.ts     settings, profile (per-tab id), language
├── services/
│   ├── gameSession.ts   orchestration: validate → lock input → animate → commit (versioned) → effects
│   ├── animation.ts     Web Animations API overlay (card flights, badges, UNO shout, confetti)
│   ├── multiplayer/     facade + 2 backends: online (WebSocket, server-authoritative) and
│   │                    same-browser fallback (BroadcastChannel, host tab authoritative)
│   ├── emotes.ts        emote bubbles/feed/cooldown/bot reactions
│   ├── audio.ts         Web Audio SFX + lounge music
│   ├── stats.ts         rounds + matches (migrates the old v2 stats)
│   └── storage.ts, toast.ts
├── components/          screens, game table (HUD, seats, centre, hand, modals), cards, emotes, shared UI
├── localization/        en.ts, id.ts (typed key parity), formatters for log events and card names
server/
├── index.ts             Next.js + WebSocket server on one port (or WS_ONLY=1)
├── roomManager.ts       rooms, engine validation, bots, hidden hands, reconnect, host transfer
└── __tests__/           server tests with fake sockets
├── hooks/               narrow selectors, navigation
└── utils/
```

Data flow for every move:

```
UI click ─► gameSession.perform(action)
              ├─ preview: engine.applyAction(current)    (rejects invalid moves; shakes the card)
              ├─ lock input, fly the card (WAAPI overlay; React is not involved)
              ├─ host / bot match: applyAction(current, {expectedVersion}) → commit
              │  lobby client:     send intent → host validates → broadcasts the new state
              └─ effects → audio, penalty flights, badges, emotes, stats
```

Animation state (`visualStore`: dealing, visible card counts, busy lock) never
touches the authoritative `GameState`.

See `docs/PHASE-0-AUDIT.md` (audit) and `docs/MIGRATION-REPORT.md` (what changed,
test results, limitations).


## Capsa Susun (vs bots)

Menu > Capsa Susun. 2-4 players, 13 cards each, arranged into front (3), middle (5) and back (5);
back >= middle >= front or the hand is dead. Rows are compared with every opponent (+1/-1),
a 3-row sweep doubles, bonuses for strong rows, special hands (Dragon +13, six pairs / three
flushes / three straights +3) win outright. Everyone starts with 1000 play chips (no real money),
1 point = 10 chips; whoever runs out leaves the table. 60 s to arrange (tap two cards to swap,
"Arrange for me"), rows revealed one by one. Engine in `src/games/capsa` (pure, tested).

UNO card explanations: hover a card (desktop) or hold it (phone). Big hands get arrow buttons,
a thick scrollbar, mouse-wheel scrolling and a Sort toggle.
