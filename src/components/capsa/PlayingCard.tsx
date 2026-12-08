'use client';

import { memo } from 'react';
import { RED_SUITS, SUIT_SYMBOL, rankLabel, type PCard } from '@/games/capsa/cards';

/** A standard playing card (face up, or a back when `card` is null). */
export const PlayingCard = memo(function PlayingCard({ card, size = 'md', picked = false, dim = false, onClick, testId }: {
  card: PCard | null;
  size?: 'sm' | 'md';
  picked?: boolean;
  dim?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  const dims = size === 'sm' ? 'w-[30px] h-[42px] sm:w-[38px] sm:h-[54px] rounded-md' : 'w-[52px] h-[74px] sm:w-[64px] sm:h-[90px] rounded-xl';
  if (!card) {
    return <div className={`${dims} shrink-0 bg-gradient-to-br from-sky-700 to-indigo-900 border-2 border-white/70 shadow`} aria-hidden="true" />;
  }
  const red = RED_SUITS.has(card.suit);
  const label = `${rankLabel(card.rank)}${SUIT_SYMBOL[card.suit]}`;
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      data-testid={testId}
      data-card={card.id}
      aria-label={label}
      aria-pressed={onClick ? picked : undefined}
      className={`${dims} shrink-0 relative bg-white shadow-md border transition-transform select-none ${red ? 'text-red-600' : 'text-slate-900'} ${picked ? 'border-yellow-400 ring-4 ring-yellow-300 -translate-y-2' : 'border-slate-300'} ${dim ? 'opacity-45' : ''} ${onClick ? 'cursor-pointer active:scale-95' : ''}`}
    >
      <span className={`absolute left-1 top-0.5 font-extrabold leading-none ${size === 'sm' ? 'text-[11px] sm:text-xs' : 'text-sm sm:text-base'}`}>
        {rankLabel(card.rank)}
        <span className="block">{SUIT_SYMBOL[card.suit]}</span>
      </span>
      <span className={`absolute inset-0 flex items-center justify-center ${size === 'sm' ? 'text-base sm:text-xl' : 'text-2xl sm:text-3xl'}`}>{SUIT_SYMBOL[card.suit]}</span>
    </Tag>
  );
});
