// Bot cờ tướng: negamax + alpha-beta + tìm kiếm tĩnh (chỉ xét nước ăn quân).
// Trong cây tìm kiếm dùng nước "giả hợp lệ" của engine và coi việc ăn được Tướng là thắng,
// nên nước để Tướng bị chiếu tự bị loại; nước ở gốc luôn lấy từ getLegalMoves.

import { COLS, generalsFacing, getLegalMoves, other, pseudoDestinations, ROWS } from './engine';
import type { Board } from './engine';
import type { GameState, Move, PieceType, Side } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface BotOptions {
  /** Nguồn ngẫu nhiên [0, 1); truyền hàm có seed để tái lập được. */
  rng?: () => number;
  /** Giới hạn thời gian tìm kiếm cho mức khó (ms). */
  timeLimitMs?: number;
  /** Độ sâu tối đa cho mức khó. */
  maxDepth?: number;
}

const VALUE: Record<PieceType, number> = { K: 10_000, R: 900, C: 450, H: 400, A: 200, E: 200, P: 100 };
const WIN = 1_000_000;
const QUIESCENCE_DEPTH = 4;

class Timeout extends Error {}

interface Search {
  board: Board;
  deadline: number;
  nodes: number;
}
interface Candidate {
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  /** Điểm sắp xếp: nước ăn quân giá trị cao bằng quân giá trị thấp đi trước. */
  order: number;
  victim: PieceType | null;
}

/** Điểm vị trí: Tốt qua sông và tiến sâu, Mã/Pháo/Xe ở các cột giữa. */
function positional(type: PieceType, side: Side, x: number, y: number): number {
  const centre = 4 - Math.abs(x - 4);
  switch (type) {
    case 'P': {
      const advanced = side === 'red' ? 6 - y : y - 3; // số hàng đã tiến kể từ vị trí ban đầu
      const acrossRiver = side === 'red' ? y <= 4 : y >= 5;
      return (acrossRiver ? 80 : 0) + advanced * 8 + (acrossRiver ? centre * 6 : 0);
    }
    case 'H':
      return centre * 8;
    case 'C':
      return centre * 4;
    case 'R':
      return centre * 3;
    default:
      return 0;
  }
}

function evaluate(board: Board, side: Side): number {
  let score = 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const piece = board[y]![x];
      if (!piece) continue;
      const value = VALUE[piece.type] + positional(piece.type, piece.side, x, y);
      score += piece.side === side ? value : -value;
    }
  }
  return score;
}

function candidates(board: Board, side: Side, capturesOnly: boolean): Candidate[] {
  const out: Candidate[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const piece = board[y]![x];
      if (piece?.side !== side) continue;
      for (const to of pseudoDestinations(board, x, y)) {
        const victim = board[to.y]![to.x]?.type ?? null;
        if (capturesOnly && !victim) continue;
        out.push({ fx: x, fy: y, tx: to.x, ty: to.y, victim, order: victim ? VALUE[victim] * 10 - VALUE[piece.type] : 0 });
      }
    }
  }
  return out.sort((a, b) => b.order - a.order);
}

function quiesce(s: Search, side: Side, alpha: number, beta: number, depth: number, ply: number): number {
  if ((++s.nodes & 1023) === 0 && Date.now() > s.deadline) throw new Timeout();
  const { board } = s;
  if (generalsFacing(board)) return WIN - ply; // đối phương vừa để lộ mặt Tướng
  const stand = evaluate(board, side);
  const moves = candidates(board, side, true);
  if (moves[0]?.victim === 'K') return WIN - ply;
  if (depth === 0 || stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  let best = stand;
  for (const m of moves) {
    const piece = board[m.fy]![m.fx]!;
    const captured = board[m.ty]![m.tx] ?? null;
    board[m.fy]![m.fx] = null;
    board[m.ty]![m.tx] = piece;
    const score = -quiesce(s, other(side), -beta, -alpha, depth - 1, ply + 1);
    board[m.fy]![m.fx] = piece;
    board[m.ty]![m.tx] = captured;
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function negamax(s: Search, side: Side, depth: number, alpha: number, beta: number, ply: number): number {
  if (depth <= 0) return quiesce(s, side, alpha, beta, QUIESCENCE_DEPTH, ply);
  if ((++s.nodes & 1023) === 0 && Date.now() > s.deadline) throw new Timeout();
  const { board } = s;
  if (generalsFacing(board)) return WIN - ply;
  const moves = candidates(board, side, false);
  if (moves[0]?.victim === 'K') return WIN - ply;
  let best = -WIN + ply; // không còn nước nào: thua (bí nước cũng là thua)
  for (const m of moves) {
    const piece = board[m.fy]![m.fx]!;
    const captured = board[m.ty]![m.tx] ?? null;
    board[m.fy]![m.fx] = null;
    board[m.ty]![m.tx] = piece;
    const score = -negamax(s, other(side), depth - 1, -beta, -alpha, ply + 1);
    board[m.fy]![m.fx] = piece;
    board[m.ty]![m.tx] = captured;
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Nước tốt nhất ở độ sâu cho trước; ném Timeout nếu quá hạn. */
function searchRoot(state: GameState, moves: Move[], depth: number, deadline: number): Move {
  const s: Search = { board: state.board.map((row) => row.slice()), deadline, nodes: 0 };
  const { board } = s;
  const side = state.turn;
  const ordered = moves
    .map((move) => ({ move, order: board[move.to.y]![move.to.x] ? VALUE[board[move.to.y]![move.to.x]!.type] : 0 }))
    .sort((a, b) => b.order - a.order);
  let best = ordered[0]!.move;
  let alpha = -Infinity;
  for (const { move } of ordered) {
    const piece = board[move.from.y]![move.from.x]!;
    const captured = board[move.to.y]![move.to.x] ?? null;
    board[move.from.y]![move.from.x] = null;
    board[move.to.y]![move.to.x] = piece;
    const score = -negamax(s, other(side), depth - 1, -Infinity, -alpha, 1);
    board[move.from.y]![move.from.x] = piece;
    board[move.to.y]![move.to.x] = captured;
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
export function chooseBotMove(state: GameState, difficulty: Difficulty, options: BotOptions = {}): Move | null {
  const rng = options.rng ?? Math.random;
  // Xáo trước để các nước ngang điểm được chọn ngẫu nhiên (sắp xếp phía sau là ổn định).
  const moves = shuffle(getLegalMoves(state), rng);
  if (moves.length === 0) return null;
  const noLimit = Number.POSITIVE_INFINITY;

  // Dễ: một phần ba số lần đi bừa, còn lại nhìn trước đúng một nước.
  if (difficulty === 'easy') return rng() < 1 / 3 ? moves[0]! : searchRoot(state, moves, 1, noLimit);
  if (difficulty === 'medium') return searchRoot(state, moves, 2, noLimit);

  const deadline = Date.now() + (options.timeLimitMs ?? 1200);
  const maxDepth = options.maxDepth ?? 6;
  let best = searchRoot(state, moves, 2, noLimit);
  try {
    for (let depth = 3; depth <= maxDepth; depth++) best = searchRoot(state, moves, depth, deadline);
  } catch (err) {
    if (!(err instanceof Timeout)) throw err;
  }
  return best;
}
