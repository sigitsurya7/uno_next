'use client';

import { useEffect, useRef, useState } from 'react';
import { rulesOf, type QuizQuestion, type QuizResult } from '@/engine';
import { useLang, useT } from '@/localization';
import { actions } from '@/services/gameSession';
import { useCountdown } from '@/hooks/useCountdown';
import { useBusy, useGameSelector, useMyId } from '@/hooks/useGameView';
import { useStore } from '@/store/createStore';
import { visualStore } from '@/store/gameStores';
import { Icon } from '../shared/Icon';

/**
 * Dealer quiz. Everyone sees the question and the countdown; only the dealer can
 * answer. After each answer the right option is revealed for a moment.
 */
export function QuizPanel() {
  const t = useT();
  const lang = useLang();
  const myId = useMyId();
  const busy = useBusy();
  const barRef = useRef<HTMLDivElement>(null);
  // Every engine step clones the state, so compare quiz data by content, not identity.
  const view = useGameSelector(st => ({
    quiz: st.quiz,
    quizKey: st.quiz ? `${st.matchId}:${st.roundNumber}:${st.quiz.step}:${st.quiz.question.id}:${st.quiz.deadline}` : '',
    last: st.lastQuiz,
    lastKey: st.lastQuiz ? `${st.matchId}:${st.roundNumber}:${st.lastQuiz.step}:${st.lastQuiz.question.id}:${st.lastQuiz.choice}` : '',
    dealer: st.players.find(p => p.id === (st.quiz?.dealerId ?? st.lastQuiz?.dealerId))?.name ?? '',
    rules: rulesOf(st.config)
  }), (a, b) => a.quizKey === b.quizKey && a.lastKey === b.lastKey && a.dealer === b.dealer);

  // Keep the result of the last answer on screen briefly.
  const [shownResult, setShownResult] = useState<QuizResult | null>(null);
  const lastKeyRef = useRef('');
  const lastKey = view?.lastKey ?? '';
  useEffect(() => {
    const last = view?.last ?? null;
    if (!last || !lastKey || lastKey === lastKeyRef.current) return;
    lastKeyRef.current = lastKey;
    setShownResult(last);
    const id = setTimeout(() => setShownResult(r => (r === last ? null : r)), 1800);
    return () => clearTimeout(id);
    // `view.last` is read for its content; the key decides when it is new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastKey]);

  const revealing = useStore(visualStore, v => v.revealing);
  const quiz = view?.quiz ?? null;
  const secs = useCountdown(quiz?.deadline ?? null, view?.rules.quizTimerMs ?? 10_000, barRef);
  // The quiz appears after the "who deals?" reveal.
  if (!view || revealing || (!quiz && !shownResult)) return null;

  const isDealer = (quiz?.dealerId ?? shownResult?.dealerId) === myId;
  // While the reveal shows, display the question that was just answered.
  const showingResult = !!shownResult && (!quiz || shownResult.step < quiz.step || !quiz);
  const question: QuizQuestion = showingResult ? shownResult!.question : quiz!.question;
  const step = showingResult ? shownResult!.step : quiz!.step;
  const reward = view.rules.quizRewards[Math.min(step, 2)];
  const text = (x: { id: string; en: string }) => (lang === 'id' ? x.id : x.en);

  const resultLine = showingResult
    ? shownResult!.correct
      ? t('quizCorrect', { n: shownResult!.delta })
      : shownResult!.choice === -1 ? t('quizTimeUp') : t('quizWrong')
    : null;
  const failedLine = showingResult && !shownResult!.correct && !quiz ? t('quizFailed', { n: shownResult!.delta }) : null;

  return (
    <div className="fixed left-1/2 top-16 -translate-x-1/2 z-[64] w-[min(94vw,460px)] pointer-events-auto" data-testid="quiz-panel" data-dealer={isDealer ? 'me' : 'other'}>
      <div className="animate-pop rounded-3xl bg-slate-950/95 border-2 border-yellow-400/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-3">
          <div className="flex items-center gap-2 text-yellow-300 font-display font-bold">
            <Icon name="sparkles" size={16} />
            <span>{t('quizTitle')}</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-200">{question.kind === 'math' ? t('quizMath') : t('quizTrivia')}</span>
          </div>
          <div className="text-[11px] text-slate-300">{t('quizStep', { n: step + 1 })} • {t('quizReward', { n: reward })}</div>
        </div>
        <div className="px-4 text-[11px] text-slate-400">{t('quizFor', { name: view.dealer })}</div>
        <div className="px-4 pt-2 pb-3 font-display font-bold text-xl text-white leading-snug" data-testid="quiz-question">{text(question.prompt)}</div>
        <div className="grid grid-cols-2 gap-2 px-4 pb-3">
          {question.options.map((o, i) => {
            const isAnswer = showingResult && i === shownResult!.answer;
            const isChoice = showingResult && i === shownResult!.choice;
            const tone = isAnswer ? 'bg-emerald-500 text-slate-950 border-emerald-300'
              : isChoice ? 'bg-red-600 text-white border-red-300'
              : 'bg-slate-800 text-white border-white/15 hover:bg-slate-700';
            return (
              <button
                key={i}
                type="button"
                data-testid="quiz-option"
                disabled={!isDealer || showingResult || busy || !quiz}
                onClick={() => void actions.answerQuiz(i)}
                className={`min-h-[46px] px-3 py-2 rounded-2xl border text-sm font-bold transition disabled:cursor-default ${tone} ${!isDealer && !showingResult ? 'opacity-80' : ''}`}
              >
                {text(o)}
              </button>
            );
          })}
        </div>
        {resultLine ? (
          <div className={`px-4 pb-3 font-display font-extrabold text-lg ${shownResult!.correct ? 'text-emerald-300' : 'text-red-300'}`} data-testid="quiz-result">
            {resultLine}{failedLine ? ` • ${failedLine}` : ''}
          </div>
        ) : (
          <div className="px-4 pb-3 flex items-center gap-3">
            <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
              <div ref={barRef} className={`h-full origin-left ${secs <= 3 ? 'bg-red-500' : 'bg-yellow-400'}`} style={{ transform: 'scaleX(1)' }} />
            </div>
            <span className="text-sm font-mono font-bold text-white w-10 text-right" data-testid="quiz-seconds">{t('timeLeft', { s: secs })}</span>
          </div>
        )}
        {!isDealer && !showingResult && <div className="px-4 pb-3 -mt-1 text-[11px] text-slate-400">{t('quizSpectate')}</div>}
      </div>
    </div>
  );
}
