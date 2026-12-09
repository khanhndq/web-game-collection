// Bot cờ thú: negamax + alpha-beta trên bản sao bàn cờ, dùng chung bộ sinh nước đi của engine.

import { COLS, DEN, getAllLegalMoves, movesOf, other, ROWS } from './engine';
import type { Animal, GameState, LegalMove, Piece, Side } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface BotOptions {
  /** Nguồn ngẫu nhiên [0, 1); truyền hàm có seed để tái lập được. */
  rng?: () => number;
  /** Giới hạn thời gian tìm kiếm cho mức khó (ms). */
  timeLimitMs?: number;
  /** Độ sâu tối đa cho mức khó. */
  maxDepth?: number;
}

type Board = (Piece | null)[][];

/** Giá trị quân: Chuột được tính cao vì là quân duy nhất hạ được Voi. */
const VALUE: Record<Animal, number> = {
  elephant: 1000,
  lion: 900,
  tiger: 800,
  leopard: 500,
  rat: 500,
  dog: 400,
  wolf: 300,
  cat: 200,
};
const WIN = 1_000_000;
/** Điểm thưởng cho mỗi ô tiến gần hang đối phương. */
const ADVANCE = 8;

class Timeout extends Error {}

function evaluate(board: Board, side: Side): number {
  let score = 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const piece = board[y]![x];
      if (!piece) continue;
      const target = DEN[other(piece.side)];
      const distance = Math.abs(x - target.x) + Math.abs(y - target.y);
      const value = VALUE[piece.animal] + (11 - distance) * ADVANCE;
      score += piece.side === side ? value : -value;
    }
  }
  return score;
}

function entersDen(move: LegalMove, side: Side): boolean {
  const den = DEN[other(side)];
  return move.to.x === den.x && move.to.y === den.y;
}

function orderMoves(board: Board, moves: LegalMove[], side: Side): LegalMove[] {
  const weight = (m: LegalMove) => {
    if (entersDen(m, side)) return WIN;
    const target = board[m.to.y]![m.to.x];
    return target ? VALUE[target.animal] : 0;
  };
  return moves.map((m) => ({ m, w: weight(m) })).sort((a, b) => b.w - a.w).map((entry) => entry.m);
}

interface Search {
  board: Board;
  deadline: number;
  nodes: number;
}

function negamax(s: Search, side: Side, depth: number, alpha: number, beta: number, ply: number): number {
  if ((++s.nodes & 1023) === 0 && Date.now() > s.deadline) throw new Timeout();
  const { board } = s;
  const moves = movesOf(board, side);
  if (moves.length === 0) return -WIN + ply; // hết quân hoặc hết nước
  if (depth === 0) return evaluate(board, side);
  let best = -Infinity;
  for (const move of orderMoves(board, moves, side)) {
    if (entersDen(move, side)) return WIN - ply;
    const piece = board[move.from.y]![move.from.x]!;
    const captured = board[move.to.y]![move.to.x] ?? null;
    board[move.from.y]![move.from.x] = null;
    board[move.to.y]![move.to.x] = piece;
    const score = -negamax(s, other(side), depth - 1, -beta, -alpha, ply + 1);
    board[move.from.y]![move.from.x] = piece;
    board[move.to.y]![move.to.x] = captured;
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Nước tốt nhất ở độ sâu cho trước; ném Timeout nếu quá hạn. */
function searchRoot(state: GameState, moves: LegalMove[], depth: number, deadline: number): LegalMove {
  const s: Search = { board: state.board.map((row) => row.slice()), deadline, nodes: 0 };
  const side = state.turn;
  let best = moves[0]!;
  let alpha = -Infinity;
  for (const move of orderMoves(s.board, moves, side)) {
    if (entersDen(move, side)) return move;
    const piece = s.board[move.from.y]![move.from.x]!;
    const captured = s.board[move.to.y]![move.to.x] ?? null;
    s.board[move.from.y]![move.from.x] = null;
    s.board[move.to.y]![move.to.x] = piece;
    const score = -negamax(s, other(side), depth - 1, -Infinity, -alpha, 1);
    s.board[move.from.y]![move.from.x] = piece;
    s.board[move.to.y]![move.to.x] = captured;
    if (score > alpha) {
      alpha = score;
      best = move;
    }
  }
  return best;
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Chọn một nước hợp lệ cho phe đang đến lượt; null nếu ván đã kết thúc. */
export function chooseBotMove(state: GameState, difficulty: Difficulty, options: BotOptions = {}): LegalMove | null {
  const rng = options.rng ?? Math.random;
  // Xáo trước để các nước ngang điểm được chọn ngẫu nhiên (sắp xếp phía sau là ổn định).
  const moves = shuffle(getAllLegalMoves(state), rng);
  if (moves.length === 0) return null;
  const noLimit = Number.POSITIVE_INFINITY;

  if (difficulty === 'easy') {
    // Dễ: thấy hang thì vào, còn lại một nửa số lần đi bừa, một nửa nhìn trước đúng một nước.
    const win = moves.find((m) => entersDen(m, state.turn));
    if (win) return win;
    return rng() < 0.5 ? moves[0]! : searchRoot(state, moves, 1, noLimit);
  }
  if (difficulty === 'medium') return searchRoot(state, moves, 3, noLimit);

  const deadline = Date.now() + (options.timeLimitMs ?? 1000);
  const maxDepth = options.maxDepth ?? 8;
  let best = searchRoot(state, moves, 2, noLimit);
  try {
    for (let depth = 3; depth <= maxDepth; depth++) best = searchRoot(state, moves, depth, deadline);
  } catch (err) {
    if (!(err instanceof Timeout)) throw err;
  }
  return best;
}
