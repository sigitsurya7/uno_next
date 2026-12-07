# UNO Rebuild: Phase 0 Source Code Audit & Migration Plan

**Source audited:** `uno_multiplayer_card_game.html` (single-file app: Tailwind CDN, vanilla JS, ~4,205 lines received)
**Date:** 2026-12-07
**Status:** Phase 0 is **partially complete, blocked on the missing end of the file** (see §0).

---

## 0. Coverage statement (read this first)

The uploaded file **stops at line 4205, in the middle of a line** inside `UIRenderer.renderLobbyRoom()`:

```
4205  <button id="btn-copy-code" class="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-
```

There is no closing `</script>` or `</html>`. Everything up to that line has been read in full. The following code is **referenced but not present**, so I have **not reviewed it** and make no claims about how it behaves:

| Missing symbol | Referenced at | What it almost certainly contains |
|---|---|---|
| Rest of `renderLobbyRoom()` | 4190 | Player list, ready badges, Add Bot, Start Match, Leave buttons |
| `bindLobbyEvents()` | 3837 | Ready toggle, add bot, start match (creates `gameState`, sets `status: 'playing'`), copy code, leave |
| `renderStatsScreen()` | 3839 | Stats UI over `StatsManager` |
| `renderSettingsScreen()` / `bindSettingsEvents(inGame)` | 3840 | Language, volumes, mute, animation intensity, card speed, reduce motion, auto-sort, emote settings, **QA test runner UI** |
| `openInGameSettingsModal()` | 3307 | Settings modal while in a match |
| `checkAndShowGameModals(st)` | 3549 | **Color picker, swap-target picker, Wild +4 challenge dialog, drawn-card play/keep dialog, round-over and match-over screens with leaderboard and remaining hands** |
| `bindBackToMenu()` | 3839, 4071, 4141 | Back button handler |
| App bootstrap | n/a | Probably `I18n.init()`, `loadProfile()`, `loadSettings()`, `MultiplayerSync.init()`, first `render()`, resize handler, outside-click to close the emote picker, and audio unlock on first gesture |

**Impact:** the gameplay modals are the only UI for Wild color choice, Wild +4 challenges, Swap targets and drawn-card decisions. Without them a human player cannot finish a Wild turn. **I need the complete file before the modal, stats, settings and lobby-room parts of this audit can be finalised.** Everything in §1 to §7 below is grounded in lines 1 to 4205. Items that depend on the missing code are marked **⟂ unverified**.

---

## 1. Application structure

One HTML file with Tailwind via the CDN runtime, Google Fonts (Fredoka and Plus Jakarta Sans), and one `<script>` holding 16 "modules", which are object literals on the global scope.

| # | Module | Lines | Responsibility |
|---|---|---|---|
| — | Utilities | 459–569 | safe localStorage, `escapeHTML`, ids, room codes, DiceBear avatar URLs, toasts, modal layer |
| 1 | `Icons` | 574–616 | Lucide-style inline SVG registry (38 icons) |
| 2 | `I18N_DICT` / `I18n` | 621–1009 | EN/ID dictionary (~170 keys each), `t()` interpolation, persisted language, browser-language default |
| 3 | `AudioEngine` | 1014–1126 | Web Audio oscillator SFX (10 cues) + procedural lounge-music loop |
| 4 | `EMOTE_LIST` / `EmoteArt` / `EmoteSystem` | 1131–1532 | 12 hand-drawn SVG emotes, picker popover, bubbles, feed, cooldown ring, bot emotes, cross-tab broadcast |
| 5 | `CardSystem` | 1537–1735 | Deck generator (classic 108 / extended 112), seeded shuffle, sort, labels, SVG card faces/backs |
| 6 | `ScoringSystem` / `StatsManager` | 1740–1832 | Official points, persistent stats + 12-entry history |
| 7 | `GameEngine` | 1837–2319 | Pure(ish) rules engine: clone → mutate → `{ok, state, effect, meta}` |
| 8 | `BotAI` | 2324–2368 | Bot decisions |
| 9 | `computeSeatLayout` | 2373–2430 | Perimeter seat geometry for 2–10 players |
| 10 | `AnimationEngine` | 2435–2647 | WAAPI card flights, deal sequence, penalty/swap/shuffle FX, UNO blast, confetti |
| 11 | `MultiplayerSync` | 2652–2834 | Lobbies over localStorage + BroadcastChannel (same browser only) |
| 12 | `AppState` + settings | 2839–2907 | Global mutable state, profile/settings persistence |
| 13 | `GameController` | 2912–3129 | Commits state, triggers FX/audio/stats, bot scheduler |
| 14 | `GameTableView` | 3134–3702 | Persistent DOM table with keyed reconciliation (the "anti-flicker" view) |
| 15 | `QAEngineTests` | 3707–3820 | 11 in-browser self-tests |
| 16 | `UIRenderer` | 3825–(missing) | Screens via `innerHTML` templates + event binding |

**Screens (state machine on `AppState.screen`):** `entry → menu → {create_lobby (mode create|bots), join_lobby → lobby, game, stats, settings}`.

---

## 2. Mechanic-by-mechanic behaviour (current source = source of truth)

### 2.1 Card data & deck
- Card = `{ id, color: 'red'|'blue'|'green'|'yellow'|'wild', type, value }`, `type ∈ number|skip|reverse|draw2|wild|wild4|swap|shuffle|custom`.
- Ids are `c_<n>_<color>_<type>_<value>`, unique per deck. (`createDeck` 1554)
- **Classic deck (108):** per color, one 0, two each of 1–9, two Skip, two Reverse, two Draw Two; plus 4 Wild and 4 Wild +4.
- **Extended (+4 = 112):** +1 Wild Swap Hands, +1 Wild Shuffle Hands, +2 Wild Custom.
- Shuffle is Fisher-Yates with an optional LCG seed (`shuffle` 1590), and the seed is used by the tests.

### 2.2 Setup & dealing (`createRoundState` 1867)
- Deals 7 cards round-robin from the end of the shuffled deck.
- First discard: Wild +4, Swap, Shuffle and Custom are pushed to the **bottom** of the deck and re-flipped (max 20 tries). A plain **Wild is allowed**.
- Initial card effects:
  - **Wild** → `phase: choose_color`, `pendingAction.type = 'initial_wild'`, and player 0 chooses. Until then `activeColor` is set to `'red'` and the start event says "red".
  - **Skip** → player 0 skipped, player 1 starts.
  - **Reverse** → 2 players: player 1 starts. 3+ players: `direction = -1`, last player starts.
  - **Draw Two** → player 0 draws 2 (no animation), player 1 starts.
- **Player 0 always starts and the order never rotates between rounds** (no dealer rotation).

### 2.3 Playability (`canPlayCard` 1943)
Any `wild`-colored card is always playable. Otherwise a card matches the **active color**, or number = number, or action type = action type.

### 2.4 Turn engine (`playCard` 1975)
Guards: must be current player; phase must be `playing` or `drawn_decision` (and in the latter only the drawn card); card must be in hand and playable.

| Card | Effect |
|---|---|
| Number | color set, next player |
| Skip | color set, skip 1 (2p: same player again) |
| Reverse | 2p: same player again. 3+: flip direction, next in new direction |
| Draw Two | next draws 2, UNO flag reset, skipped. **If it was the last card, the draw is applied, then the round ends** |
| Wild | → `choose_color` |
| Wild +4 | legality recorded **before** removal (`hadMatchingColor` = any other card of the active color), → `choose_color`, then → `challenge_wild4` for the next player |
| Swap (ext.) | → `choose_swap` → `choose_color` |
| Shuffle (ext.) | all hands pooled, shuffled, re-dealt starting with the next player, all UNO flags reset → `choose_color` |
| Custom (ext.) | → `choose_color`, then house rule: `draw3` (next draws 3 and is skipped) **or** `allDraw1` (every opponent draws 1, next player plays) |

**Emptying the hand** with anything except Wild +4 or Draw Two ends the round **immediately**, so the color pick, swap, shuffle or custom effect is skipped.

### 2.5 Wild +4 challenge (`resolveWild4Challenge` 2200)
- Accept → challenger draws 4 and loses their turn.
- Challenge and the play was illegal → **offender draws 4, and the challenger takes their turn normally**.
- Challenge and the play was legal → challenger draws **6** and loses their turn.
- If the +4 was the offender's last card, the round ends after an accepted or failed challenge. After a successful challenge the offender holds 4 cards and play continues.

### 2.6 Drawing (`drawCard` 2247, `keepDrawnCard` 2278)
Draw one card. If it is playable → `drawn_decision` (play it or keep it and end the turn). Otherwise the turn passes. If the pile is empty, the discard pile minus its top card is reshuffled (`ensureDrawPile` 1847). If both piles are exhausted, the turn just passes.

### 2.7 UNO declaration & catching
- `callUno` (2289): allowed when the hand has **≤ 2** cards (so pre-calling while holding 2 is supported) and not already called, **at any time, including off-turn**.
- The flag is cleared whenever the hand size after a play is not 1, and on any draw or penalty.
- `catchUno` (2299): any other player can catch someone with 1 card and no call, for +2. **There is no time window**: a player can be caught several turns later.
- Swap auto-sets `unoCalled = true` for whoever ends up with 1 card. Shuffle sets it `false` for everyone, so a player dealt 1 card is **immediately catchable**.

### 2.8 Scoring & end conditions
- Points: number = face value; Skip, Reverse and +2 = 20; Wild and Wild +4 = 50; Swap, Shuffle and Custom = 40.
- The round winner earns the sum of all opponents' hands. Match is won at `score ≥ target`, or after one round when the target is 0 ("Single Round").
- Next round keeps scores. "New match" after `match_over` resets scores to 0. Same seating, player 0 starts again.

### 2.9 Bot AI (`BotAI` 2326 + scheduler 3033)
- 650–1100 ms delay per action. Only the host runs bots in online lobbies.
- Order of preference: (1) resolve its own pending prompt; (2) **50%** chance to catch an un-called opponent (this uses its decision tick, then it decides again); (3) play the highest-point non-Wild card, otherwise a Wild; (4) draw.
- Always plays a drawn playable card. Challenges a +4 at a random **35%** rate. Picks the color it holds most of, and swaps with the opponent holding the fewest cards.
- Calls UNO about **80%** of the time when playing from 2 cards to 1.
- Bot names: Nova, Orion, Kira, Milo, Sora, Zane, Luna, Atlas, Vega (9, which is enough for 10 players).

### 2.10 Phases
`playing | drawn_decision | choose_color | choose_swap | challenge_wild4 | round_over | match_over`, with `pendingAction` carrying the context.

---

## 3. Supporting systems

**Multiplayer (Module 11).** "Online" lobbies are stored in `localStorage['uno_shared_lobbies_v2']` and pushed over `BroadcastChannel('uno_multiplayer_lobbies_v2')` and `storage` events. That only reaches **tabs of the same browser profile on the same origin**. There is no server and no network. Lobby features: 6-character code (no ambiguous characters), name, 2–10 capacity, deck, target, custom rule, public/private, public list (waiting and active within the last hour), join by code, host migration when the host leaves, lobby deleted when no humans remain. Each client applies its own actions with the engine and writes the **entire game state, including every hand**, back to the shared lobby. Hash-based dedup is in `dispatchLobbyUpdate`. The `connected` field exists but is never updated.

**Avatars.** DiceBear v9 URLs, one of 5 styles chosen by a seed hash, with initials fallback on load error. Shuffle Avatar is on the entry screen. Bots get seeded avatars. No uniqueness guarantee and no character picker beyond shuffling.

**Animation (Module 10 + CSS).** WAAPI flights in an `#fx-layer` overlay, a real deal sequence (cards fly deck → seat in round-robin, `visibleCounts` reveals hands progressively, the discard flips last, a **Skip Deal** button finishes it instantly, and session ids cancel stale deals), play/draw flights awaited before commit, penalty flights, swap cross-flight, shuffle implode/explode, UNO blast, confetti, shake on invalid play, hand-card enter animation, direction orbit spin, active-turn pulse. Speed setting (relaxed ×1.45, normal, fast ×0.55, instant), intensity (minimal skips the deal), gameplay-animations toggle, reduce motion (OS-detected default plus a `.reduce-motion` kill switch).

**Emotes (Module 4).** 12 SVG emotes (happy, laughing, crying, angry, surprised, thinking, cool, love, clapping, sleepy, facepalm, gg), each with its own CSS animation. 4×3 picker popover. Bubbles are anchored to the seat (seat-side aware offsets, clamped to the viewport), one bubble per player (a new one replaces the old), 2.6 s life. Corner feed of the last 3. Local cooldown (default 2 s, minimum 0.5 s) with an SVG ring. Event-id dedup (last 120), events older than 4 s dropped, bot reactions by context (penalty, swap, uno, win, bigplay) at 55% with a 4.5 s per-bot cooldown. Broadcast cross-tab, filtered by room code. Toggles: show emotes, show feed, cooldown.

**Audio.** SFX for click, deal, play, draw, action, penalty, uno, victory, error, emote, plus a 4-chord sine loop. Master, SFX and music volumes plus mute, persisted.

**Localization.** EN/ID, persisted in `uno_lang`, defaults to browser language, live switching in-game without remounting.

**Responsive.** CSS variables for card size at 3 breakpoints, compact seat presets under 680 px, scrollable hand, mobile Draw button.

**Persistence keys:** `uno_profile_v2`, `uno_settings_v2`, `uno_stats_v2`, `uno_lang`, `uno_shared_lobbies_v2`.

**QA self-tests (Module 15):** 11 checks: setup sizes, 2p Reverse, +2, illegal +4 challenge, UNO catch, recycling, Swap, scoring, keyed-hand DOM identity, emote catalogue/dedup/clamping, 10-player seat count. **Gaps:** no tests for legal-challenge +6, Skip, Shuffle, Custom, keep-drawn, turn-order rotation, round/match end, or invalid-action rejection. Test 1 asserts `>= 7`, not `=== 7`. The seat test only counts pods and does not check for overlap.

---

## 4. Defects & risks found (lines 1–4205)

Severity: **C** = critical (breaks a feature), **H** = high, **M** = medium, **L** = low.

| ID | Sev | Finding | Where |
|---|---|---|---|
| D1 | **C** | **Source file is truncated**, and the modals, stats, settings, lobby room and bootstrap are missing (§0). | EOF |
| D2 | **C** | **Two humans can never be in the same lobby.** The profile id is saved in `localStorage`, which every tab of a browser shares, and BroadcastChannel/localStorage cannot cross browsers. A second tab therefore has the host's id, and `joinLobby` finds it "already present" and adds nobody. ⟂ unverified only in case the missing bootstrap overrides the id per tab. | 2844, 2869–2887, 2767 |
| D3 | H | **Stale-state commits / no action lock.** `tryPlayCard`, `tryDraw` and the bot timer compute the next state, `await` a 240–260 ms flight, then commit, overwriting any state that changed in between (double-clicks, two fast card clicks that can put a played card back in hand, a catch landing during a bot flight, remote updates online). | 3331–3343, 3366–3386, 3057–3127 |
| D4 | H | **Online games stall on leave or disconnect.** `leaveLobby` removes the player from `lobby.players` but not from `gameState.players`, so play can wait forever on an absent player. Bots stop if the host leaves. No reconnection, and a refresh drops you out of the lobby. | 2802–2814, 3040 |
| D5 | H | **No authority in multiplayer.** Every client is trusted, writes full state including all hands, and the last write wins. Read-modify-write in `updateLobby` is not atomic. | 2788–2800 |
| D6 | M | **Stats count rounds as matches.** `recordMatchEnd` runs on every round win. Online, only the client that made the winning move records anything; other humans record nothing. "Highest Round" is really the best single-round score. | 3010–3023 |
| D7 | M | **Custom (and Shuffle/Swap) as a last card skips its effect**, unlike Draw Two and +4, which apply before scoring. Rule inconsistency that should be documented or decided. | 2004 |
| D8 | M | **Catch has no time window** (official UNO allows a catch only until the next player starts). Players dealt 1 card by Shuffle are instantly catchable. | 2299, 2083–2101 |
| D9 | M | Player 0 starts every round, with no dealer or first-player rotation. Initial Wild shows "Active color: red" before anyone has picked. | 1902–1938 |
| D10 | M | **Flicker and jank sources:** Tailwind **CDN runtime** (unstyled flash on load); `turnPulse` animates **box-shadow forever** on the active seat and the local avatar; `filter` transitions on every hand card; `backdrop-filter: blur` on up to 9 seat pods plus emote shells and the popover; `will-change` on every hand card; seats animate `left`/`top`; the discard pile rebuilds 3 cards with `innerHTML` on each play. | CSS 92–257, 3460–3471, 3578 |
| D11 | M | **Localization gaps:** card labels ("Skip", "Reverse", "Wild +4"…), the "Deck" actor, "N Players", "200 Points", the menu subtitle and footer, lobby error messages ("Lobby not found."…), and `title` attributes are English-only. Catch buttons and the Custom-rule event text keep the language in force when they were created. | 1616–1631, 1924, 4022, 4029, 2765–2769 |
| D12 | L | Corner symbols use Unicode glyphs (`⊘ ⇄ ★`), not SVG, which conflicts with the "no emoji or glyph icons" rule and renders inconsistently across fonts. | 1633–1646 |
| D13 | L | An initial Draw Two adds 2 cards to player 0 with no flight. The deal reveals 7, then the hand jumps to 9. | 1933–1937 |
| D14 | L | `AudioEngine.musicTimer` and `EmoteSystem` RAF are never torn down on exit. The music interval runs (silently) before the AudioContext exists. | 1105–1125 |
| D15 | L | `deckVariant` from shared storage is interpolated without escaping, an XSS vector between tabs. Inline `onerror=` in `avatarHTML` will break under a strict CSP. `document.execCommand('copy')` is deprecated. | 4131, 513, 526 |
| D16 | L | Emote bubble position is computed once and does not follow layout changes such as resize or seat moves. | 1382 |
| D17 | L | Comments disagree with the code ("non-Wild4 / non-Swap" vs `draw2`; "6–10 players" vs 5-opponent arc), which shows intent was not documented. | 2003, 2412 |

---

## 5. Feature inventory

### PRESERVE (behaviour must stay identical)
- Entry screen: name (2–18 chars), DiceBear avatar with shuffle, persisted profile, edit profile.
- Main menu: Quick Play (4p classic 500), Create Lobby, Join Lobby, Play vs Bots, Statistics, Settings.
- Bot setup: 2–10 total players, classic/extended deck, target 0/200/500/1000, custom house rule (shown only for extended).
- Lobby: name, capacity 2–10, visibility, deck, target, custom rule, room code + copy, public list + refresh, join by code, host migration. ⟂ ready, add-bot and start pending the missing code.
- Full rules engine in §2, **including the current deviations** (D7, D8, D9) until you decide otherwise (§7).
- Extended cards: Swap, Shuffle, Custom (draw3 / allDraw1).
- Wild +4 challenge with legality recorded before removal; accept / win / lose outcomes (+4 / +4 to offender / +6).
- Drawn-card play-or-keep. UNO pre-call at ≤ 2 cards. Catch buttons per un-called opponent.
- Bot AI behaviour and timings (§2.9), host-only bot execution.
- Perimeter seating for 2–10 players (presets for 1–4 opponents, ellipse arc for 5–9), local player at the bottom, compact variants.
- Deal animation with Skip Deal, flights for play, draw, penalty, swap and shuffle, UNO blast, confetti, shake, direction orbit, active-turn indicator.
- Animation settings: intensity, card speed, gameplay toggle, reduce motion (with OS default).
- 12 emotes with art, animations, picker, cooldown ring, feed, dedup, staleness drop, bot reactions, settings.
- Audio: 10 SFX + music, master/SFX/music volumes, mute, in-game quick mute.
- EN/ID with persistence, browser default, live in-game switching.
- Stats: played, won, lost, win rate, total points, best round score, favourite card, last 12 matches, reset.
- In-app QA test runner in Settings (re-pointed at the new engine).
- Visual identity: felt table, wooden rail, card art, Fredoka + Plus Jakarta Sans, colour palette.

### REFACTOR (same behaviour, new structure)
- `GameEngine` → pure TypeScript reducer `applyAction(state, action) → { ok, state, events[] } | { ok: false, error }`, with no I18n or DOM access (today `chooseWildColor` calls `I18n.t` inside the engine, line 2186; events will carry keys and params instead).
- `GameController` → a thin orchestrator that turns engine events into animation, audio and stats.
- `GameTableView` keyed reconciliation → React components with stable `key`s and memoised seats and cards (the same anti-flicker goal, achieved idiomatically).
- `AnimationEngine` → an imperative WAAPI service in a portal, driven by an event queue and separate from authoritative state. "Visual state" (dealing, `visibleCounts`, discard revealed) moves into its own small store.
- `MultiplayerSync` → a `Transport` interface with a `BroadcastChannelTransport` that preserves today's cross-tab model.
- `UIRenderer` innerHTML templates → components. `Icons` → typed SVG components. `I18N_DICT` → typed dictionaries (key parity checked at compile time).
- localStorage helpers → `services/storage.ts`, same keys, plus a versioned migration.
- `QAEngineTests` → Vitest suites, with the same cases also bundled for the in-app runner.

### IMPROVE (only after parity is reached, each one listed for approval)
- D2 fix: per-tab session identity, so cross-tab multiplayer actually works.
- D3 fix: action queue, input lock during flights, and versioned compare-and-set commits.
- D4/D5: host-authoritative turns (clients send intents, the host validates, applies and broadcasts), leave/disconnect handling, reconnection by lobby code.
- D6: separate round and match statistics.
- D10: compile Tailwind; drive the active-turn pulse with `transform`/`opacity` on a pseudo-element; drop `filter` transitions; limit `backdrop-filter`.
- D11/D12: full localization (card names, errors, options), SVG corner symbols.
- D13–D16: penalty flight on the initial +2, teardown of timers and RAFs, escaping, React-safe avatar fallback, Clipboard API, emote re-anchoring.
- Optional, never mandatory: real network multiplayer through a WebSocket transport behind the same interface.

---

## 6. Target architecture & migration plan

**Stack:** Next.js (App Router) + TypeScript (strict) + React + Tailwind (compiled). Dev only: Vitest, ESLint, Testing Library. **No state library is needed**: a small external store with `useSyncExternalStore` is enough, so no Zustand or Redux dependency.

```
src/
├── app/                      layout.tsx (fonts, providers), page.tsx (entry/menu),
│                             bots/, lobby/create, lobby/join, lobby/[code], game/, stats/, settings/
├── engine/                   ← pure, no React/DOM/I18n
│   ├── types.ts              Card, Player, GameState, Phase, PendingAction, GameAction, GameEvent
│   ├── cards/deck.ts         createDeck, shuffle (seeded), sortHand
│   ├── rules/                canPlay, wild4Legality, actionCards (skip/reverse/draw2/wild/swap/shuffle/custom)
│   ├── turns/                nextIndex, turn advance
│   ├── core/reducer.ts       applyAction(state, action) – single entry point
│   ├── scoring/              cardPoints, roundScore, matchEnd
│   ├── bots/botAI.ts         decideMove (same heuristics, injectable RNG)
│   └── __tests__/
├── store/                    gameStore (authoritative), visualStore (deal/visible counts), settings, profile
├── services/                 storage, audio, animation (WAAPI), multiplayer/{transport, broadcastChannel}, stats
├── components/{game,cards,players,lobby,animations,emotes,shared}
├── hooks/                    useGame, useSeatLayout, useEmotes, useI18n, useReducedMotion
├── localization/             en.ts, id.ts, index.ts
├── constants/                colors, bot names, emote catalogue
└── utils/
```

**Key decisions**
1. **Action model** taken from the real engine: `PLAY_CARD`, `DRAW_CARD`, `KEEP_DRAWN`, `CHOOSE_COLOR`, `CHOOSE_SWAP_TARGET`, `RESOLVE_CHALLENGE`, `CALL_UNO`, `CATCH_UNO`, `START_ROUND`, `NEXT_ROUND`, `NEW_MATCH`. Every state carries a `version`, and stale actions are rejected (fixes D3).
2. **Engine emits events** (`cardPlayed`, `penalty{target,count}`, `swap`, `shuffle`, `uno`, `roundWon`…), which the animation, audio, emote and stats services consume. Animation never mutates game state.
3. **Dealing** stays coordinated as it is today: state is created up front, and the visual store reveals cards as each flight lands, with input locked until it finishes or Skip Deal.
4. **Routing:** the game store lives at module level on the client, so moving between routes does not lose a match. A full page reload loses a bot match, as it does today.
5. **Multiplayer:** keep the local cross-tab model as the shipped behaviour, behind a transport interface (see questions).

**Phase sequence:** P1 scaffold → P2 engine + full tests (port the 11 existing checks, add the gaps in §3) → P3 table UI and screens → P4 animations → P5 emotes → P6 localization → P7 multiplayer → P8 QA/performance (2/4/6/10 players, render counts, listener and RAF cleanup) → P9 build and docs.

---

## 7. Open decisions (needed before Phase 1)

1. **Full source file.** Please re-upload the complete HTML (it should end with `</html>`), so the modals, lobby room, stats, settings and bootstrap can be audited.
2. **Multiplayer scope:** (a) keep same-browser cross-tab only and fix D2–D5, or (b) also add real network play (WebSocket transport, which needs a hosted server)? The master prompt says not to make a backend mandatory, so I recommend (a), with (b) as an optional adapter.
3. **Rule deviations D7, D8, D9:** preserve as they are (default, per the master prompt) or align with official UNO (last-card effects, catch window, first-player rotation)?
4. **Stats D6:** keep counting per round, or split rounds and matches?

---

## 8. Migration checklist

- [x] Lines 1–4205 read and inventoried
- [ ] Lines 4205–EOF (modals, lobby room, stats, settings, bootstrap) **blocked: file truncated**
- [ ] Decisions §7 answered
- [ ] Phase 1 scaffold
