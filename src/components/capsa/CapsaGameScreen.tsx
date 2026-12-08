'use client';

import { useEffect, useRef } from 'react';
import { useT } from '@/localization';
import type { TranslationKey } from '@/localization/en';
import { useStore } from '@/store/createStore';
import { useNav } from '@/hooks/useNav';
import { useCountdown } from '@/hooks/useCountdown';
import { ARRANGE_MS, type CapsaPlayer, type CapsaState } from '@/games/capsa/game';
import { handKey } from '@/games/capsa/hands';
import { isFoul, royalties, rowValues, type Arrangement, type Row } from '@/games/capsa/scoring';
import { autoArrangeCapsa, capsaStore, confirmCapsa, leaveCapsa, nextCapsaRound, skipCapsaReveal, startCapsa, tapCapsaCard } from '@/games/capsa/session';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { PlayingCard } from './PlayingCard';

const ROW_ORDER: Row[] = ['front', 'middle', 'back'];
const rowStep: Record<Row, number> = { front: 1, middle: 2, back: 3 };

/** Name of the hand in one row ("Full house", "Pair"...). */
function rowName(t: (k: TranslationKey) => string, a: Arrangement, row: Row): string {
  const v = rowValues(a)[row];
  return t(`hand_${handKey(v)}` as TranslationKey);
}

export function CapsaGameScreen() {
  const t = useT();
  const nav = useNav();
  const view = useStore(capsaStore, s => s);
  const game = view.game;

  useEffect(() => { if (!game) nav('/capsa'); }, [game, nav]);
  if (!game) return null;

  const me = game.players.find(p => p.id === view.humanId) as CapsaPlayer;
  const opponents = game.players.filter(p => p.id !== view.humanId);
  const arranging = game.phase === 'arrange';
  const submitted = !!game.submitted[view.humanId];
  const myArrangement = (arranging ? view.layout : game.result?.seats[view.humanId]?.arrangement) ?? null;

  return (
    <div className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-5 py-3 flex flex-col gap-3" data-testid="capsa-screen" data-phase={game.phase}>
      <header className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => { leaveCapsa(); nav('/'); }} className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 flex items-center gap-1.5 text-sm font-bold">
          <Icon name="arrow-left" size={16} /> {t('capsaMenu')}
        </button>
        <div className="font-display font-extrabold text-cyan-300">{t('capsaTitle')} · {t('capsaRound', { n: game.roundNumber })}</div>
        <span className="px-3 py-1 rounded-full bg-yellow-400 text-slate-950 font-extrabold text-sm whitespace-nowrap" data-testid="capsa-my-chips">{t('capsaChips', { n: me.chips })}</span>
      </header>

      {arranging && <ArrangeClock deadline={game.deadline} />}

      <section className="grid gap-2" aria-label="opponents">
        {opponents.map(p => <OpponentPanel key={p.id} player={p} game={game} humanId={view.humanId} reveal={view.reveal} />)}
      </section>

      {myArrangement && (
        <MyBoard
          arrangement={myArrangement}
          editable={arranging && !submitted}
          picked={view.picked}
          game={game}
          humanId={view.humanId}
          reveal={view.reveal}
        />
      )}

      {arranging && !submitted && myArrangement && (
        <div className="flex gap-2">
          <button type="button" data-testid="capsa-auto" onClick={autoArrangeCapsa} className="game-btn flex-1 h-12 rounded-2xl bg-white/10 border border-white/20 font-bold">{t('capsaAuto')}</button>
          <button type="button" data-testid="capsa-confirm" onClick={() => confirmCapsa()} disabled={isFoul(rowValues(myArrangement))}
            className="game-btn flex-1 h-12 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-display font-extrabold disabled:opacity-40">
            {t('capsaConfirm')}
          </button>
        </div>
      )}
      {arranging && submitted && <div className="text-center text-sm text-slate-300 py-2" data-testid="capsa-waiting">{t('capsaWaiting')}</div>}

      {!arranging && game.result && <ResultFooter game={game} humanId={view.humanId} reveal={view.reveal} onMenu={() => { leaveCapsa(); nav('/'); }} />}
    </div>
  );
}

function ArrangeClock({ deadline }: { deadline: number }) {
  const t = useT();
  const bar = useRef<HTMLDivElement>(null);
  const secs = useCountdown(deadline, ARRANGE_MS, bar);
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
        <div ref={bar} className={`h-full origin-left ${secs <= 10 ? 'bg-red-500' : 'bg-cyan-400'}`} style={{ transform: 'scaleX(1)' }} />
      </div>
      <span className="font-mono font-bold text-sm w-10 text-right">{t('timeLeft', { s: secs })}</span>
    </div>
  );
}

/** Row result for the human against one opponent: +1 / -1 / 0. */
function vsMe(game: CapsaState, humanId: string, oppId: string) {
  const pair = game.result?.pairs.find(p => (p.a === humanId && p.b === oppId) || (p.b === humanId && p.a === oppId));
  if (!pair) return null;
  const sign = pair.a === humanId ? 1 : -1;
  return {
    rows: { front: pair.m.rows.front * sign, middle: pair.m.rows.middle * sign, back: pair.m.rows.back * sign } as Record<Row, number>,
    points: pair.m.points * sign,
    sweep: pair.m.sweep ? (pair.m.sweep === (sign === 1 ? 'a' : 'b') ? 'me' : 'them') : null,
    reason: pair.m.reason
  };
}

function OpponentPanel({ player, game, humanId, reveal }: { player: CapsaPlayer; game: CapsaState; humanId: string; reveal: number }) {
  const t = useT();
  const seat = game.result?.seats[player.id];
  const inRound = player.id in game.submitted;
  const vs = vsMe(game, humanId, player.id);
  return (
    <div className={`rounded-2xl border px-3 py-2 ${player.out && !inRound ? 'opacity-40 bg-black/20 border-white/5' : 'bg-black/35 border-white/10'}`} data-testid="capsa-opponent">
      <div className="flex items-center gap-2">
        <Avatar src={player.avatar} name={player.name} size={28} />
        <span className="font-bold text-sm truncate">{player.name}</span>
        <span className="text-xs text-yellow-300 font-bold whitespace-nowrap">{t('capsaChips', { n: player.chips })}</span>
        <span className="ml-auto text-[11px] font-bold whitespace-nowrap">
          {player.out && !inRound ? <span className="text-red-300">{t('capsaOut')}</span>
            : game.phase === 'arrange' ? (game.submitted[player.id] ? <span className="text-emerald-300">{t('capsaReady')}</span> : <span className="text-slate-400 animate-pulse">{t('capsaArranging')}...</span>)
            : vs && reveal >= 4 ? <span className={vs.points >= 0 ? 'text-emerald-300' : 'text-red-300'}>{t('capsaVsYou', { n: vs.points > 0 ? `+${vs.points}` : vs.points })}</span> : null}
        </span>
      </div>
      {seat && (
        <div className="mt-1.5 space-y-1">
          {seat.natural && reveal >= 1 && <div className="text-xs font-extrabold text-fuchsia-300">{t(`natural_${seat.natural}` as TranslationKey)}</div>}
          {seat.foul && reveal >= 3 && <div className="text-xs font-extrabold text-red-300">{t('capsaDead')}</div>}
          {ROW_ORDER.map(row => {
            const shown = reveal >= rowStep[row];
            const cards = seat.arrangement[row];
            const res = vs?.rows[row];
            return (
              <div key={row} className="flex items-center gap-1.5">
                <span className="w-12 shrink-0 text-[10px] uppercase text-slate-400 font-bold">{t(`row_${row}` as TranslationKey)}</span>
                <div className="flex gap-0.5">{cards.map(c => <PlayingCard key={c.id} card={shown ? c : null} size="sm" />)}</div>
                {shown && <span className="text-[10px] sm:text-[11px] text-slate-200 truncate">{rowName(t, seat.arrangement, row)}</span>}
                {shown && res !== undefined && (
                  <span className={`ml-auto shrink-0 text-[10px] font-extrabold px-1.5 py-0.5 rounded ${res > 0 ? 'bg-emerald-500/25 text-emerald-200' : res < 0 ? 'bg-red-500/25 text-red-200' : 'bg-white/10 text-slate-200'}`}>
                    {res > 0 ? t('capsaWinRow') : res < 0 ? t('capsaLoseRow') : t('capsaTieRow')}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MyBoard({ arrangement, editable, picked, game, humanId, reveal }: {
  arrangement: Arrangement; editable: boolean; picked: { row: Row; index: number } | null; game: CapsaState; humanId: string; reveal: number;
}) {
  const t = useT();
  const values = rowValues(arrangement);
  const foul = isFoul(values);
  const bonus = royalties(values);
  const seat = game.result?.seats[humanId];
  return (
    <section className="rounded-3xl bg-emerald-950/60 border-2 border-cyan-400/30 p-3" data-testid="capsa-board">
      <div className="flex items-center justify-between mb-2">
        <span className="font-display font-bold">{t('capsaYou')}</span>
        {editable
          ? <span className={`text-xs font-extrabold ${foul ? 'text-red-300' : 'text-emerald-300'}`} data-testid="capsa-validity">{foul ? t('capsaFoul') : t('capsaLegal')}</span>
          : seat?.natural ? <span className="text-xs font-extrabold text-fuchsia-300">{t(`natural_${seat.natural}` as TranslationKey)}</span>
          : seat?.foul ? <span className="text-xs font-extrabold text-red-300">{t('capsaDead')}</span> : null}
      </div>
      <div className="space-y-2.5">
        {ROW_ORDER.map(row => (
          <div key={row}>
            <div className="flex items-center gap-2 text-[11px] mb-1">
              <span className="uppercase font-bold text-slate-400">{t(`row_${row}` as TranslationKey)} ({row === 'front' ? 3 : 5})</span>
              <span className="font-bold text-cyan-200">{rowName(t, arrangement, row)}</span>
              {bonus[row] > 0 && !foul && <span className="px-1.5 rounded bg-yellow-400/20 text-yellow-200 font-bold">{t('capsaBonus', { n: bonus[row] })}</span>}
            </div>
            <div className="flex gap-1 sm:gap-1.5 flex-wrap">
              {arrangement[row].map((c, i) => (
                <PlayingCard
                  key={c.id}
                  card={c}
                  testId={`capsa-card-${row}-${i}`}
                  picked={picked?.row === row && picked.index === i}
                  dim={!editable && reveal > 0 && reveal < rowStep[row]}
                  onClick={editable ? () => tapCapsaCard(row, i) : undefined}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      {editable && <p className="mt-2 text-[11px] text-slate-400">{t('capsaTapHint')}</p>}
    </section>
  );
}

function ResultFooter({ game, humanId, reveal, onMenu }: { game: CapsaState; humanId: string; reveal: number; onMenu: () => void }) {
  const t = useT();
  const r = game.result!;
  if (reveal < 4) {
    return (
      <button type="button" onClick={skipCapsaReveal} className="h-11 rounded-2xl bg-white/10 border border-white/15 font-bold text-sm" data-testid="capsa-skip">
        {t('capsaSkip')}
      </button>
    );
  }
  const mine = r.chips[humanId] ?? 0;
  const me = game.players.find(p => p.id === humanId)!;
  const over = game.phase === 'over';
  const players = game.players.filter(p => p.id in r.chips);
  return (
    <div className="animate-pop rounded-3xl bg-slate-950/90 border border-white/15 p-4" data-testid="capsa-result">
      <div className={`font-display font-extrabold text-2xl ${mine >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
        {mine >= 0 ? '+' : ''}{t('capsaChips', { n: mine })}
      </div>
      <div className="mt-2 space-y-1">
        {players.map(p => (
          <div key={p.id} className="flex items-center gap-2 text-sm">
            <span className="flex-1 truncate">{p.id === humanId ? t('capsaYou') : p.name}</span>
            <span className="text-slate-300 text-xs">{t('capsaRoundPts', { n: r.points[p.id] > 0 ? `+${r.points[p.id]}` : r.points[p.id] })}</span>
            <span className={`w-24 text-right font-bold ${r.chips[p.id] >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>{r.chips[p.id] >= 0 ? '+' : ''}{r.chips[p.id]}</span>
            <span className="w-20 text-right text-yellow-300 text-xs font-bold">{p.chips}</span>
          </div>
        ))}
      </div>
      {r.busted.map(id => (
        <div key={id} className="mt-1 text-xs font-bold text-red-300">{t('capsaBusted', { name: id === humanId ? t('capsaYou') : game.players.find(p => p.id === id)?.name ?? '' })}</div>
      ))}
      {r.pairs.some(p => p.m.sweep) && <div className="mt-1 text-xs text-yellow-200">{t('capsaSweep')}</div>}
      {over ? (
        <div className="mt-3">
          <div className="font-display font-extrabold text-lg" data-testid="capsa-over">{me.out ? t('capsaOverLose') : t('capsaOverWin')}</div>
          <div className="flex gap-2 mt-2">
            <button type="button" onClick={onMenu} className="flex-1 h-12 rounded-2xl bg-white/10 font-bold">{t('capsaMenu')}</button>
            <button type="button" data-testid="capsa-again" onClick={() => startCapsa(game.players.length)} className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-display font-extrabold">{t('capsaPlayAgain')}</button>
          </div>
        </div>
      ) : (
        <button type="button" data-testid="capsa-next" onClick={nextCapsaRound} className="game-btn mt-3 w-full h-12 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-display font-extrabold">
          {t('capsaNext')}
        </button>
      )}
    </div>
  );
}

