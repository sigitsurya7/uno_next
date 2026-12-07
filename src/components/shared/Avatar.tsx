'use client';

import { memo, useState } from 'react';
import { getInitials } from '@/utils/ids';

/** DiceBear avatar with an initials fallback (React-safe replacement for inline onerror, fix D15). */
export const Avatar = memo(function Avatar({ src, name, size = 40 }: { src: string; name: string; size?: number }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === src || !src;
  return (
    <div
      className="rounded-full overflow-hidden bg-gradient-to-br from-emerald-500 to-teal-700 border-2 border-white/30 flex items-center justify-center font-bold text-white shrink-0 shadow-md"
      style={{ width: size, height: size }}
    >
      {failed ? (
        <span className="font-display" style={{ fontSize: Math.max(11, size * 0.36) }}>{getInitials(name)}</span>
      ) : (
        <img src={src} alt={name} width={size} height={size} className="w-full h-full object-cover" draggable={false} onError={() => setFailedSrc(src)} />
      )}
    </div>
  );
});
