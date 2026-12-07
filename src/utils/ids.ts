export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** 6 characters, no ambiguous letters/digits (same alphabet as the original). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  return code;
}

export function normalizeRoomCode(input: string): string {
  return String(input || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function getInitials(name: string): string {
  const parts = String(name || 'P').trim().split(/\s+/);
  if (parts.length >= 2 && parts[0][0] && parts[1][0]) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(name || 'PL').slice(0, 2).toUpperCase();
}

const AVATAR_STYLES = ['adventurer', 'avataaars', 'bottts-neutral', 'fun-emoji', 'lorelei'];

/** DiceBear avatar URL; style chosen from a hash of the seed (original behaviour). */
export function generateAvatarUrl(seed: string): string {
  const hash = Array.from(String(seed)).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const style = AVATAR_STYLES[hash % AVATAR_STYLES.length];
  return `https://api.dicebear.com/9.x/${style}/svg?seed=${encodeURIComponent(seed)}&backgroundType=gradientLinear`;
}
