import { makeMove } from '../src';
import type { GameState, Move, PromotionType, Square } from '../src';

/** 'a1'..'h8' → tọa độ; hàng 8 là y = 0. */
export function sq(name: string): Square {
  return { x: name.charCodeAt(0) - 97, y: 8 - Number(name[1]) };
}

/** 'e2e4' hoặc 'e7e8q' → nước đi. */
export function mv(text: string): Move {
  const promotion = text[4]?.toUpperCase() as PromotionType | undefined;
  return { from: sq(text.slice(0, 2)), to: sq(text.slice(2, 4)), ...(promotion ? { promotion } : {}) };
}

export function play(state: GameState, ...moves: string[]): GameState {
  for (const text of moves) {
    const outcome = makeMove(state, mv(text));
    if (!outcome.ok) throw new Error(`Nước ${text} bị từ chối: ${outcome.error}`);
    state = outcome.state;
  }
  return state;
}

/** Bản sao sâu của state (state chỉ gồm dữ liệu JSON). */
export function snapshotOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function seededRng(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}
