// Bot Ô ăn quan. Dùng chung simulateMove của engine nên không có luật riêng; một nút tìm kiếm là một lượt đầy đủ.

import { calculateScores, getLegalMoves, other, PLAYER_PITS, simulateMove } from './engine';
import type { GameState, Move, Player } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface BotOptions {
  /** Nguồn ngẫu nhiên [0, 1); truyền hàm có seed để tái lập được. */
  rng?: () => number;
  /** Giới hạn thời gian tìm kiếm cho mức khó (ms). */
  timeLimitMs?: number;
  /** Độ sâu tối đa cho mức khó (số lượt, tính cả hai bên). */
  maxDepth?: number;
}

const WIN_BONUS = 10_000;
/** Dân còn nằm bên mình sẽ về kho mình khi ván kết thúc, nên có giá trị một phần. */
const SIDE_STONE_VALUE = 0.25;

class Timeout extends Error {}

/** Đánh giá thế cờ theo góc nhìn của `me`. */
function evaluate(state: GameState, me: Player): number {
  const opponent = other(me);
  const scores = calculateScores(state);
  const diff = scores[me] - scores[opponent];
  if (state.result) {
    if (state.result.winner === 'DRAW') return 0;
    return diff + (state.result.winner === me ? WIN_BONUS : -WIN_BONUS);
  }
  const side = (p: Player) => PLAYER_PITS[p].reduce((sum, i) => sum + state.pits[i]!.dan, 0);
  return diff + SIDE_STONE_VALUE * (side(me) - side(opponent));
}

function negamax(state: GameState, depth: number, alpha: number, beta: number, deadline: number): number {
  const me = state.currentPlayer;
  if (depth === 0 || state.phase === 'FINISHED') return evaluate(state, me);
  if (Date.now() > deadline) throw new Timeout();
  let best = -Infinity;
  // Xét trước nước có điểm tĩnh cao để cắt tỉa alpha-beta sớm hơn.
  const children = getLegalMoves(state)
    .map((move) => simulateMove(state, move))
    .map((next) => ({ next, quick: evaluate(next, me) }))
    .sort((x, y) => y.quick - x.quick);
  for (const { next, quick } of children) {
    // Ván kết thúc trong lượt này (thu quân hoặc hòa kỹ thuật): lấy luôn điểm theo người vừa đi.
    const score = next.phase === 'FINISHED' ? quick : -negamax(next, depth - 1, -beta, -alpha, deadline);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Điểm của từng nước ở gốc với độ sâu cho trước. */
function scoreMoves(state: GameState, moves: Move[], depth: number, deadline: number): number[] {
  const me = state.currentPlayer;
  return moves.map((move) => {
    const next = simulateMove(state, move);
    if (next.phase === 'FINISHED') return evaluate(next, me);
    return -negamax(next, depth - 1, -Infinity, Infinity, deadline);
  });
}

function pickBest(moves: Move[], scores: number[], rng: () => number): Move {
  const top = Math.max(...scores);
  const best = moves.filter((_, i) => scores[i]! >= top - 1e-9);
  return best[Math.min(best.length - 1, Math.floor(rng() * best.length))]!;
}

/** Chọn một nước hợp lệ cho người đang đến lượt; null nếu ván đã kết thúc. */
export function chooseBotMove(state: GameState, difficulty: Difficulty, options: BotOptions = {}): Move | null {
  const moves = getLegalMoves(state);
  if (moves.length === 0) return null;
  const rng = options.rng ?? Math.random;
  if (difficulty === 'easy') return moves[Math.min(moves.length - 1, Math.floor(rng() * moves.length))]!;

  const noLimit = Number.POSITIVE_INFINITY;
  // Vừa: nhìn nước của mình và câu trả lời tốt nhất của đối thủ.
  if (difficulty === 'medium') return pickBest(moves, scoreMoves(state, moves, 2, noLimit), rng);

  // Khó: đào sâu dần tới khi hết thời gian, giữ kết quả của độ sâu hoàn tất gần nhất.
  const deadline = Date.now() + (options.timeLimitMs ?? 900);
  const maxDepth = options.maxDepth ?? 8;
  let scores = scoreMoves(state, moves, 2, noLimit);
  try {
    for (let depth = 3; depth <= maxDepth; depth++) scores = scoreMoves(state, moves, depth, deadline);
  } catch (err) {
    if (!(err instanceof Timeout)) throw err;
  }
  return pickBest(moves, scores, rng);
}
