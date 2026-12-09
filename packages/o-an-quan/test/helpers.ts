import { DEFAULT_RULES, isQuanPit } from '../src';
import type { GameState, Pair, Pit, Player, Rules } from '../src';

export interface FixtureOptions {
  currentPlayer?: Player;
  capturedDan?: Pair<number>;
  capturedQuan?: Pair<number>;
  debt?: Pair<number>;
  rules?: Partial<Rules>;
  turnNumber?: number;
  repetitions?: Record<string, number>;
}

/**
 * Fixture rút gọn cho test luật đơn lẻ (không bắt buộc đủ 50 dân).
 * Ô không nêu = rỗng; hai ô quan mặc định có 1 quan, 0 dân. Kho mặc định 10 dân mỗi bên để
 * việc xuất quân của người kế tiếp không làm nhiễu phép thử.
 */
export function fixture(pits: Record<number, number | Partial<Pit>>, options: FixtureOptions = {}): GameState {
  const board: Pit[] = Array.from({ length: 12 }, (_, i) => ({ dan: 0, quan: isQuanPit(i) ? 1 : 0 }));
  for (const [key, value] of Object.entries(pits)) {
    const pit = board[Number(key)]!;
    if (typeof value === 'number') pit.dan = value;
    else Object.assign(pit, value);
  }
  return {
    pits: board,
    capturedDan: options.capturedDan ?? [10, 10],
    capturedQuan: options.capturedQuan ?? [0, 0],
    debt: options.debt ?? [0, 0],
    currentPlayer: options.currentPlayer ?? 0,
    firstPlayer: 0,
    turnNumber: options.turnNumber ?? 0,
    rules: { ...DEFAULT_RULES, ...options.rules },
    phase: 'AWAIT_MOVE',
    repetitions: options.repetitions ?? {},
    result: null,
    version: 0,
  };
}

export function seededRng(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** Bản sao sâu của state (state chỉ gồm dữ liệu JSON). */
export function snapshotOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
