/** Where the covers lie: in the pile, while flipping, and spread out into the grid. */

export const COVER_HEIGHT = 240;
export const TILE_HEIGHT = 196;
export const TILE_GAP = 10;
/** How far each card peeks out below the one before it. */
const PEEK = 13;
const DEEPEST = 3;
/** Fewer cards than this would show the same one leaving and lying at the back. */
const LEAST_CARDS = DEEPEST + 2;

/** Which session each card shows. With few sessions they come back, so the pile never runs out. */
export function cardsOf(sessions: number): number[] {
  if (sessions <= 1) return sessions === 1 ? [0] : [];
  const rounds = Math.ceil(LEAST_CARDS / sessions);
  return Array.from({ length: sessions * rounds }, (_, card) => card % sessions);
}

export function wrap(value: number, count: number): number {
  'worklet';
  return ((value % count) + count) % count;
}

/** 0 is in front, 1 lies behind it, and from 0 to -1 a card leaves to the left. */
export function depthOf(card: number, at: number, cards: number): number {
  'worklet';
  if (cards === 1) return 0;
  const depth = wrap(card - at, cards);
  return depth > cards - 1 ? depth - cards : depth;
}

/** Whether this card goes to the grid. Exactly one card of each session does. */
export function isTile(depth: number, sessions: number, cards: number): boolean {
  'worklet';
  return wrap(Math.floor(depth + 0.5), cards) < sessions;
}

export function placeInPile(depth: number, width: number) {
  'worklet';
  if (depth < 0) {
    return { x: depth * (width + 60), y: -depth * 10, scale: 1, turn: depth * 9, seen: 1, words: 1, over: 200 };
  }
  const deep = Math.min(depth, DEEPEST);
  return {
    x: 0,
    y: deep * PEEK,
    scale: 1 - deep * 0.07,
    turn: 0,
    seen: Math.min(1, DEEPEST - deep),
    words: Math.max(0, 1 - deep),
    over: 100 - Math.round(deep * 10),
  };
}

/** The card to stop at. A quick flick is enough, and never skips a card. */
export function nextStop(from: number, at: number, speed: number): number {
  'worklet';
  const start = Math.round(from);
  if (Math.abs(speed) > 0.6) return start + Math.sign(speed);
  return Math.min(start + 1, Math.max(start - 1, Math.round(at)));
}

export const columnsFor = (fontScale: number) => (fontScale > 1.5 ? 1 : 2);
export const tileWidth = (width: number, columns: number) => (width - (columns - 1) * TILE_GAP) / columns;

/** How far to pull for the whole way between the pile and the grid. */
export const PULL = 300;
/** Below the 8 where a list starts to scroll, so the pile and the grid notice a finger first. */
export const FIRST = 6;
export const SPRING = { stiffness: 190, damping: 24, mass: 1 } as const;
