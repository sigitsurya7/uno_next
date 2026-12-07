/**
 * The 12 emote illustrations, ported from the original EmoteArt module.
 * Gradient ids are made unique per render so several copies can coexist.
 */
export const EMOTE_LIST = [
  'happy', 'laughing', 'crying', 'angry',
  'surprised', 'thinking', 'cool', 'love',
  'clapping', 'sleepy', 'facepalm', 'gg'
] as const;

export type EmoteId = (typeof EMOTE_LIST)[number];

export function isEmoteId(v: unknown): v is EmoteId {
  return typeof v === 'string' && (EMOTE_LIST as readonly string[]).includes(v);
}

let seq = 0;

export function emoteSVG(id: EmoteId, size = 48): string {
  const g = `eg_${id}_${(seq++).toString(36)}`;
  const open = `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" aria-hidden="true">`;
  const grad = (a: string, b: string, c: string, cx = '35%', cy = '28%', r = '70%') =>
    `<defs><radialGradient id="${g}" cx="${cx}" cy="${cy}" r="${r}"><stop offset="0%" stop-color="${a}"/><stop offset="55%" stop-color="${b}"/><stop offset="100%" stop-color="${c}"/></radialGradient></defs>`;

  switch (id) {
    case 'happy':
      return `${open}${grad('#bae6fd', '#38bdf8', '#0284c7')}
        <circle cx="32" cy="34" r="24" fill="url(#${g})"/>
        <ellipse cx="23" cy="22" rx="8" ry="4.5" fill="#fff" opacity="0.48" transform="rotate(-25 23 22)"/>
        <circle cx="22.5" cy="32" r="5" fill="#0f172a"/><circle cx="24" cy="30" r="1.8" fill="#fff"/>
        <circle cx="41.5" cy="32" r="5" fill="#0f172a"/><circle cx="43" cy="30" r="1.8" fill="#fff"/>
        <ellipse cx="16" cy="39" rx="3.5" ry="2" fill="#f472b6" opacity="0.55"/>
        <ellipse cx="48" cy="39" rx="3.5" ry="2" fill="#f472b6" opacity="0.55"/>
        <path d="M26 40 Q32 46 38 40" stroke="#0f172a" stroke-width="3" stroke-linecap="round" fill="none"/>
        <path d="M52 10 L54 15 L59 17 L54 19 L52 24 L50 19 L45 17 L50 15 Z" fill="#fde047"/></svg>`;
    case 'laughing':
      return `${open}${grad('#fef08a', '#facc15', '#ca8a04')}
        <circle cx="32" cy="34" r="24" fill="url(#${g})"/>
        <ellipse cx="23" cy="21" rx="8" ry="4" fill="#fff" opacity="0.45" transform="rotate(-20 23 21)"/>
        <path d="M18 30 Q23 24 28 30" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M36 30 Q41 24 46 30" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M21 37 Q32 51 43 37 Z" fill="#7f1d1d" stroke="#1e293b" stroke-width="2"/>
        <path d="M24 38 H40" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        <path class="svg-tear" d="M11 33 C9 37 13 39 14 36 Z" fill="#38bdf8"/>
        <path class="svg-tear" d="M53 33 C55 37 51 39 50 36 Z" fill="#38bdf8"/></svg>`;
    case 'crying':
      return `${open}${grad('#fed7aa', '#fb923c', '#c2410c', '35%', '25%')}
        <circle cx="32" cy="34" r="23" fill="url(#${g})"/>
        <path d="M18 25 Q23 22 27 26" stroke="#431407" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M46 25 Q41 22 37 26" stroke="#431407" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M19 32 Q23 29 27 32" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
        <path d="M37 32 Q41 29 45 32" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="32" cy="43" rx="8" ry="6" fill="#7f1d1d" stroke="#1e293b" stroke-width="2"/>
        <path class="svg-tear" d="M17 34 C13 41 19 46 21 41 C22 38 19 35 17 34 Z" fill="#38bdf8"/>
        <path class="svg-tear" style="animation-delay:0.35s" d="M47 34 C51 41 45 46 43 41 C42 38 45 35 47 34 Z" fill="#38bdf8"/></svg>`;
    case 'angry':
      return `${open}${grad('#fef08a', '#f59e0b', '#b91c1c', '35%', '28%', '72%')}
        <circle cx="32" cy="34" r="24" fill="url(#${g})"/>
        <path d="M16 24 L28 30" stroke="#1e293b" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M48 24 L36 30" stroke="#1e293b" stroke-width="3.6" stroke-linecap="round"/>
        <circle cx="23" cy="33" r="3.5" fill="#1e293b"/><circle cx="41" cy="33" r="3.5" fill="#1e293b"/>
        <rect x="21" y="41" width="22" height="8" rx="4" fill="#fff" stroke="#1e293b" stroke-width="2.2"/>
        <line x1="27" y1="41" x2="27" y2="49" stroke="#1e293b" stroke-width="1.6"/>
        <line x1="32" y1="41" x2="32" y2="49" stroke="#1e293b" stroke-width="1.6"/>
        <line x1="37" y1="41" x2="37" y2="49" stroke="#1e293b" stroke-width="1.6"/>
        <path d="M49 12 L53 16 M55 10 L57 15" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round"/></svg>`;
    case 'surprised':
      return `${open}${grad('#f5d0fe', '#c084fc', '#7e22ce')}
        <circle cx="32" cy="34" r="24" fill="url(#${g})"/>
        <ellipse cx="23" cy="21" rx="7" ry="4" fill="#fff" opacity="0.45" transform="rotate(-22 23 21)"/>
        <circle cx="23" cy="31" r="5.5" fill="#fff"/><circle cx="23" cy="31" r="3" fill="#0f172a"/><circle cx="24.2" cy="29.5" r="1.2" fill="#fff"/>
        <circle cx="41" cy="31" r="5.5" fill="#fff"/><circle cx="41" cy="31" r="3" fill="#0f172a"/><circle cx="42.2" cy="29.5" r="1.2" fill="#fff"/>
        <ellipse cx="32" cy="44" rx="5.5" ry="7" fill="#3b0764" stroke="#fff" stroke-width="1.5"/>
        <path d="M10 14 L15 18 M54 14 L49 18 M32 5 L32 9" stroke="#fde047" stroke-width="2.6" stroke-linecap="round"/></svg>`;
    case 'thinking':
      return `${open}${grad('#a7f3d0', '#2dd4bf', '#0f766e')}
        <circle cx="32" cy="34" r="23" fill="url(#${g})"/>
        <path d="M18 26 Q23 22 27 25" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M36 28 L46 27" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="23" cy="32" r="3.4" fill="#0f172a"/><circle cx="41" cy="33" r="3.4" fill="#0f172a"/>
        <path d="M26 42 Q32 40 37 43" stroke="#0f172a" stroke-width="2.8" stroke-linecap="round"/>
        <circle class="svg-float-up" cx="50" cy="18" r="3.5" fill="#fde047"/>
        <circle class="svg-float-up" style="animation-delay:0.35s" cx="56" cy="11" r="2.2" fill="#fde047"/></svg>`;
    case 'cool':
      return `${open}${grad('#fde68a', '#fbbf24', '#d97706')}
        <circle cx="32" cy="34" r="24" fill="url(#${g})"/>
        <rect x="13" y="25" width="17" height="11" rx="4" fill="#09090b" stroke="#fff" stroke-width="1.5"/>
        <rect x="34" y="25" width="17" height="11" rx="4" fill="#09090b" stroke="#fff" stroke-width="1.5"/>
        <line x1="30" y1="29" x2="34" y2="29" stroke="#09090b" stroke-width="3"/>
        <line x1="16" y1="28" x2="21" y2="33" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.8"/>
        <line x1="37" y1="28" x2="42" y2="33" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.8"/>
        <path d="M25 43 Q33 47 41 41" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'love':
      return `${open}${grad('#fda4af', '#f43f5e', '#be123c', '35%', '28%', '72%')}
        <path d="M32 55 C16 44 8 34 8 23 C8 14 15 9 23 9 C27.5 9 30.5 11.5 32 14.5 C33.5 11.5 36.5 9 41 9 C49 9 56 14 56 23 C56 34 48 44 32 55 Z" fill="url(#${g})"/>
        <ellipse cx="20" cy="18" rx="5.5" ry="3" fill="#fff" opacity="0.4" transform="rotate(-28 20 18)"/>
        <circle cx="24" cy="29" r="3.6" fill="#1e293b"/><circle cx="25" cy="27.8" r="1.3" fill="#fff"/>
        <circle cx="40" cy="29" r="3.6" fill="#1e293b"/><circle cx="41" cy="27.8" r="1.3" fill="#fff"/>
        <path d="M28 35 Q32 40 36 35" stroke="#1e293b" stroke-width="2.8" stroke-linecap="round"/>
        <path class="svg-float-up" d="M51 11 L52.5 14 L56 15.5 L52.5 17 L51 20 L49.5 17 L46 15.5 L49.5 14 Z" fill="#fde047"/></svg>`;
    case 'clapping':
      return `${open}${grad('#fef08a', '#f59e0b', '#b45309')}
        <circle cx="32" cy="34" r="24" fill="rgba(255,255,255,0.08)"/>
        <path d="M18 44 L24 22 C25 19 29 20 28 24 L25 35 L33 21 C35 18 39 20 37 24 L31 37 L39 26 C41 23 45 26 42 30 L34 46 C31 51 20 50 18 44 Z" fill="url(#${g})" stroke="#78350f" stroke-width="1.8"/>
        <path d="M15 16 L19 21 M32 9 L32 15 M49 16 L45 21" stroke="#fde047" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'sleepy':
      return `${open}${grad('#c7d2fe', '#818cf8', '#4338ca')}
        <circle cx="30" cy="36" r="22" fill="url(#${g})"/>
        <path d="M18 35 Q22 39 26 35" stroke="#1e1b4b" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M34 35 Q38 39 42 35" stroke="#1e1b4b" stroke-width="2.8" stroke-linecap="round"/>
        <circle cx="30" cy="45" r="3.5" fill="#1e1b4b"/>
        <text class="svg-float-up" x="43" y="22" fill="#fde047" font-family="var(--font-display),sans-serif" font-weight="700" font-size="14">Z</text>
        <text class="svg-float-up" style="animation-delay:0.45s" x="51" y="14" fill="#bae6fd" font-family="var(--font-display),sans-serif" font-weight="700" font-size="10">z</text></svg>`;
    case 'facepalm':
      return `${open}${grad('#fde68a', '#fbbf24', '#d97706')}
        <circle cx="32" cy="34" r="23" fill="url(#${g})"/>
        <path d="M21 44 Q32 40 42 44" stroke="#78350f" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M20 20 C24 18 30 22 32 30 L38 22 C41 20 44 23 42 27 L35 39 C31 43 22 41 20 35 Z" fill="#fed7aa" stroke="#9a3412" stroke-width="2"/>
        <path d="M49 20 C52 24 50 28 47 26 C45 24 47 21 49 20 Z" fill="#38bdf8"/></svg>`;
    case 'gg':
    default:
      return `${open}${grad('#6ee7b7', '#10b981', '#047857', '35%', '25%', '75%')}
        <circle cx="32" cy="32" r="25" fill="url(#${g})" stroke="#fde047" stroke-width="3.5"/>
        <text x="32" y="40" text-anchor="middle" fill="#fef08a" font-family="var(--font-display),sans-serif" font-weight="700" font-size="24" stroke="#064e3b" stroke-width="1">GG</text>
        <path d="M12 10 L14 14 L18 16 L14 18 L12 22 L10 18 L6 16 L10 14 Z" fill="#fde047"/>
        <path d="M53 42 L54.5 45 L58 46.5 L54.5 48 L53 51 L51.5 48 L48 46.5 L51.5 45 Z" fill="#fde047"/></svg>`;
  }
}
