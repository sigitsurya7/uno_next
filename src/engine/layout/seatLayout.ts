/**
 * Perimeter seating (ported 1:1 from the original computeSeatLayout).
 * Pure geometry, so it lives with the engine and is unit-tested.
 * Opponents are listed in turn order starting with the next seat after the
 * local player, which appears at the lower left.
 */
export interface SeatPosition {
  playerIndex: number;
  xPct: number;
  yPct: number;
  side: 'left' | 'right' | 'top';
}

export function computeSeatLayout(playerCount: number, localIndex: number, viewportWidth = 1280): SeatPosition[] {
  const oppCount = Math.max(1, playerCount - 1);
  const compact = viewportWidth < 680;
  const order: number[] = [];
  for (let step = 1; step <= oppCount; step++) order.push((localIndex + step) % playerCount);

  const presets: Record<number, Omit<SeatPosition, 'playerIndex'>[]> = {
    1: [{ xPct: 50, yPct: 14, side: 'top' }],
    2: [
      { xPct: compact ? 24 : 26, yPct: 19, side: 'top' },
      { xPct: compact ? 76 : 74, yPct: 19, side: 'top' }
    ],
    // Compact (phones): side seats sit above/below the centre piles instead of beside them.
    3: [
      { xPct: compact ? 15 : 12, yPct: compact ? 27 : 48, side: 'left' },
      { xPct: 50, yPct: compact ? 10 : 13, side: 'top' },
      { xPct: compact ? 85 : 88, yPct: compact ? 27 : 48, side: 'right' }
    ],
    4: [
      { xPct: compact ? 15 : 12, yPct: compact ? 76 : 60, side: 'left' },
      { xPct: compact ? 19 : 19, yPct: compact ? 15 : 21, side: 'left' },
      { xPct: compact ? 81 : 81, yPct: compact ? 15 : 21, side: 'right' },
      { xPct: compact ? 85 : 88, yPct: compact ? 76 : 60, side: 'right' }
    ]
  };

  const preset = presets[oppCount];
  if (preset) return preset.map((pos, i) => ({ playerIndex: order[i], ...pos }));

  // 5-9 opponents: elliptical arc from lower-left over the top to lower-right.
  // On narrow portrait screens the arc wraps further down the sides so pods
  // do not pile up above the centre piles.
  const startDeg = compact ? 150 : 192;
  const endDeg = compact ? 390 : 348;
  const rx = compact ? 37 : 41;
  const ry = compact ? 41 : 38;
  const seats: SeatPosition[] = [];
  for (let i = 0; i < oppCount; i++) {
    const t = i / (oppCount - 1);
    const rad = ((startDeg + t * (endDeg - startDeg)) * Math.PI) / 180;
    const xPct = Math.round((50 + rx * Math.cos(rad)) * 10) / 10;
    const yPct = Math.round((50 + ry * Math.sin(rad)) * 10) / 10;
    const side = xPct < 28 ? 'left' : xPct > 72 ? 'right' : 'top';
    seats.push({ playerIndex: order[i], xPct, yPct, side });
  }
  return seats;
}
