'use client';

import { COLORS, handPoints, penaltyOf, rulesOf, type CardColor } from '@/engine';
import { colorName, useLang, useT } from '@/localization';
import { actions } from '@/services/gameSession';
import { useBusy, useCanControlRounds, useDealing, useGameSelector } from '@/hooks/useGameView';
import { COLOR_HEX } from '../cards/cardMarkup';
import { UnoCard } from '../cards/UnoCard';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { Modal } from '../shared/ui';

/*
 * The original modal code was in the truncated part of the source. These are
 * rebuilt from the original's dictionary keys and engine phases:
 * color picker, swap target, Wild +4 challenge, drawn-card decision, round/match result.
 */

function ColorPicker({ busy }: { busy: boolean }) {
  const t = useT();
  const lang = useLang();
  return (
    <Modal labelledBy="color-title" dock>
      <h3 id="color-title" className="font-display font-bold text-xl text-yellow-300 mb-1">{t('chooseColorTitle')}</h3>
      <p className="text-xs text-slate-300 mb-3 sm:mb-4">{t('chooseColorDesc')}</p>
      <div className="grid grid-cols-4 sm:grid-cols-2 gap-2 sm:gap-3">
        {COLORS.map((c: CardColor) => (
          <button key={c} type="button" data-testid={`color-${c}`} disabled={busy} onClick={() => void actions.chooseColor(c)}
            className="game-btn h-14 sm:h-20 rounded-2xl font-display font-bold text-sm sm:text-lg text-white border-2 border-white/30 shadow-lg disabled:opacity-60"
            style={{ background: COLOR_HEX[c] }}>
            {colorName(lang, c)}
          </button>
        ))}
      </div>
    </Modal>
  );
}

function SwapPicker({ busy }: { busy: boolean }) {
  const t = useT();
  const others = useGameSelector((st, myId) => st.players.filter(p => p.id !== myId && !p.eliminated).map(p => ({
    id: p.id, name: p.name, avatar: p.avatar,
    // Extreme modes keep counts secret (except a single card).
    count: p.countHidden || (rulesOf(st.config).hideCounts && p.hand.length > 1) ? -1 : p.hand.length
  })),
    (a, b) => a.length === b.length && a.every((x, i) => x.id === b[i].id && x.count === b[i].count));
  return (
    <Modal labelledBy="swap-title">
      <h3 id="swap-title" className="font-display font-bold text-xl text-yellow-300 mb-1">{t('chooseSwapTitle')}</h3>
      <p className="text-xs text-slate-300 mb-4">{t('chooseSwapDesc')}</p>
      <div className="space-y-2">
        {others?.map(p => (
          <button key={p.id} type="button" data-testid="swap-target" disabled={busy} onClick={() => void actions.chooseSwapTarget(p.id)}
            className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-slate-950/70 border border-white/10 hover:border-yellow-400/60 disabled:opacity-60">
            <Avatar src={p.avatar} name={p.name} size={32} />
            <span className="flex-1 text-left text-sm font-bold">{p.name}</span>
            <span className="text-xs font-bold text-yellow-300">{p.count < 0 ? t('hiddenCount') : t('cardsCount', { n: p.count })}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

function ChallengeDialog({ actorName, previousColor, amount, busy }: { actorName: string; previousColor: CardColor; amount: number; busy: boolean }) {
  const t = useT();
  const lang = useLang();
  return (
    <Modal labelledBy="challenge-title">
      <h3 id="challenge-title" className="font-display font-bold text-xl text-red-300 mb-1 flex items-center gap-2"><Icon name="shield-alert" size={20} />{t('challengeTitle')}</h3>
      <p className="text-sm text-slate-300 mb-5">{t('challengeDesc', { actor: actorName, color: colorName(lang, previousColor) })}</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" data-testid="accept-draw4" disabled={busy} onClick={() => void actions.resolveChallenge(false)} className="game-btn py-3 rounded-2xl bg-slate-700 text-white font-display font-bold disabled:opacity-60">{t('acceptDraw4', { n: amount })}</button>
        <button type="button" data-testid="challenge" disabled={busy} onClick={() => void actions.resolveChallenge(true)} className="game-btn py-3 rounded-2xl bg-gradient-to-r from-red-600 to-amber-500 text-white font-display font-extrabold disabled:opacity-60">{t('challengeBtn')}</button>
      </div>
    </Modal>
  );
}

function DrawnDecision({ busy }: { busy: boolean }) {
  const t = useT();
  const card = useGameSelector((st, myId) => {
    const p = st.pendingAction;
    if (p?.type !== 'drawn_decision') return null;
    return st.players.find(x => x.id === myId)?.hand.find(c => c.id === p.cardId) ?? null;
  }, (a, b) => a?.id === b?.id);
  if (!card) return null;
  return (
    <Modal labelledBy="drawn-title" dock>
      <h3 id="drawn-title" className="font-display font-bold text-xl text-yellow-300 mb-1">{t('drawnPlayableTitle')}</h3>
      <p className="text-xs text-slate-300 mb-4">{t('drawnPlayableDesc')}</p>
      <div className="flex justify-center mb-5"><UnoCard card={card} /></div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" data-testid="keep-drawn" disabled={busy} onClick={() => void actions.keepDrawn()} className="game-btn py-3 rounded-2xl bg-slate-700 text-white font-display font-bold text-sm disabled:opacity-60">{t('keepCard')}</button>
        <button type="button" data-testid="play-drawn" disabled={busy}
          onClick={() => void actions.playCard(card, document.querySelector(`[data-card-id="${card.id}"]`))}
          className="game-btn py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-display font-extrabold text-sm disabled:opacity-60">{t('playCard')}</button>
      </div>
    </Modal>
  );
}

function RoundResult({ onMenu }: { onMenu: () => void }) {
  const t = useT();
  const authority = useCanControlRounds();
  const view = useGameSelector((st, myId) => ({
    result: st.roundResult,
    matchOver: st.phase === 'match_over',
    myId,
    deltas: st.roundResult?.deltas ?? {},
    eliminated: st.roundResult?.eliminated ?? [],
    players: st.players
      .map(p => ({ id: p.id, name: p.name, avatar: p.avatar, score: p.score, hand: p.hand, pts: handPoints(p.hand) }))
      .sort((a, b) => b.score - a.score)
  }), (a, b) => a.result === b.result && a.matchOver === b.matchOver);
  if (!view?.result) return null;
  const r = view.result;
  const won = r.winnerId === view.myId;
  const title = view.matchOver
    ? (won ? t('youWinMatch') : t('youLoseMatch', { name: r.winnerName }))
    : (won ? t('youWinTitle') : t('youLoseTitle', { name: r.winnerName }));

  return (
    <Modal labelledBy="result-title">
      <div className="text-center mb-4" data-testid="round-result" data-won={won ? 'true' : 'false'}>
        <div className={`inline-flex items-center justify-center w-14 h-14 rounded-full mb-2 ${won ? 'bg-yellow-400 text-slate-950' : 'bg-slate-700 text-slate-200'}`}>
          <Icon name={won ? 'trophy' : 'crown'} size={28} />
        </div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{view.matchOver ? t('matchOverTitle') : t('roundOverTitle')}</div>
        <h3 id="result-title" className={`font-display font-bold text-2xl ${won ? 'text-yellow-300' : 'text-white'}`}>{title}</h3>
        <p className="text-xs text-slate-300 mt-1">{t('winnerSub', { name: r.winnerName, pts: r.pointsEarned })}</p>
      </div>

      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">{t('leaderboardTitle')}</div>
      <ol className="space-y-1.5 mb-4">
        {view.players.map((p, i) => (
          <li key={p.id} className={`flex items-center gap-2.5 p-2 rounded-xl border ${p.id === r.winnerId ? 'bg-yellow-400/10 border-yellow-400/40' : 'bg-slate-950/60 border-white/10'}`}>
            <span className="w-5 text-center text-xs font-bold text-slate-400">{i + 1}</span>
            <Avatar src={p.avatar} name={p.name} size={26} />
            <span className="flex-1 text-sm font-bold truncate">{p.name}{p.id === view.myId ? ` ${t('youSuffix')}` : ''}</span>
            {view.eliminated.includes(p.id) && <span className="px-1.5 py-0.5 rounded bg-red-600/80 text-[9px] font-bold uppercase">{t('eliminatedBadge')}</span>}
            {view.deltas[p.id] ? (
              <span data-testid="round-delta" className={`text-xs font-mono font-bold ${view.deltas[p.id] > 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                {view.deltas[p.id] > 0 ? '+' : ''}{view.deltas[p.id]}
              </span>
            ) : null}
            <span className={`text-sm font-mono font-bold ${p.score < 0 ? 'text-red-300' : 'text-yellow-300'}`}>{p.score}</span>
          </li>
        ))}
      </ol>

      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">{t('remainingHandsTitle')}</div>
      <div className="space-y-2 mb-5 max-h-44 overflow-y-auto pr-1">
        {view.players.filter(p => p.hand.length).map(p => (
          <div key={p.id} className="flex items-center gap-2">
            <span className="w-20 text-xs font-semibold truncate">{p.name}</span>
            <div className="flex-1 flex flex-wrap gap-1" style={{ ['--card-w' as string]: '26px', ['--card-h' as string]: '38px' }}>
              {p.hand.map(c => <UnoCard key={c.id} card={c} className="!p-[2px] !rounded-md" />)}
            </div>
            <span className="text-[11px] font-mono text-slate-400">{t('pointsShort', { n: p.pts })}</span>
          </div>
        ))}
      </div>

      {authority ? (
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onMenu} className="game-btn py-3 rounded-2xl bg-slate-700 text-white font-display font-bold text-sm">{t('returnMenuBtn')}</button>
          <button type="button" data-testid="next-round" onClick={() => actions.nextRound(view.matchOver)} className="game-btn py-3 rounded-2xl bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-950 font-display font-extrabold text-sm">
            {view.matchOver ? t('rematchBtn') : t('nextRoundBtn')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-center text-xs text-slate-300">{t('waitHostNextRound')}</p>
          <button type="button" onClick={onMenu} className="game-btn w-full py-3 rounded-2xl bg-slate-700 text-white font-display font-bold text-sm">{t('returnMenuBtn')}</button>
        </div>
      )}
    </Modal>
  );
}

export function GameModals({ onMenu }: { onMenu: () => void }) {
  const dealing = useDealing();
  const busy = useBusy();
  const view = useGameSelector((st, myId) => {
    const p = st.pendingAction;
    let kind: 'none' | 'color' | 'swap' | 'challenge' | 'drawn' | 'result' = 'none';
    let actorName = '';
    let previousColor: CardColor = 'red';
    if (st.phase === 'round_over' || st.phase === 'match_over') kind = 'result';
    else if (st.quiz) kind = 'none'; // prompts wait until the dealer quiz is over
    else if (p?.type === 'challenge_wild4' && p.challengerId === myId) {
      kind = 'challenge';
      actorName = st.players.find(x => x.id === p.actorId)?.name ?? '';
      previousColor = p.previousColor;
    } else if (p && p.type !== 'challenge_wild4' && p.playerId === myId) {
      if (st.phase === 'choose_color') kind = 'color';
      else if (st.phase === 'choose_swap') kind = 'swap';
      else if (st.phase === 'drawn_decision') kind = 'drawn';
    }
    return { kind, actorName, previousColor, amount: penaltyOf(st.config, 'wild4') };
  });
  if (!view || dealing) return null;
  switch (view.kind) {
    case 'color': return <ColorPicker busy={busy} />;
    case 'swap': return <SwapPicker busy={busy} />;
    case 'challenge': return <ChallengeDialog actorName={view.actorName} previousColor={view.previousColor} amount={view.amount} busy={busy} />;
    case 'drawn': return <DrawnDecision busy={busy} />;
    case 'result': return <RoundResult onMenu={onMenu} />;
    default: return null;
  }
}
