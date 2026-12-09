import type { Ball, GameState, Group, Player } from '../src';

export function seededRng(seed = 1): () => number {
  // mulberry32: các seed nhỏ liền nhau vẫn cho dãy số khác hẳn nhau.
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

/** Bản sao sâu của state (state chỉ gồm dữ liệu JSON). */
export function snapshotOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Dựng thế bi: `positions` là { id: [x, y] }; bi không nêu coi như đã rơi lỗ.
 * Bi cái mặc định ở (500, 500), bi số 8 mặc định ở (1000, 880) để state luôn hợp lệ.
 */
export function layout(
  positions: Record<number, [number, number]>,
  options: { turn?: Player; groups?: [Group | null, Group | null]; phase?: GameState['phase']; ballInHand?: GameState['ballInHand'] } = {},
): GameState {
  const all: Record<number, [number, number]> = { 0: [500, 500], 8: [1000, 880], ...positions };
  const balls: Ball[] = Array.from({ length: 16 }, (_, id) => {
    const pos = all[id];
    return pos ? { id, x: pos[0], y: pos[1], pocketed: false } : { id, x: 0, y: 0, pocketed: true };
  });
  return {
    balls,
    turn: options.turn ?? 0,
    groups: options.groups ?? [null, null],
    phase: options.phase ?? 'play',
    ballInHand: options.ballInHand ?? 'none',
    shotCount: 3,
    lastShot: null,
    result: null,
    version: 7,
  };
}

/** Vị trí bi sau một cú đánh giả định: các bi trong `pocketed` rơi lỗ, còn lại đứng yên. */
export function after(state: GameState, pocketed: number[]): Ball[] {
  return state.balls.map((ball) => (pocketed.includes(ball.id) ? { ...ball, pocketed: true } : { ...ball }));
}
