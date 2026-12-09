import { COLS, DEFAULT_RULES, getPositionKey, ROWS } from '../src';
import type { Animal, GameState, Piece, Pos, Ruleset, Side } from '../src';

/** 'a1'..'g9' → tọa độ; hàng 9 là y = 0. */
export function sq(name: string): Pos {
  return { x: name.charCodeAt(0) - 97, y: 9 - Number(name[1]) };
}

export interface FixtureOptions {
  turn?: Side;
  noCapturePly?: number;
  rules?: Partial<Ruleset>;
}

/** Dựng thế cờ từ { a3: 'red cat', b5: 'blue rat' }; các ô không nêu đều trống. */
export function fixture(pieces: Record<string, `${Side} ${Animal}`>, options: FixtureOptions = {}): GameState {
  const board: (Piece | null)[][] = Array.from({ length: ROWS }, () => Array<Piece | null>(COLS).fill(null));
  for (const [name, spec] of Object.entries(pieces)) {
    const [side, animal] = spec.split(' ') as [Side, Animal];
    const { x, y } = sq(name);
    board[y]![x] = { id: `${side}-${animal}-${name}`, side, animal };
  }
  const state: GameState = {
    board,
    turn: options.turn ?? 'red',
    ply: 0,
    noCapturePly: options.noCapturePly ?? 0,
    positionCounts: {},
    rules: { ...DEFAULT_RULES, ...options.rules },
    result: null,
    lastMove: null,
  };
  state.positionCounts[getPositionKey(state)] = 1;
  return state;
}

export function mv(from: string, to: string) {
  return { from: sq(from), to: sq(to) };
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
