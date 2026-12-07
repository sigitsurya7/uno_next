'use client';

import { useCallback } from 'react';
import { en, type TranslationKey } from './en';
import { id } from './id';
import { langStore } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import type { Card, CardColor, LogEvent } from '@/engine';

export type Lang = 'en' | 'id';
export type { TranslationKey };
export type TVars = Record<string, string | number>;

const DICTS: Record<Lang, Record<TranslationKey, string>> = { en, id };

export function translate(lang: Lang, key: TranslationKey, vars: TVars = {}): string {
  let str: string = DICTS[lang]?.[key] ?? en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) str = str.split(`{${k}}`).join(String(v));
  return str;
}

/** Translator bound to the current language (non-React callers, e.g. toasts). */
export function t(key: TranslationKey, vars?: TVars): string {
  return translate(langStore.getState().lang, key, vars);
}

export function colorName(lang: Lang, color: CardColor | 'wild' | null | undefined): string {
  return translate(lang, `color_${color ?? 'wild'}` as TranslationKey);
}

/** Localized card label (fix D11: the original card labels were English-only). */
export function cardLabel(lang: Lang, card: Card): string {
  const col = card.color === 'wild' ? '' : `${colorName(lang, card.color)} `;
  switch (card.type) {
    case 'number': return `${col}${card.value}`;
    case 'skip': return `${col}${translate(lang, 'card_skip')}`;
    case 'reverse': return `${col}${translate(lang, 'card_reverse')}`;
    case 'draw2': return `${col}${translate(lang, 'card_draw2', { n: card.value ?? 2 })}`;
    case 'wild4': return translate(lang, 'card_wild4', { n: card.value ?? 4 });
    default: return translate(lang, `card_${card.type}` as TranslationKey);
  }
}

/** Log events are stored language-neutral and rendered here, so switching language re-translates them. */
export function formatLogEvent(lang: Lang, ev: LogEvent | null): string {
  if (!ev) return '';
  const vars: TVars = {
    actor: ev.actor === null ? translate(lang, 'deckActor') : ev.actor ?? '',
    target: ev.target ?? '',
    challenger: ev.challenger ?? '',
    catcher: ev.catcher ?? '',
    color: colorName(lang, ev.color),
    card: ev.card ? cardLabel(lang, ev.card) : '',
    rule: ev.rule ? translate(lang, ev.rule === 'allDraw1' ? 'customRuleAllDraw1' : 'customRuleDraw3') : '',
    points: ev.points ?? 0,
    count: ev.count ?? 0,
    event: ev.event ? translate(lang, `event_${ev.event}` as TranslationKey) : ''
  };
  return translate(lang, ev.key, vars);
}

export function useLang(): Lang {
  return useStore(langStore, s => s.lang);
}

export function useT() {
  const lang = useLang();
  return useCallback((key: TranslationKey, vars?: TVars) => translate(lang, key, vars), [lang]);
}
