/**
 * Core UNO engine types.
 * The engine is pure: no React, no DOM, no localization. Every state transition
 * goes through `applyAction` (core/reducer.ts) and is validated there.
 */

export type CardColor = 'red' | 'blue' | 'green' | 'yellow';
export type CardColorOrWild = CardColor | 'wild';
export type CardType =
  | 'number'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4'
  | 'swap'
  | 'shuffle'
  | 'custom';

export interface Card {
  id: string;
  color: CardColorOrWild;
  type: CardType;
  /** Face value for number cards, null otherwise. */
  value: number | null;
}

export type DeckVariant = 'classic' | 'extended';
/** Penalty intensity: normal (+2/+4, 1 deck), extreme (+4/+8, 2 decks), super extreme (+8/+16, 3 decks). */
export type Intensity = 'normal' | 'extreme' | 'superExtreme';
export type CustomRule = 'draw3' | 'allDraw1';
export type Direction = 1 | -1;

export interface GameConfig {
  deckVariant: DeckVariant;
  /** 0 = single round. */
  targetScore: number;
  customRule: CustomRule;
  intensity: Intensity;
  /**
   * House rule "stacking" (default off): play several cards of the same number or
   * the same action at once (effects add up), and pass +2/+4 penalties on.
   */
  stacking: boolean;
  /** Dealer quiz while the cards are dealt (default on). */
  quiz: boolean;
  /** Nusantara events (default off in Normal, on in Extreme modes). */
  events: boolean;
  /** Extreme / Super Extreme features, each switchable in setup (all on by default). Ignored in Normal. */
  extreme: ExtremeToggles;
}

export interface ExtremeToggles {
  turnTimer: boolean;
  bigUnoCatch: boolean;
  losersPay: boolean;
  lastCardNumber: boolean;
  hideCounts: boolean;
  handLimit: boolean;
}

export interface PlayerSeed {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  score?: number;
}

export interface PlayerState {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  /** Multiplayer presence. A disconnected human is played by the host's bot AI. */
  connected: boolean;
  score: number;
  hand: Card[];
  unoCalled: boolean;
  /** Extreme modes: knocked out of this round for holding too many cards. */
  eliminated: boolean;
  /** Hand value at the moment of elimination (still counts for the round winner). */
  eliminatedPoints: number;
  /** Online view only: the real count is hidden (Extreme modes); `hand` is empty. */
  countHidden?: boolean;
}

/** Bilingual text (engine stays language-neutral; the UI picks the language). */
export interface LocalText { id: string; en: string }

export interface QuizQuestion {
  id: string;
  kind: 'math' | 'trivia';
  prompt: LocalText;
  options: LocalText[];
  /** Index of the right option. Hidden (-1) in online views until answered. */
  answer: number;
}

export interface QuizState {
  dealerId: string;
  /** 0, 1 or 2: the dealer gets up to 3 questions. */
  step: number;
  question: QuizQuestion;
  /** Absolute time (ms epoch) when the current question times out. */
  deadline: number;
}

export interface QuizResult {
  dealerId: string;
  correct: boolean;
  /** Step of the final question (0-2). */
  step: number;
  delta: number;
  /** Choice made on the last question (-1 = timeout) and the right answer, for the reveal. */
  choice: number;
  answer: number;
  question: QuizQuestion;
}

export type NusantaraEvent = 'gempa' | 'banjir' | 'mudik' | 'pasarMalam' | 'kemarau';

/**
 * First dealer, picked by the players themselves: a row of face-down number cards
 * is spread on the table, everyone taps one, they are flipped together and the
 * highest card deals. Ties: only the tied players pick again from the rest.
 */
export interface DealerPickState {
  /** 'pick' while contenders choose, 'reveal' while the picked cards are shown face up. */
  stage: 'pick' | 'reveal';
  /** The face-down spread (values hidden in online views until revealed). */
  slots: Card[];
  /** Slot taken by each player in the current draw round. */
  picks: Record<string, number>;
  /** Slots already used in earlier (tied) draw rounds. */
  used: number[];
  /** Players who must pick in this draw round (everyone, then only the tied ones). */
  contenders: string[];
  /** Earlier draw rounds (ties), for the reveal. */
  history: { playerId: string; card: Card }[][];
  /** Absolute time when picking (auto-pick) or the reveal (next step) ends. */
  deadline: number;
  /** Set on reveal when one card is highest; null while picking or on a tie. */
  winnerId: string | null;
  /** Deal animation length once the dealer is known (turn timers wait for it). */
  startDelayMs: number;
}

/** Outcome of a Wild +4 challenge, kept so every player can see why it went that way. */
export interface ChallengeResult {
  /** State version at which it happened (UI de-duplication). */
  key: number;
  actorId: string;
  challengerId: string;
  /** true = the bluff was caught (the Wild +4 player draws). */
  success: boolean;
  /** Color that was active when the Wild +4 was played. */
  previousColor: CardColor;
  /** Cards of that color the Wild +4 player still held (shown as proof when caught). */
  evidence: Card[];
  penalizedId: string;
  penalty: number;
}

/** A Nusantara event that is running (one full lap of turns). */
export interface ActiveEvent {
  event: NusantaraEvent;
  /** Turns left before it ends, and its full length (one lap). */
  turnsLeft: number;
  turns: number;
}

/** "Draw the highest card" to pick the first dealer; one entry per draw round (ties redraw). */
export interface DealerDraw {
  rounds: { playerId: string; card: Card }[][];
  dealerId: string;
}

export type Phase =
  | 'playing'
  | 'drawn_decision'
  | 'choose_color'
  | 'choose_swap'
  | 'challenge_wild4'
  | 'penalty_stack'
  | 'round_over'
  | 'match_over';

export type PendingAction =
  | { type: 'initial_wild'; playerId: string }
  | { type: 'wild'; playerId: string }
  | {
      type: 'wild4';
      playerId: string;
      previousColor: CardColor;
      wasIllegal: boolean;
      isWinningPlay: boolean;
      /** Penalty already stacked before this Wild +4 (stacking house rule), else 0. */
      stackTotal: number;
    }
  | { type: 'swap'; playerId: string }
  | { type: 'swap_color'; playerId: string; targetId: string }
  | { type: 'shuffle'; playerId: string }
  | { type: 'custom'; playerId: string }
  | {
      type: 'challenge_wild4';
      actorId: string;
      challengerId: string;
      previousColor: CardColor;
      wasIllegal: boolean;
      isWinningPlay: boolean;
    }
  | { type: 'drawn_decision'; playerId: string; cardId: string }
  /** Stacking house rule: `targetId` must stack another penalty card or accept `total` cards. */
  | { type: 'penalty_stack'; playerId: string; sourceId: string; total: number; lastType: 'draw2' | 'wild4' };

/** Localizable log line. Rendered at display time so it follows the active language. */
export type LogKey =
  | 'evGameStart'
  | 'evStartWild'
  | 'evPlayed'
  | 'evSkip'
  | 'evReverse'
  | 'evDraw2'
  | 'evWild'
  | 'evWild4Accepted'
  | 'evChallengeWon'
  | 'evChallengeLost'
  | 'evSwap'
  | 'evShuffle'
  | 'evCustom'
  | 'evDrewCard'
  | 'evUnoCalled'
  | 'evUnoCaught'
  | 'evRecycled'
  | 'evRoundWon'
  | 'evPlayedMany'
  | 'evPenaltyAccepted'
  | 'evDealerChosen'
  | 'evQuizCorrect'
  | 'evQuizFailed'
  | 'evTimeout'
  | 'evEliminated'
  | 'evEvent'
  | 'evAgainSkip'
  | 'evAgainReverse';

export interface LogEvent {
  key: LogKey;
  /** Player name, or null when the deck itself is the actor (initial card). */
  actor?: string | null;
  target?: string;
  challenger?: string;
  catcher?: string;
  card?: Card;
  color?: CardColor;
  rule?: CustomRule;
  points?: number;
  /** Cards played at once (stacking) or penalty total. */
  count?: number;
  event?: NusantaraEvent;
}

export interface RoundResult {
  winnerId: string;
  winnerName: string;
  winnerAvatar: string;
  pointsEarned: number;
  totalScore: number;
  isMatchWin: boolean;
  /** Score change of every player this round (winner +, losers - in Extreme modes). */
  deltas: Record<string, number>;
  eliminated: string[];
}

export interface GameState {
  /** Unique per match; used to de-duplicate stats across rounds and tabs. */
  matchId: string;
  /** Incremented on every accepted action. Stale actions are rejected. */
  version: number;
  roundNumber: number;
  config: GameConfig;
  players: PlayerState[];
  drawPile: Card[];
  discardPile: Card[];
  /** null only while the starting Wild's color has not been chosen yet. */
  activeColor: CardColor | null;
  direction: Direction;
  currentPlayerIndex: number;
  /** Seat that started this round (left of the dealer). */
  startingPlayerIndex: number;
  /** Dealer seat; rotates one seat each round and continues into new matches. */
  dealerIndex: number;
  /** Result of the first-dealer draw (kept for the record; null on rotated rounds). */
  dealerDraw: DealerDraw | null;
  /** First dealer being picked by the players: blocks everything else; nothing is dealt yet. */
  dealerPick: DealerPickState | null;
  /** Last Wild +4 challenge (explained to everyone). */
  lastChallenge: ChallengeResult | null;
  /** Dealer quiz in progress: blocks all other actions until it ends. */
  quiz: QuizState | null;
  lastQuiz: QuizResult | null;
  /** Extreme modes: absolute time (ms epoch) when the acting player's turn times out. */
  turnDeadline: number | null;
  /** When play can begin (after the deal animation); turn timers never start earlier. */
  playStartsAt: number;
  /** Nusantara event running now (lasts one lap). */
  activeEvent: ActiveEvent | null;
  /** Turns until the next Nusantara event (one every 4 laps). */
  eventCountdown: number;
  /** Last Nusantara event of this round (the next one is always different). */
  lastNusantara: NusantaraEvent | null;
  phase: Phase;
  pendingAction: PendingAction | null;
  roundResult: RoundResult | null;
  lastEvent: LogEvent | null;
  /**
   * Player who went down to one card without calling UNO and may be caught.
   * Cleared as soon as the next player acts (official catch window).
   */
  unoVulnerableId: string | null;
}

export type GameAction =
  | { type: 'PLAY_CARD'; playerId: string; cardId: string }
  /** Stacking house rule: several cards in the chosen order (the last one ends on top). */
  | { type: 'PLAY_CARDS'; playerId: string; cardIds: string[] }
  /** Stacking house rule: take the stacked penalty and lose the turn. */
  | { type: 'ACCEPT_PENALTY'; playerId: string }
  | { type: 'DRAW_CARD'; playerId: string }
  | { type: 'KEEP_DRAWN'; playerId: string }
  | { type: 'CHOOSE_COLOR'; playerId: string; color: CardColor }
  | { type: 'CHOOSE_SWAP_TARGET'; playerId: string; targetId: string }
  | { type: 'RESOLVE_CHALLENGE'; playerId: string; challenge: boolean }
  | { type: 'CALL_UNO'; playerId: string }
  | { type: 'CATCH_UNO'; playerId: string; targetId: string }
  | { type: 'QUIZ_ANSWER'; playerId: string; choice: number }
  /** First-dealer pick: take one face-down card from the spread. */
  | { type: 'PICK_DEALER_CARD'; playerId: string; slot: number }
  /** Issued by the authority (host tab or server) once a deadline has passed. */
  | { type: 'TIMEOUT'; playerId: string };

/** Side effects for the presentation layer (animation, audio, emotes, stats). */
export type GameEffect =
  | { kind: 'play'; actorId: string; card: Card }
  | { kind: 'draw'; actorId: string; count: number }
  | { kind: 'penalty'; targetId: string; count: number }
  | { kind: 'skip'; targetId: string }
  | { kind: 'reverse' }
  | { kind: 'color'; color: CardColor }
  | { kind: 'swap'; actorId: string; targetId: string }
  | { kind: 'shuffle' }
  | { kind: 'recycled' }
  | { kind: 'uno'; actorId: string }
  | { kind: 'stack'; targetId: string; total: number }
  | { kind: 'catch'; catcherId: string; targetId: string }
  | { kind: 'roundWon'; winnerId: string; points: number; matchWon: boolean }
  | { kind: 'quiz'; dealerId: string; correct: boolean; delta: number; finished: boolean }
  | { kind: 'event'; event: NusantaraEvent }
  | { kind: 'eventEnded'; event: NusantaraEvent }
  | { kind: 'pick'; playerId: string }
  | { kind: 'dealerReveal'; tie: boolean; winnerId: string | null }
  | { kind: 'dealt' }
  | { kind: 'challenge'; result: ChallengeResult }
  | { kind: 'eliminated'; playerId: string; points: number }
  | { kind: 'timeout'; playerId: string };

export type EngineErrorKey =
  | 'errNotTurn'
  | 'errCannotPlay'
  | 'errNoMatch'
  | 'errInvalidColor'
  | 'errInvalidTarget'
  | 'errInvalidUno'
  | 'errRoundOver'
  | 'errStale'
  | 'errInvalidStack'
  | 'errQuizActive'
  | 'errLastCardNumber'
  | 'errTooEarly';

export type EngineResult =
  | { ok: true; state: GameState; effects: GameEffect[] }
  | { ok: false; error: EngineErrorKey };
