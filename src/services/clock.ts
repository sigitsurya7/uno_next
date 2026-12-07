'use client';

/**
 * Shared clock for countdowns. Online, deadlines come from the server, so the
 * client keeps an offset (server time minus local time) updated on every snapshot.
 */
let offset = 0;

export function setServerTime(serverNow: number): void {
  // Smooth small jitter; jump on big corrections.
  const measured = serverNow - Date.now();
  offset = Math.abs(measured - offset) > 1500 ? measured : offset * 0.7 + measured * 0.3;
}

export function resetClock(): void {
  offset = 0;
}

export function nowMs(): number {
  return Date.now() + offset;
}
