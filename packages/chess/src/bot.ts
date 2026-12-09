// Bot cờ vua: negamax + alpha-beta + tìm kiếm tĩnh, đánh giá bằng giá trị quân và bảng vị trí.
// Dùng chung bộ sinh nước đi của engine; nước ở gốc luôn lấy từ getLegalMoves.

import { applyToPosition, getLegalMoves, inCheck, pseudoMoves } from './engine';
import type { GameState, LegalMove, Piece, PieceType, Position, Side } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface BotOptions {
  /** Nguồn ngẫu nhiên [0, 1); truyền hàm có seed để tái lập được. */
  rng?: () => number;
  /** Giới hạn thời gian tìm kiếm cho mức khó (ms). */
  timeLimitMs?: number;
  /** Độ sâu tối đa cho mức khó. */
  maxDepth?: number;
}

const VALUE: Record<PieceType, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
const MATE = 1_000_000;
const QUIESCENCE_DEPTH = 4;

// Bảng vị trí (Simplified Evaluation Function), nhìn từ phía Trắng, hàng 8 ở trên; Đen dùng bảng lật dọc.
// prettier-ignore
const PST: Record<PieceType, readonly number[]> = {
  P: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ],
  N: [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  B: [
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5, 10, 10,  5,  0,-10,
    -10,  5,  5, 10, 10,  5,  5,-10,
    -10,  0, 10, 10, 10, 10,  0,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  5,  0,  0,  0,  0,  5,-10,
    -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  R: [
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10, 10, 10, 10, 10,  5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  5,  5,  0,  0,  0,
  ],
  Q: [
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5,  5,  5,  5,  0,-10,
     -5,  0,  5,  5,  5,  5,  0, -5,
      0,  0,  5,  5,  5,  5,  0, -5,
    -10,  5,  5,  5,  5,  5,  0,-10,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20,
  ],
  K: [
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -10,-20,-20,-20,-20,-20,-20,-10,
     20, 20,  0,  0,  0,  0, 20, 20,
     20, 30, 10,  0,  0, 10, 30, 20,
  ],
};
// prettier-ignore
const KING_ENDGAME: readonly number[] = [
  -50,-40,-30,-20,-20,-30,-40,-50,
  -30,-20,-10,  0,  0,-10,-20,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-30,  0,  0,  0,  0,-30,-30,
  -50,-30,-30,-30,-30,-30,-30,-50,
];

class Timeout extends Error {}

/** Điểm thế cờ theo góc nhìn của `side`. */
export function evaluate(board: readonly (Piece | null)[], side: Side): number {
  let material = 0; // quân nặng nhẹ của cả hai bên, để nhận biết tàn cuộc
  const balance = { white: 0, black: 0 };
  const kings = { white: -1, black: -1 };
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p) continue;
    if (p.type === 'K') {
      kings[p.side] = i;
      continue;
    }
    if (p.type !== 'P') material += VALUE[p.type];
    balance[p.side] += VALUE[p.type] + PST[p.type][p.side === 'white' ? i : i ^ 56]!;
  }
  const endgame = material <= 2600;
  for (const s of ['white', 'black'] as const) {
    const k = kings[s];
    if (k >= 0) balance[s] += (endgame ? KING_ENDGAME : PST.K)[s === 'white' ? k : k ^ 56]!;
  }
  let score = balance.white - balance.black;
  // Tàn cuộc hơn quân: dồn Vua đối phương ra mép và đưa Vua mình lại gần, để biết đường chiếu hết.
  if (endgame && Math.abs(score) > 400 && kings.white >= 0 && kings.black >= 0) {
    const loser = score > 0 ? kings.black : kings.white;
    const winner = score > 0 ? kings.white : kings.black;
    const lx = loser & 7;
    const ly = loser >> 3;
    const edge = Math.max(3 - lx, lx - 4) + Math.max(3 - ly, ly - 4);
    const apart = Math.abs(lx - (winner & 7)) + Math.abs(ly - (winner >> 3));
    score += Math.sign(score) * (edge * 12 + (14 - apart) * 5);
  }
  return side === 'white' ? score : -score;
}

function moveOrder(board: readonly (Piece | null)[], m: LegalMove): number {
  let order = 0;
  if (m.capture) order += (m.kind === 'en_passant' ? VALUE.P : VALUE[board[m.to.y * 8 + m.to.x]!.type]) * 10 - VALUE[m.piece];
  if (m.promotion) order += VALUE[m.promotion];
  return order;
}

function ordered(position: Position, capturesOnly: boolean): LegalMove[] {
  const moves = pseudoMoves(position);
  const scored: { m: LegalMove; order: number }[] = [];
  for (const m of moves) {
    if (capturesOnly && !m.capture && m.promotion !== 'Q') continue;
    scored.push({ m, order: moveOrder(position.board, m) });
  }
  return scored.sort((a, b) => b.order - a.order).map((entry) => entry.m);
}

interface Search {
  deadline: number;
  nodes: number;
}

function quiesce(s: Search, position: Position, alpha: number, beta: number, depth: number): number {
  if ((++s.nodes & 511) === 0 && Date.now() > s.deadline) throw new Timeout();
  const side = position.turn;
  const stand = evaluate(position.board, side);
  if (depth === 0 || stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  let best = stand;
  for (const move of ordered(position, true)) {
    const next = applyToPosition(position, move);
    if (inCheck(next.board, side)) continue;
    const score = -quiesce(s, next, -beta, -alpha, depth - 1);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function negamax(s: Search, position: Position, depth: number, alpha: number, beta: number, ply: number): number {
  if (depth <= 0) return quiesce(s, position, alpha, beta, QUIESCENCE_DEPTH);
  if ((++s.nodes & 511) === 0 && Date.now() > s.deadline) throw new Timeout();
  const side = position.turn;
  let best = -Infinity;
  for (const move of ordered(position, false)) {
    const next = applyToPosition(position, move);
    if (inCheck(next.board, side)) continue; // nước không hợp lệ: để Vua mình bị chiếu
    const score = -negamax(s, next, depth - 1, -beta, -alpha, ply + 1);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  // Không có nước hợp lệ: bị chiếu hết (thua, càng sớm càng tệ) hoặc hết nước đi (hòa).
  if (best === -Infinity) return inCheck(position.board, side) ? -MATE + ply : 0;
  return best;
}

/** Nước tốt nhất ở độ sâu cho trước; ném Timeout nếu quá hạn. */
function searchRoot(state: GameState, moves: LegalMove[], depth: number, deadline: number): LegalMove {
  const s: Search = { deadline, nodes: 0 };
  const sorted = moves
    .map((m) => ({ m, order: moveOrder(state.board, m) }))
    .sort((a, b) => b.order - a.order)
    .map((entry) => entry.m);
  let best = sorted[0]!;
  let alpha = -Infinity;
  for (const move of sorted) {
    const score = -negamax(s, applyToPosition(state, move), depth - 1, -Infinity, -alpha, 1);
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

/** Chọn một nước hợp lệ cho bên đang đến lượt; null nếu ván đã kết thúc. */
export function chooseBotMove(state: GameState, difficulty: Difficulty, options: BotOptions = {}): LegalMove | null {
  const rng = options.rng ?? Math.random;
  // Xáo trước để các nước ngang điểm được chọn ngẫu nhiên (sắp xếp phía sau là ổn định).
  const moves = shuffle(getLegalMoves(state), rng);
  if (moves.length === 0) return null;
  const noLimit = Number.POSITIVE_INFINITY;

  // Dễ: một phần ba số lần đi bừa, còn lại nhìn trước đúng một nước.
  if (difficulty === 'easy') return rng() < 1 / 3 ? moves[0]! : searchRoot(state, moves, 1, noLimit);
  if (difficulty === 'medium') return searchRoot(state, moves, 2, noLimit);

  const deadline = Date.now() + (options.timeLimitMs ?? 1500);
  const maxDepth = options.maxDepth ?? 6;
  let best = searchRoot(state, moves, 2, noLimit);
  try {
    for (let depth = 3; depth <= maxDepth; depth++) best = searchRoot(state, moves, depth, deadline);
  } catch (err) {
    if (!(err instanceof Timeout)) throw err;
  }
  return best;
}
