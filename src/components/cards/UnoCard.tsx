'use client';

import { forwardRef, memo, useMemo, type HTMLAttributes } from 'react';
import type { Card } from '@/engine';
import { cardBackHTML, cardFaceHTML } from './cardMarkup';

type Props = { card?: Card | null; className?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'dangerouslySetInnerHTML' | 'children'>;

/**
 * A card face (or back when `card` is null). The artwork string is memoised by
 * card id, so re-renders never rebuild the SVG and the DOM node stays stable.
 */
const UnoCardBase = forwardRef<HTMLDivElement, Props>(function UnoCard({ card, className = '', ...rest }, ref) {
  const id = card?.id ?? '__back';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => (card ? cardFaceHTML(card) : cardBackHTML()), [id]);
  return <div ref={ref} className={`uno-card ${className}`} {...rest} dangerouslySetInnerHTML={{ __html: html }} />;
});

export const UnoCard = memo(UnoCardBase);
