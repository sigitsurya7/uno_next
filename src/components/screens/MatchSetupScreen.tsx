'use client';

import { useState } from 'react';
import { profileStore } from '@/store/appStores';
import { useT } from '@/localization';
import { audio } from '@/services/audio';
import { startBotMatch } from '@/services/gameSession';
import { multiplayer } from '@/services/multiplayer';
import { useNav } from '@/hooks/useNav';
import { DEFAULT_EXTREME, MODE_RULES, type CustomRule, type DeckVariant, type ExtremeToggles, type Intensity } from '@/engine';
import { showToast } from '@/services/toast';
import type { TranslationKey } from '@/localization';
import { Icon } from '../shared/Icon';
import { BackButton, Field, LangToggle, ScreenCard, ScreenTitle, inputClass } from '../shared/ui';

/** Shared form for "Play Against Bots" and "Create Lobby" (as in the original). */
export function MatchSetupScreen({ mode }: { mode: 'bots' | 'create' }) {
  const t = useT();
  const nav = useNav();
  const isBots = mode === 'bots';
  const [name, setName] = useState(`${profileStore.getState().name}'s Table`);
  const [players, setPlayers] = useState(4);
  const [target, setTarget] = useState(500);
  const [deck, setDeck] = useState<DeckVariant>('classic');
  const [rule, setRule] = useState<CustomRule>('draw3');
  const [isPublic, setIsPublic] = useState(true);
  const [intensity, setIntensity] = useState<Intensity>('normal');
  const [stacking, setStacking] = useState(false);
  const [quiz, setQuiz] = useState(true);
  // Nusantara events: default off in Normal, on in Extreme modes, until the player touches the box.
  const [eventsTouched, setEventsTouched] = useState(false);
  const [eventsOn, setEventsOn] = useState(false);
  const events = eventsTouched ? eventsOn : intensity !== 'normal';
  const [extreme, setExtreme] = useState<ExtremeToggles>({ ...DEFAULT_EXTREME });
  const rules = MODE_RULES[intensity];
  const modeOptions = { intensity, stacking: deck === 'extended' && stacking, quiz, events, extreme };
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (submitting) return;
    audio.play('action');
    if (isBots) {
      startBotMatch({ totalPlayers: players, targetScore: target, deckVariant: deck, customRule: rule, ...modeOptions });
      nav('/game');
      return;
    }
    setSubmitting(true);
    const res = await multiplayer.createLobby({
      name, maxPlayers: players, targetScore: target, deckVariant: deck, customRule: rule, isPublic,
      ...modeOptions
    });
    setSubmitting(false);
    if (!res.ok) { audio.play('error'); showToast(t(res.error as TranslationKey), 'error'); return; }
    nav('/lobby/room');
  };

  return (
    <ScreenCard>
      <div className="flex items-center justify-between mb-5">
        <BackButton onClick={() => nav('/')} />
        <LangToggle />
      </div>
      <ScreenTitle icon={isBots ? 'bot' : 'plus-circle'}>{isBots ? t('playBotsTitle') : t('createLobbyTitle')}</ScreenTitle>

      <div className="space-y-4">
        {!isBots && (
          <Field label={t('lobbyNameLabel')}>
            <input type="text" maxLength={28} value={name} onChange={e => setName(e.target.value)} className={inputClass} />
          </Field>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={isBots ? t('botCountLabel') : t('playerCapacityLabel')}>
            <select data-testid="cfg-players" value={players} onChange={e => setPlayers(Number(e.target.value))} className={inputClass}>
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => <option key={n} value={n}>{t('playersOption', { n })}</option>)}
            </select>
          </Field>
          <Field label={t('targetScoreLabel')}>
            <select data-testid="cfg-target" value={target} onChange={e => setTarget(Number(e.target.value))} className={inputClass}>
              <option value={0}>{t('singleRound')}</option>
              {[200, 500, 1000].map(n => <option key={n} value={n}>{t('pointsOption', { n })}</option>)}
            </select>
          </Field>
        </div>
        <Field label={t('deckVariantLabel')}>
          <select data-testid="cfg-deck" value={deck} onChange={e => setDeck(e.target.value as DeckVariant)} className={inputClass}>
            <option value="classic">{t('deckClassic')}</option>
            <option value="extended">{t('deckExtended')}</option>
          </select>
        </Field>
        <Field label={t('intensityLabel')}>
          <select data-testid="cfg-intensity" value={intensity} onChange={e => setIntensity(e.target.value as Intensity)} className={inputClass}>
            <option value="normal">{t('intensityNormal')}</option>
            <option value="extreme">{t('intensityExtreme')}</option>
            <option value="superExtreme">{t('intensitySuper')}</option>
          </select>
        </Field>
        {intensity !== 'normal' && (
          <div className="rounded-2xl border border-red-400/30 bg-red-950/30 p-3.5 space-y-2" data-testid="extreme-rules">
            <div className="text-xs font-bold uppercase tracking-wider text-red-200">{t('modeRulesTitle')}</div>
            {([
              ['turnTimer', t('mr_timer', { s: (rules.turnTimerMs ?? 0) / 1000, b: (rules.turnTimerBotsMs ?? rules.turnTimerMs ?? 0) / 1000, n: rules.timeoutDraw })],
              ['bigUnoCatch', t('mr_uno', { n: rules.unoCatch })],
              ['losersPay', `${t('mr_losers')} (${Math.round(rules.losersPayRate * 100)}%)`],
              ['lastCardNumber', t('mr_last')],
              ['hideCounts', t('mr_hidden')],
              ['handLimit', t('mr_limit', { n: rules.handLimit ?? 0 })]
            ] as [keyof ExtremeToggles, string][]).map(([key, label]) => (
              <label key={key} className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" data-testid={`cfg-x-${key}`} checked={extreme[key]} onChange={e => setExtreme(x => ({ ...x, [key]: e.target.checked }))} className="mt-0.5 w-4 h-4 accent-red-500 shrink-0" />
                <span className="text-[12px] text-slate-200 leading-snug">{label}</span>
              </label>
            ))}
          </div>
        )}
        <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-3.5 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" data-testid="cfg-quiz" checked={quiz} onChange={e => setQuiz(e.target.checked)} className="mt-0.5 w-5 h-5 accent-yellow-400 shrink-0" />
            <span>
              <span className="block text-sm font-bold text-white">{t('quizLabel')}</span>
              <span className="block text-[11px] text-slate-400 leading-relaxed">{t('quizDesc')} ({t('mr_quiz', { s: rules.quizTimerMs / 1000, n: rules.quizFailPenalty })})</span>
            </span>
          </label>
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" data-testid="cfg-events" checked={events} onChange={e => { setEventsTouched(true); setEventsOn(e.target.checked); }} className="mt-0.5 w-5 h-5 accent-yellow-400 shrink-0" />
            <span>
              <span className="block text-sm font-bold text-white">{t('eventsLabel')}</span>
              <span className="block text-[11px] text-slate-400 leading-relaxed">{t('eventsDesc')}</span>
            </span>
          </label>
        </div>
        {deck === 'extended' && (
          <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-3.5 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">{t('houseRulesTitle')}</div>
            <Field label={t('customRuleLabel')}>
              <select value={rule} onChange={e => setRule(e.target.value as CustomRule)} className={inputClass}>
                <option value="draw3">{t('customRuleDraw3')}</option>
                <option value="allDraw1">{t('customRuleAllDraw1')}</option>
              </select>
            </Field>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                data-testid="cfg-stacking"
                checked={stacking}
                onChange={e => setStacking(e.target.checked)}
                className="mt-0.5 w-5 h-5 accent-yellow-400 shrink-0"
              />
              <span>
                <span className="block text-sm font-bold text-white">{t('stackingLabel')}</span>
                <span className="block text-[11px] text-slate-400 leading-relaxed">{t('stackingDesc')}</span>
              </span>
            </label>
          </div>
        )}
        {!isBots && (
          <Field label={t('visibilityLabel')}>
            <select value={isPublic ? 'public' : 'private'} onChange={e => setIsPublic(e.target.value === 'public')} className={inputClass}>
              <option value="public">{t('visPublic')}</option>
              <option value="private">{t('visPrivate')}</option>
            </select>
          </Field>
        )}
        <button
          type="button"
          data-testid="submit-setup"
          onClick={() => void submit()}
          disabled={submitting}
          className="game-btn w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-display font-extrabold text-lg shadow-xl mt-2 flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Icon name="play" size={18} />
          <span>{isBots ? t('startBotMatchBtn') : t('createRoomBtn')}</span>
        </button>
      </div>
    </ScreenCard>
  );
}
