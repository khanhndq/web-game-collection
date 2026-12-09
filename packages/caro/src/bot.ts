// Bot cờ caro. Chỉ dùng luật của engine (getWinningLines) để quyết định thắng/thua,
// nên không bao giờ coi chuỗi 6+ hay 5 quân bị chặn hai đầu là thắng khi luật không cho phép.

import { DIRECTIONS, getWinningLines, opposite } from './engine';
import type { Cell, GameState, Player, Position, Rules } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface BotOptions {
  /** Nguồn ngẫu nhiên [0, 1); truyền hàm có seed để tái lập được. */
  rng?: () => number;
  /** Giới hạn thời gian tìm kiếm cho mức khó (ms). */
  timeLimitMs?: number;
  /** Độ sâu tối đa cho mức khó (số nước, tính cả hai bên). */
  maxDepth?: number;
}

// Điểm của một "cửa sổ" 5 ô liên tiếp chỉ chứa quân một phe, theo số quân đã có trong đó.
const ATTACK = [1, 12, 90, 900, 100_000];
const DEFENSE = [0, 8, 70, 700, 30_000];
const WINDOW_VALUE = [0, 1, 12, 120, 1500, 0];
const WIN_SCORE = 10_000_000;
const ROOT_WIDTH = 14;
const NODE_WIDTH = 9;

class Timeout extends Error {}

function inBounds(n: number, r: number, c: number): boolean {
  return r >= 0 && c >= 0 && r < n && c < n;
}

/** Ô trống cách quân gần nhất không quá `radius` ô. */
function candidates(board: Cell[][], radius: number): Position[] {
  const n = board.length;
  const out: Position[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (board[r]![c] !== null) continue;
      let near = false;
      for (let dr = -radius; dr <= radius && !near; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          if (inBounds(n, r + dr, c + dc) && board[r + dr]![c + dc] !== null) {
            near = true;
            break;
          }
        }
      }
      if (near) out.push({ row: r, col: c });
    }
  }
  return out;
}

/** Giá trị của việc đặt quân `me` vào (r, c): vừa tấn công vừa cản các cửa sổ của đối phương. */
function cellScore(board: Cell[][], r: number, c: number, me: Player): number {
  const n = board.length;
  let score = 0;
  for (const [dr, dc] of DIRECTIONS) {
    for (let k = -4; k <= 0; k++) {
      const r0 = r + k * dr;
      const c0 = c + k * dc;
      if (!inBounds(n, r0, c0) || !inBounds(n, r0 + 4 * dr, c0 + 4 * dc)) continue;
      let mine = 0;
      let theirs = 0;
      for (let i = 0; i < 5; i++) {
        const v = board[r0 + i * dr]![c0 + i * dc];
        if (v === me) mine++;
        else if (v !== null) theirs++;
      }
      if (mine > 0 && theirs > 0) continue;
      score += theirs === 0 ? ATTACK[mine]! : DEFENSE[theirs]!;
    }
  }
  return score;
}

/** Đánh giá tĩnh cả bàn theo góc nhìn của `me`, khi đối phương là người sắp đi. */
function evaluate(board: Cell[][], me: Player): number {
  const n = board.length;
  let score = 0;
  for (const [dr, dc] of DIRECTIONS) {
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!inBounds(n, r + 4 * dr, c + 4 * dc)) continue;
        let mine = 0;
        let theirs = 0;
        for (let i = 0; i < 5; i++) {
          const v = board[r + i * dr]![c + i * dc];
          if (v === me) mine++;
          else if (v !== null) theirs++;
        }
        if (mine > 0 && theirs === 0) score += WINDOW_VALUE[mine]!;
        else if (theirs > 0 && mine === 0) score -= WINDOW_VALUE[theirs]! * 1.5; // đối phương có lượt
      }
    }
  }
  return score;
}

function wins(board: Cell[][], pos: Position, player: Player, rules: Rules): boolean {
  board[pos.row]![pos.col] = player;
  const won = getWinningLines(board, pos, rules).length > 0;
  board[pos.row]![pos.col] = null;
  return won;
}

/** Các ô mà `player` đặt vào là thắng ngay theo đúng luật của ván. */
export function findWinningMoves(state: GameState, player: Player): Position[] {
  const board = state.board.map((line) => line.slice());
  return candidates(board, 1).filter((pos) => wins(board, pos, player, state.rules));
}

function ranked(board: Cell[][], me: Player, limit: number): Position[] {
  return candidates(board, 2)
    .map((pos) => ({ pos, score: cellScore(board, pos.row, pos.col, me) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.pos);
}

function pick<T>(items: T[], rng: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))]!;
}

function bestByHeuristic(board: Cell[][], pool: Position[], me: Player, rng: () => number): Position {
  let best: Position[] = [];
  let bestScore = -Infinity;
  for (const pos of pool) {
    const score = cellScore(board, pos.row, pos.col, me);
    if (score > bestScore) {
      bestScore = score;
      best = [pos];
    } else if (score === bestScore) best.push(pos);
  }
  return pick(best, rng);
}

function search(board: Cell[][], rules: Rules, me: Player, maxDepth: number, deadline: number): Position | null {
  let nodes = 0;

  const negamax = (player: Player, depth: number, alpha: number, beta: number): number => {
    if ((++nodes & 255) === 0 && Date.now() > deadline) throw new Timeout();
    const moves = ranked(board, player, NODE_WIDTH);
    if (moves.length === 0) return 0;
    let best = -Infinity;
    for (const pos of moves) {
      let score: number;
      if (wins(board, pos, player, rules)) {
        score = WIN_SCORE + depth; // thắng càng sớm càng tốt
      } else {
        board[pos.row]![pos.col] = player;
        score = depth <= 1 ? evaluate(board, player) : -negamax(opposite(player), depth - 1, -beta, -alpha);
        board[pos.row]![pos.col] = null;
      }
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  };

  const rootMoves = ranked(board, me, ROOT_WIDTH);
  let bestMove = rootMoves[0] ?? null;
  try {
    for (let depth = 2; depth <= maxDepth; depth += 2) {
      let alpha = -Infinity;
      let levelBest: Position | null = null;
      for (const pos of rootMoves) {
        board[pos.row]![pos.col] = me;
        let score: number;
        try {
          score = -negamax(opposite(me), depth - 1, -Infinity, -alpha);
        } finally {
          board[pos.row]![pos.col] = null;
        }
        if (score > alpha) {
          alpha = score;
          levelBest = pos;
        }
      }
      if (levelBest) {
        bestMove = levelBest;
        // Đưa nước tốt nhất lên đầu để cắt tỉa sớm hơn ở độ sâu kế tiếp.
        rootMoves.splice(rootMoves.indexOf(levelBest), 1);
        rootMoves.unshift(levelBest);
      }
      if (alpha >= WIN_SCORE) break; // đã thấy đường thắng, không cần tìm sâu hơn
    }
  } catch (err) {
    if (!(err instanceof Timeout)) throw err;
  }
  return bestMove;
}

/** Chọn một nước hợp lệ cho người đang đến lượt; null nếu ván đã kết thúc hoặc bàn đầy. */
export function chooseBotMove(state: GameState, difficulty: Difficulty, options: BotOptions = {}): Position | null {
  if (state.result.kind !== 'playing') return null;
  const rng = options.rng ?? Math.random;
  const me = state.currentPlayer;
  const board = state.board.map((line) => line.slice());
  const size = state.rules.size;

  if (state.moves.length === 0) {
    const mid = Math.floor(size / 2);
    return { row: mid, col: mid };
  }

  const near = candidates(board, 1);
  if (near.length === 0) return null; // bàn đầy

  const myWins = near.filter((pos) => wins(board, pos, me, state.rules));
  if (myWins.length > 0) return pick(myWins, rng);

  if (difficulty === 'easy') return pick(near, rng);

  const threats = near.filter((pos) => wins(board, pos, opposite(me), state.rules));
  if (threats.length > 0) return bestByHeuristic(board, threats, me, rng);

  if (difficulty === 'medium') return bestByHeuristic(board, candidates(board, 2), me, rng);

  const deadline = Date.now() + (options.timeLimitMs ?? 1200);
  return search(board, state.rules, me, options.maxDepth ?? 4, deadline) ?? bestByHeuristic(board, near, me, rng);
}
