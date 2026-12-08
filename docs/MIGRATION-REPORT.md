# Migration Report: Phases 1–9

Status as of 2026-12-07. The Phase 0 audit is in `PHASE-0-AUDIT.md`.

## 1. Source coverage

The uploaded HTML stops at line 4205. The following were **rebuilt** from what the
original references (dictionary keys, engine phases, function names), not migrated
line by line. Their look and behaviour may differ from your originals:

- Gameplay modals: color picker, swap target, Wild +4 challenge, drawn-card play/keep, round/match result (standings + remaining hands).
- Lobby room: player list, host/ready badges, copy code, ready toggle, add/remove bot, start, leave.
- Stats screen, Settings screen and in-game settings modal, QA runner UI.
- App bootstrap.

If you send the complete file, these can be compared against the original and
aligned.

## 2. Fixes applied (audit IDs)

| ID | Fix |
|---|---|
| D2 | Player id is per tab (sessionStorage), not shared through localStorage. Duplicated tabs are detected (`ID_CHECK`) and get a new id. Two tabs can now really play together. |
| D3 | Every move is validated, animated with input locked, then committed with `expectedVersion`. A stale move is rejected instead of overwriting newer state. Bots re-check the version after their flight. |
| D4 | Heartbeats every 2 s. A silent human (7 s) is played by the host's bot AI and shown as "Offline". A silent host is replaced by the next connected human. A reloaded tab rejoins its lobby and match. Leaving mid-match turns the seat into a bot seat instead of stalling the game. |
| D5 | The host tab is authoritative: clients send intents and only the host applies actions and writes the lobby. The localStorage listing never contains hands. |
| D6 | Stats split into rounds and matches. Each tab records its own result once per round (de-duplicated). Old v2 stats are migrated. |
| D7 | A Custom card as the last card applies its draw before scoring, like Draw Two and Wild +4. |
| D8 | Official catch window: a forgotten UNO can be caught only until the next player acts. A player dealt 1 card by Shuffle is protected. |
| D9 | The starting seat rotates each round. An initial Wild shows "X chooses the starting color" instead of a fake "red". |
| D10 | Tailwind compiled (no CDN). The turn pulse animates opacity/transform on a pseudo-element (no infinite box-shadow animation). No `filter` transitions on cards. `backdrop-filter` removed from seats and emotes. Seats are absolutely positioned (no left/top transitions). The discard pile is keyed by card id. |
| D11 | Card names, the "deck" actor, options, lobby errors, tooltips, rules and results are localized. Log lines are stored language-neutral, so switching language re-translates the current event. |
| D12 | Corner indices are SVG (no Unicode glyphs). Action badges use localized words. |
| D13 | An initial Draw Two gets a penalty flight after the deal. |
| D14 | The music loop runs only while audible after the first user gesture. Animations and timers are cancelled on leave. |
| D15 | No inline `onerror`; names are rendered as text; Clipboard API instead of `execCommand`. |
| D16 | Emote bubbles re-anchor on resize. |
| New | **Bug found by simulation:** the UNO catch window stayed open after the 1-card player drew again, so a bot attempted an invalid catch. Fixed in the engine and covered by a regression test. |

Design change, noted for transparency: the card back and face frame were
redesigned with an original emblem and panel. Colors, numbers, action symbols and
card layout logic are unchanged.

## 3. Test results

**Engine (`npm test`): 20/20 pass.** Covers:
- deck generation and card distribution (2/4/10 players);
- turn rotation, Reverse (2p and 4p), Skip, Draw Two;
- Wild color selection with invalid-actor/color rejection;
- Wild +4: bluff caught, failed challenge, accept;
- drawing, play-or-keep, recycling;
- UNO call and the catch window, including the 2p Skip regression;
- scoring, winning and single-round, last-card effects, next round / new match;
- invalid actions and stale versions; Swap and Shuffle;
- seat geometry;
- **1000 full bot rounds (2–10 players, both decks)**: no rejected bot move, constant card count, every round terminates.

Seat win distribution over 600 bot games per size is even (for example 304/296 at
2 players and 148/156/140/156 at 4).

**Browser runs (Chromium, the same source bundled with esbuild + Tailwind 4):**

| Scenario | Result |
|---|---|
| Bot rounds at 2, 3, 4, 6 and 10 players, classic and extended | All finished; card count constant at every step; 0 console errors |
| Hand DOM stability (2/3/6/10-player runs) | 10,660 hand-card nodes kept vs 59 created; the created ones are newly drawn cards (no remounts) |
| Two tabs: create, list, join, ready, add bot, start | Pass; distinct ids; both tabs show the same state version and hands |
| Emote sent in host tab | Bubble appears in guest tab |
| Language switch in game | Pass (UI switches to Indonesian) |
| Guest reload mid-round | Rejoins the same match |
| Host tab closed during round 2 | Guest became host after 7.3 s; match continued (40 → 98 versions); host seat marked offline and played by bot AI |
| 10 players, normal animation speed, 20 s with 18 emotes | Frame time p50/p95 16.7 ms, p99 33 ms, 0 long tasks (headless software rendering) |
| Phone 390×844 at 4/5/8 players | Seats arranged around the piles; no overlap with the cards |

## 4. Not verified here (please run locally)

The build machine had **no npm registry access**, so `next`, `eslint` and the real
`@types/react` could not be installed. As a result:

- `npm run typecheck` ran **with stand-in React/Next type stubs**. The logic is
  strictly typed, but JSX prop types are only checked once you run `npm install`
  and then `npm run typecheck`.
- `npm run lint` and `npm run build` (the real Next build) have **not run**. The UI
  was exercised from the same source through an esbuild bundle with a
  `next/navigation` stand-in, so App Router specifics (routing, `next/font`) still
  need one local `npm run check`.
- No `package-lock.json` was generated.

## 5. Known limitations

- (Superseded by Update 2: online cross-device play is now available.) In the
  same-browser fallback, tabs share the saved display name, and hands travel inside the
  shared state.
- Reloading during a bot match ends that match, as in the original. Lobby matches
  survive reloads.
- Avatars load from DiceBear and need internet. Without it, initials are shown.
- "UNO" is a Mattel trademark. If you plan a public release, consider a different
  product name.

---

## Update 2 (2026-12-07): penalty modes, online multiplayer, stacking

### Penalty modes
| Mode | Draw Two | Wild +4 | Failed challenge | Decks |
|---|---|---|---|---|
| Normal | +2 | +4 | 6 | 1 (108 / 112 extended) |
| Extreme | +4 | +8 | 12 | 2 (216 / 224) |
| Super Extreme | +8 | +16 | 24 | 3 (324 / 336) |

Penalty cards carry their printed amount (`value`) so the face, labels and log show +4/+8/+16.
Scoring is unchanged (Draw Two 20, Wild +4 50 points). UNO-catch stays +2.

### Online multiplayer (cross-device)
- `server/roomManager.ts` runs the engine on the server. Clients send intents with the state
  version they saw, and the server validates each one.
- Every player receives a personal view: other hands and the draw pile are replaced by counts
  until the round ends, and the drawn-card id of another player is hidden.
- Each browser tab has a player id plus a secret (sessionStorage); the server binds the id to the
  secret, so ids cannot be hijacked. A reload or network drop reconnects to the same seat.
- A disconnected player's turns are played by the server's bot AI; host controls move to the next
  connected human. Rooms with nobody connected pause their bots and are deleted after 10 minutes.
- `NEXT_PUBLIC_MULTIPLAYER=auto` (default) probes the server once and falls back to the
  same-browser mode if no server answers (e.g. `npm run dev:local`).

### Stacking house rule (Extended deck, default off)
- Same number, any colors (for example 7 green + 7 blue + 7 red): the first card must be
  playable and the last card sets the color.
- Same action, effects added: 2 Skips jump 2 players, 2 Reverses cancel out (in 2-player each
  acts as Skip), 2 Draw Twos give +4 (Normal).
- Penalty passing: the player hit by +2/+4 may answer with Draw Two (on a Draw Two) or Wild +4;
  the growing total moves to the next player, who stacks again or takes it.
- With stacking on, Wild +4 cannot be challenged (a challenge and a stack cannot both apply).
- UI: tapping a card that has partners starts a selection; partners light up, the order is
  numbered, and "Play N cards" or "Cancel" confirms. An incoming stack shows a banner with "Take +N".
- Bots dump same-number/action groups 75% of the time and always pass a penalty when they can.

### Tests (this update)
- Engine 26/26: added deck sizes and printed values per mode, Extreme/Super Extreme penalties
  and challenge, stacking off rejection, same-number group, Skip x2, Reverse x2, penalty chain
  +2+2 -> +2 -> Wild +4 -> accept (total 10), and the 1000-round bot simulation now covering
  every mode with stacking on and off.
- Server 3/3: create/list/join/start, hidden hands and draw pile, non-host start and foreign
  action rejected, a full round with 2 humans + bot (constant card count), hands revealed at the
  end, id hijack rejected, disconnected seat played by the server, reconnect restores the seat,
  lobby reload grace, empty-room deletion.
- Browser over a real WebSocket, two separate browser contexts (desktop + phone, no shared
  storage): room listed and joined from the other device, Extreme + Stacking chips shown,
  other hands hidden, guest reload rejoins mid-round, both devices end on the same version,
  host leaves -> guest becomes host and the server plays the empty seat. 0 page errors.
- Stacking UI: 3 sevens selected and played in order (`evPlayedMany`, discard g7, b7, r7);
  incoming +8 banner, stacking +8 passed +16 to the next player, who took it.
- Same-browser fallback regression (two tabs, failover, reconnect): still passes.

### Not verified here
Same as before: `next build`, ESLint and React/`ws` type packages could not be installed in
this environment; please run `npm install && npm run check`. The custom server
(`server/index.ts`) was exercised through the same `RoomManager` behind a plain Node WebSocket
server; its Next.js integration is the standard custom-server API and needs one local run.


## Update 3 (2026-12-07): dealer, dealer quiz, Nusantara events, Extreme rules

### What changed
- Engine: `pickFirstDealer` (high-card draw, ties redraw), dealer rotation across rounds and
  matches, `QUIZ_ANSWER` and `TIMEOUT` actions, absolute deadlines (`quiz.deadline`,
  `turnDeadline`, `playStartsAt`), eliminations with last-player-standing, events, and
  `rulesOf(config)` which applies the per-rule Extreme toggles over `MODE_RULES`.
- Quiz content: `src/engine/quiz/` (math generator at 3 difficulty levels, ~66 original
  bilingual Nusantara trivia questions).
- Authority: the server (online) or host tab (local) fires `TIMEOUT` when a deadline passes;
  clients cannot send it. `redactGame` hides the quiz answer (-1) and, with the hidden-counts
  rule, other players' card counts until they hold one card.
- UI: dealer reveal, quiz panel, turn countdown, dealer/OUT badges, event banner, setup
  checkboxes (`cfg-quiz`, `cfg-events`, `cfg-x-*`).

### Tests (this update)
- `npm test`: 36 pass (32 engine incl. a 1000-round bot simulation across all modes, 4 server).
  The simulation checks that the total card count never changes, no player has an empty hand
  mid-round, and losers are charged exactly round(hand points x rate).
- Browser (Playwright, same bundle): Super Extreme with bots (reveal, quiz in ID and EN,
  timeouts, events, eliminations, negative scores, dealer rotation into a new match), stacking UI,
  same-browser multiplayer with host failover, and two-device online play (answer key and
  counts hidden on the guest, reload rejoin, host transfer). 0 page errors.

### Not verified here
- `next build` and `next lint` (no network for installing packages here). Run `npm run check`.

### Known notes
- Super Extreme rounds can be worth several hundred points, so a 500 target can end in one round.
- If a Shuffle card pools fewer cards than players, some players can end up with no cards;
  not seen in simulation, not handled specially.


## Update 4 (2026-12-07): dealer pick, pacing, challenge explanation, events schedule, mobile UX

- First dealer: players pick face-down cards (`PICK_DEALER_CARD`, `state.dealerPick`), reveal,
  tie re-pick, then the deal; no quiz in that round. Redacted online until the flip.
- Nusantara events: schedule via `eventCountdown` (now a random 3-10 laps, see update 5), `activeEvent` for
  1 lap, no repeats; table tint + `EventStrip`.
- `lastChallenge` + `ChallengeResultPanel`; turn clock paused for it.
- Bot pacing `botThinkMs` (shared by host tab and server); `turnTimerFor` (relaxed vs bots);
  `TURN_GRACE_MS` on every turn clock; "Your turn!" cue with vibration.
- Mobile: compact header, bottom-sheet dialogs (color / drawn card docked above the hand),
  hand that fits itself to the width, larger cards on tall phones, smaller seats at 7+ players.
- Tests: 41 pass (new: event schedule, dealer pick, challenge result, timer, online pick).
  Browser runs at 360x740 and 390x844 (4/6/10 players), two-device online, same-browser
  multiplayer: 0 page errors, no horizontal overflow.


## Update 5 (2026-12-08): stacking fixes

- Bug: with 3 players a stack of 2 Skips jumped both opponents and gave the turn back to
  the same player (265 times in 300 simulated 3-bot rounds). Skips now jump at most
  (players - 2); with 2 players left Skip/Reverse = go again, explained in the log.
- Pasar Malam puts sold cards at the bottom of the discard pile (the visible top 3 cards
  are always the real play order).
- Stacked plays animate card by card (`visualStore.landed`, `stackShow` caption);
  bots end a stack on the color they hold most of.
- Nusantara events: random 3-10 laps between events.
- Tests: skip cap, Pasar Malam pile order, random event gaps, and a simulation check that a
  Skip stack never loops back with 3+ players.
