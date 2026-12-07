import type { Card, CardColorOrWild } from '@/engine';

/**
 * Card artwork as SVG/HTML strings. One source of truth for the React card
 * component and the imperative flight layer. Content is built only from engine
 * data (never user input), so it is safe to inject.
 *
 * The face uses an original layout (rounded centre panel and diagonal sheen)
 * and the back an original four-color emblem, so the deck does not copy any
 * commercial card design. Corner indices are SVG instead of the original
 * Unicode glyphs (fix D12).
 */

export const COLOR_HEX: Record<CardColorOrWild, string> = {
  red: '#e52521',
  blue: '#1d63dc',
  green: '#22a447',
  yellow: '#eab308',
  wild: '#18181b'
};

const GRADIENT: Record<CardColorOrWild, string> = {
  red: 'linear-gradient(155deg,#ef4444 0%,#dc2626 55%,#991b1b 100%)',
  blue: 'linear-gradient(155deg,#3b82f6 0%,#1d4ed8 55%,#1e3a8a 100%)',
  green: 'linear-gradient(155deg,#22c55e 0%,#15803d 55%,#14532d 100%)',
  yellow: 'linear-gradient(155deg,#facc15 0%,#eab308 55%,#a16207 100%)',
  wild: 'linear-gradient(155deg,#27272a 0%,#18181b 60%,#09090b 100%)'
};

const OUTLINE = 'stroke="#0f172a" stroke-width="1.6" paint-order="stroke"';

/** Small corner index, drawn in a 24x24 box. */
function cornerSVG(card: Card): string {
  const text = (s: string, size = 15) =>
    `<text x="12" y="17" text-anchor="middle" font-family="var(--font-display),sans-serif" font-weight="700" font-size="${size}" fill="#fff" ${OUTLINE}>${s}</text>`;
  let body: string;
  switch (card.type) {
    case 'number': body = text(String(card.value)); break;
    case 'draw2': { const v = `+${card.value ?? 2}`; body = text(v, v.length > 2 ? 10 : 13); break; }
    case 'wild4': { const v = `+${card.value ?? 4}`; body = text(v, v.length > 2 ? 10 : 13); break; }
    case 'skip':
      body = '<circle cx="12" cy="12" r="7" fill="none" stroke="#fff" stroke-width="2.6"/><line x1="7" y1="17" x2="17" y2="7" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>';
      break;
    case 'reverse':
      body = '<path d="M6 10h10l-3-3M18 14H8l3 3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
      break;
    case 'wild':
      body = '<path d="M12 12V4a8 8 0 0 1 8 8z" fill="#e52521"/><path d="M12 12h8a8 8 0 0 1-8 8z" fill="#1d63dc"/><path d="M12 12v8a8 8 0 0 1-8-8z" fill="#facc15"/><path d="M12 12H4a8 8 0 0 1 8-8z" fill="#22a447"/>';
      break;
    case 'swap':
      body = '<path d="M5 9h13l-3-3M19 15H6l3 3" fill="none" stroke="#fde047" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
      break;
    case 'shuffle':
      body = '<path d="M4 7c6 0 7 10 14 10M4 17c6 0 7-10 14-10" fill="none" stroke="#4ade80" stroke-width="2.4" stroke-linecap="round"/>';
      break;
    case 'custom':
      body = '<polygon points="12,3 14.6,9 21,9.5 16,13.6 17.6,20 12,16.5 6.4,20 8,13.6 3,9.5 9.4,9" fill="#fde047"/>';
      break;
    default: body = '';
  }
  return `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">${body}</svg>`;
}

function centerSVG(card: Card): string {
  switch (card.type) {
    case 'number': {
      const underline = card.value === 6 || card.value === 9
        ? '<rect x="27" y="70" width="26" height="4.5" rx="2" fill="#fff" stroke="#0f172a" stroke-width="1.5"/>'
        : '';
      return `<svg class="card-art" viewBox="0 0 80 100" width="100%" height="100%" aria-hidden="true">
        <text x="40" y="65" text-anchor="middle" font-family="var(--font-display),sans-serif" font-weight="700" font-size="48" fill="#fff" stroke="#0f172a" stroke-width="4" paint-order="stroke">${card.value}</text>${underline}</svg>`;
    }
    case 'skip':
      return `<svg viewBox="0 0 48 48" width="46%" aria-hidden="true"><circle cx="24" cy="24" r="16" fill="none" stroke="#0f172a" stroke-width="9"/><circle cx="24" cy="24" r="16" fill="none" stroke="#fff" stroke-width="6"/><line x1="13" y1="35" x2="35" y2="13" stroke="#0f172a" stroke-width="9" stroke-linecap="round"/><line x1="13" y1="35" x2="35" y2="13" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>`;
    case 'reverse':
      return `<svg viewBox="0 0 48 48" width="48%" aria-hidden="true"><path d="M12 21 L29 10 L29 16 L38 16 L38 23 L29 23 L29 26 Z" fill="#fff" stroke="#0f172a" stroke-width="1.5"/><path d="M36 27 L19 38 L19 32 L10 32 L10 25 L19 25 L19 22 Z" fill="#fff" stroke="#0f172a" stroke-width="1.5"/></svg>`;
    case 'draw2':
      return `<svg viewBox="0 0 56 56" width="54%" aria-hidden="true"><rect x="10" y="14" width="20" height="28" rx="4" fill="#fff" stroke="#0f172a" stroke-width="2.5" transform="rotate(-10 20 28)"/><rect x="25" y="9" width="20" height="28" rx="4" fill="#fff" stroke="#0f172a" stroke-width="2.5" transform="rotate(8 35 23)"/><text x="28" y="52" text-anchor="middle" font-family="var(--font-display),sans-serif" font-weight="700" font-size="16" fill="#fff" stroke="#0f172a" stroke-width="3" paint-order="stroke">+${card.value ?? 2}</text></svg>`;
    case 'wild':
      return `<svg viewBox="0 0 56 56" width="56%" aria-hidden="true"><g transform="rotate(-16 28 28)"><path d="M28 28 L28 6 A22 22 0 0 1 50 28 Z" fill="#e52521"/><path d="M28 28 L50 28 A22 22 0 0 1 28 50 Z" fill="#1d63dc"/><path d="M28 28 L28 50 A22 22 0 0 1 6 28 Z" fill="#facc15"/><path d="M28 28 L6 28 A22 22 0 0 1 28 6 Z" fill="#22a447"/><circle cx="28" cy="28" r="22" fill="none" stroke="#fff" stroke-width="3"/></g></svg>`;
    case 'wild4':
      return `<svg viewBox="0 0 64 64" width="64%" aria-hidden="true"><rect x="8" y="20" width="16" height="24" rx="3" fill="#e52521" stroke="#fff" stroke-width="2" transform="rotate(-14 16 32)"/><rect x="19" y="13" width="16" height="24" rx="3" fill="#1d63dc" stroke="#fff" stroke-width="2" transform="rotate(-4 27 25)"/><rect x="30" y="17" width="16" height="24" rx="3" fill="#facc15" stroke="#fff" stroke-width="2" transform="rotate(7 38 29)"/><rect x="39" y="24" width="16" height="24" rx="3" fill="#22a447" stroke="#fff" stroke-width="2" transform="rotate(16 47 36)"/>${(card.value ?? 4) !== 4 ? `<text x="32" y="62" text-anchor="middle" font-family="var(--font-display),sans-serif" font-weight="700" font-size="15" fill="#fff" stroke="#0f172a" stroke-width="3" paint-order="stroke">+${card.value}</text>` : ''}</svg>`;
    case 'swap':
      return `<svg viewBox="0 0 56 56" width="56%" fill="none" aria-hidden="true"><circle cx="28" cy="28" r="21" stroke="#fde047" stroke-width="2.5" stroke-dasharray="6 4"/><path d="M16 22 H40 M33 15 L40 22 L33 29" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M40 34 H16 M23 27 L16 34 L23 41" stroke="#f43f5e" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'shuffle':
      return `<svg viewBox="0 0 56 56" width="56%" fill="none" aria-hidden="true"><path d="M12 18 C22 18 24 38 38 38 L44 38 M38 32 L44 38 L38 44" stroke="#4ade80" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 38 C22 38 24 18 38 18 L44 18 M38 12 L44 18 L38 24" stroke="#facc15" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'custom':
      return `<svg viewBox="0 0 56 56" width="56%" aria-hidden="true"><polygon points="28,6 34,20 50,22 38,32 41,48 28,40 15,48 18,32 6,22 22,20" fill="#fde047" stroke="#fff" stroke-width="2.5"/></svg>`;
    default:
      return '';
  }
}

/** Inner HTML for a card face (goes inside a `.uno-card` element). */
export function cardFaceHTML(card: Card): string {
  const corner = cornerSVG(card);
  return `<div class="uno-card-inner" style="background:${GRADIENT[card.color]}">
    <div style="position:absolute;inset:0;background:repeating-linear-gradient(135deg,rgba(255,255,255,.07) 0 6px,transparent 6px 14px);pointer-events:none"></div>
    <div style="position:absolute;left:14%;right:14%;top:16%;bottom:16%;border-radius:22%;border:2.5px solid rgba(255,255,255,.85);background:rgba(255,255,255,.12);pointer-events:none"></div>
    <div style="position:absolute;top:4px;left:4px;width:20px;height:20px">${corner}</div>
    <div style="position:relative;z-index:1;display:flex;align-items:center;justify-content:center;width:100%;height:100%">${centerSVG(card)}</div>
    <div style="position:absolute;bottom:4px;right:4px;width:20px;height:20px;transform:rotate(180deg)">${corner}</div>
  </div>`;
}

/** Inner HTML for a card back: original four-color emblem. */
export function cardBackHTML(): string {
  return `<div class="uno-card-inner" style="background:linear-gradient(155deg,#1e293b 0%,#09090b 100%)">
    <div style="position:absolute;inset:6px;border-radius:9px;border:2px solid rgba(253,224,71,.55)"></div>
    <svg viewBox="0 0 60 60" width="62%" aria-hidden="true">
      <g transform="rotate(45 30 30)">
        <rect x="14" y="14" width="14" height="14" rx="3" fill="#e52521"/>
        <rect x="32" y="14" width="14" height="14" rx="3" fill="#1d63dc"/>
        <rect x="14" y="32" width="14" height="14" rx="3" fill="#22a447"/>
        <rect x="32" y="32" width="14" height="14" rx="3" fill="#facc15"/>
      </g>
      <circle cx="30" cy="30" r="27" fill="none" stroke="#fde047" stroke-width="2" opacity=".7"/>
    </svg>
  </div>`;
}
