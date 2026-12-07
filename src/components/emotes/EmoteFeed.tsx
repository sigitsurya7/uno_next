'use client';

import { memo } from 'react';
import { useStore } from '@/store/createStore';
import { emoteFeedStore } from '@/services/emotes';
import { emoteSVG, type EmoteId } from './emoteArt';

const EmoteThumb = memo(function EmoteThumb({ id, size }: { id: EmoteId; size: number }) {
  return <span className="shrink-0" dangerouslySetInnerHTML={{ __html: emoteSVG(id, size) }} />;
});
export { EmoteThumb };

/** Corner pill tray with the 3 most recent emotes. */
export function EmoteFeed() {
  const items = useStore(emoteFeedStore, s => s.items);
  return (
    <div className="fixed right-2 top-[44%] sm:right-auto sm:top-auto sm:bottom-40 sm:left-3 z-[45] flex flex-col items-end sm:items-start gap-1.5 pointer-events-none max-w-[140px] sm:max-w-[190px]">
      {items.map(i => (
        <div key={i.key} className="animate-pop flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/85 border border-white/15 text-[11px] text-white shadow-lg">
          <EmoteThumb id={i.emoteId} size={18} />
          <span className="truncate font-semibold">{i.playerName}</span>
        </div>
      ))}
    </div>
  );
}
