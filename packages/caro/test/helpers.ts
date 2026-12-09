import { createGame, makeMove } from '../src';
import type { Cell, GameState, Player, Position, Rules } from '../src';

/** Dựng bàn từ các dòng ký tự: 'X', 'O', '.' = trống. Thiếu dòng/cột thì coi là trống. */
export function boardFrom(size: number, rows: Record<number, string> | string[]): Cell[][] {
  const board: Cell[][] = Array.from({ length: size }, () => Array<Cell>(size).fill(null));
  const entries = Array.isArray(rows) ? rows.map((r, i) => [i, r] as const) : Object.entries(rows).map(([k, v]) => [Number(k), v] as const);
  for (const [r, line] of entries) {
    [...line].forEach((ch, c) => {
      if (ch === 'X' || ch === 'O') board[r]![c] = ch;
    });
  }
  return board;
}

/** State đang chơi với bàn dựng sẵn (cho test bot / test scan), đến lượt `turn`. */
export function stateFrom(rules: Rules, rows: Record<number, string> | string[], turn: Player): GameState {
  const base = createGame(rules);
  const board = boardFrom(rules.size, rows);
  const moves = board.flatMap((line, row) =>
    line.flatMap((cell, col) => (cell ? [{ row, col, player: cell, ply: 0 }] : [])),
  ).map((m, i) => ({ ...m, ply: i + 1 }));
  return { ...base, board, moves, currentPlayer: turn, version: moves.length };
}

/** Chơi lần lượt các nước (X trước), ném lỗi nếu có nước bị từ chối. */
export function play(rules: Rules, moves: Position[] | Array<[number, number]>): GameState {
  let state = createGame(rules);
  for (const m of moves) {
    const pos = Array.isArray(m) ? { row: m[0], col: m[1] } : m;
    const out = makeMove(state, state.currentPlayer, pos);
    if (!out.ok) throw new Error(`${out.error} at ${pos.row},${pos.col}`);
    state = out.state;
  }
  return state;
}

/** Xen kẽ nước của X và O thành một lịch sử hợp lệ. */
export function interleave(xs: Array<[number, number]>, os: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < Math.max(xs.length, os.length); i++) {
    if (xs[i]) out.push(xs[i]!);
    if (os[i]) out.push(os[i]!);
  }
  return out;
}

export function seededRng(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}
