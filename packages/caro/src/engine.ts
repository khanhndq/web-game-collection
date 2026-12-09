// Engine cờ caro thuần dữ liệu, dùng chung cho client, bot và server.
// Đặc tả: caro/luat-game.md. Không phụ thuộc UI, đồng hồ hay random.

import type {
  Cell,
  ErrorCode,
  GameState,
  Move,
  MoveOutcome,
  Player,
  Position,
  Result,
  Rules,
  ScannedLine,
  WinReason,
} from './types';

export const DEFAULT_RULES: Rules = { id: 'CARO_EXACT5', size: 15, edgeBlocks: true };
export const MIN_SIZE = 5;
export const MAX_SIZE = 25;

/** Bốn trục kiểm tra: ngang, dọc, chéo xuống phải, chéo xuống trái. */
export const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const;

const RULE_IDS = new Set<string>([
  'CARO_EXACT5',
  'CARO_AT_LEAST5',
  'CARO_OVERLINE_WINS',
  'GOMOKU_FREESTYLE',
  'GOMOKU_EXACT5',
]);

export class CaroError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = 'CaroError';
  }
}

export function opposite(player: Player): Player {
  return player === 'X' ? 'O' : 'X';
}

export function isValidRules(rules: Rules): boolean {
  return (
    RULE_IDS.has(rules.id) &&
    Number.isInteger(rules.size) &&
    rules.size >= MIN_SIZE &&
    rules.size <= MAX_SIZE &&
    typeof rules.edgeBlocks === 'boolean'
  );
}

/** Khởi tạo bàn trống, X đi trước. Ném CaroError('INVALID_RULES') nếu cấu hình sai. */
export function createGame(rules: Rules = DEFAULT_RULES): GameState {
  if (!isValidRules(rules)) throw new CaroError('INVALID_RULES');
  return {
    rules: { ...rules },
    board: Array.from({ length: rules.size }, () => Array<Cell>(rules.size).fill(null)),
    currentPlayer: 'X',
    moves: [],
    result: { kind: 'playing' },
    winningLines: [],
    version: 0,
  };
}

export function isInBounds(board: Cell[][], pos: Position): boolean {
  return (
    Number.isInteger(pos.row) &&
    Number.isInteger(pos.col) &&
    pos.row >= 0 &&
    pos.col >= 0 &&
    pos.row < board.length &&
    pos.col < board.length
  );
}

/** Trả về mã lỗi, hoặc null nếu nước đi hợp lệ. */
export function validateMove(state: GameState, player: Player, pos: Position): ErrorCode | null {
  if (state.result.kind !== 'playing') return 'GAME_FINISHED';
  if (player !== 'X' && player !== 'O') return 'NOT_A_PLAYER';
  if (player !== state.currentPlayer) return 'NOT_YOUR_TURN';
  if (!pos || !isInBounds(state.board, pos)) return 'INVALID_POSITION';
  if (state.board[pos.row]![pos.col] !== null) return 'CELL_OCCUPIED';
  return null;
}

export function getLegalMoves(state: GameState): Position[] {
  if (state.result.kind !== 'playing') return [];
  const out: Position[] = [];
  state.board.forEach((line, row) =>
    line.forEach((cell, col) => {
      if (cell === null) out.push({ row, col });
    }),
  );
  return out;
}

/**
 * Đếm chuỗi quân liên tiếp cùng phe đi qua `pos` trên một trục và xét hai đầu.
 * Một đầu bị chặn nếu ô ngay sau quân ngoài cùng là quân đối phương, hoặc nằm ngoài bàn khi edgeBlocks.
 */
export function scanLine(
  board: Cell[][],
  pos: Position,
  dr: number,
  dc: number,
  edgeBlocks: boolean,
): ScannedLine {
  const player = board[pos.row]![pos.col];
  if (player === null || player === undefined) throw new Error('Expected placed piece');

  const scan = (sign: 1 | -1) => {
    const cells: Position[] = [];
    let row = pos.row + dr * sign;
    let col = pos.col + dc * sign;
    while (isInBounds(board, { row, col }) && board[row]![col] === player) {
      cells.push({ row, col });
      row += dr * sign;
      col += dc * sign;
    }
    // Vòng lặp dừng ở ô ngoài bàn, ô trống, hoặc quân đối phương.
    const blocked = isInBounds(board, { row, col }) ? board[row]![col] !== null : edgeBlocks;
    return { cells, blocked };
  };

  const before = scan(-1);
  const after = scan(1);
  const cells = [...before.cells.reverse(), { row: pos.row, col: pos.col }, ...after.cells];
  return { cells, length: cells.length, bothBlocked: before.blocked && after.blocked };
}

export function isWinningLine(line: ScannedLine, rules: Rules): boolean {
  const n = line.length;
  switch (rules.id) {
    case 'CARO_EXACT5':
      return n === 5 && !line.bothBlocked;
    case 'CARO_AT_LEAST5':
      return n >= 5 && !line.bothBlocked;
    case 'CARO_OVERLINE_WINS':
      return n > 5 || (n === 5 && !line.bothBlocked);
    case 'GOMOKU_FREESTYLE':
      return n >= 5;
    case 'GOMOKU_EXACT5':
      return n === 5;
    default:
      throw new CaroError('INVALID_RULES');
  }
}

/** Tất cả các chuỗi thắng đi qua quân tại `pos` (có thể hơn một trục). */
export function getWinningLines(board: Cell[][], pos: Position, rules: Rules): Position[][] {
  return DIRECTIONS.map(([dr, dc]) => scanLine(board, pos, dr, dc, rules.edgeBlocks))
    .filter((line) => isWinningLine(line, rules))
    .map((line) => line.cells);
}

/** Áp dụng một nước đi. Nước sai trả mã lỗi và không đụng tới state cũ. */
export function makeMove(state: GameState, player: Player, pos: Position): MoveOutcome {
  const error = validateMove(state, player, pos);
  if (error) return { ok: false, error };

  const board = state.board.map((line) => line.slice());
  board[pos.row]![pos.col] = player;
  const move: Move = { row: pos.row, col: pos.col, player, ply: state.moves.length + 1 };
  const moves = [...state.moves, move];
  const winningLines = getWinningLines(board, pos, state.rules);
  const size = state.rules.size;

  // Ưu tiên xét thắng trước bàn đầy.
  let result: Result = { kind: 'playing' };
  if (winningLines.length > 0) result = { kind: 'win', winner: player, reason: 'line' };
  else if (moves.length === size * size) result = { kind: 'draw', reason: 'board-full' };

  return {
    ok: true,
    state: {
      rules: state.rules,
      board,
      currentPlayer: result.kind === 'playing' ? opposite(player) : player,
      moves,
      result,
      winningLines,
      version: state.version + 1,
    },
  };
}

function finish(state: GameState, result: Result): MoveOutcome {
  if (state.result.kind !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  return { ok: true, state: { ...state, result, version: state.version + 1 } };
}

/** `loser` thua vì đầu hàng, hết giờ hoặc bỏ trận. */
export function forfeit(state: GameState, loser: Player, reason: Exclude<WinReason, 'line'>): MoveOutcome {
  if (loser !== 'X' && loser !== 'O') return { ok: false, error: 'NOT_A_PLAYER' };
  return finish(state, { kind: 'win', winner: opposite(loser), reason });
}

export function resign(state: GameState, player: Player): MoveOutcome {
  return forfeit(state, player, 'resign');
}

export function agreeDraw(state: GameState): MoveOutcome {
  return finish(state, { kind: 'draw', reason: 'agreement' });
}

/**
 * Tái dựng ván từ lịch sử bằng chính makeMove.
 * Ném CaroError nếu lịch sử có nước sai hoặc có nước sau khi ván đã kết thúc.
 */
export function replayGame(rules: Rules, moves: ReadonlyArray<Position & { player?: Player }>): GameState {
  let state = createGame(rules);
  for (const move of moves) {
    const outcome = makeMove(state, move.player ?? state.currentPlayer, move);
    if (!outcome.ok) throw new CaroError(outcome.error);
    state = outcome.state;
  }
  return state;
}

/** Hoàn tác `plies` nước cuối (chơi local/luyện tập). Số version vẫn tăng để client không nhận nhầm state cũ. */
export function undoMove(state: GameState, plies = 1): GameState {
  const keep = Math.max(0, state.moves.length - plies);
  if (keep === state.moves.length && state.result.kind === 'playing') return state;
  const rebuilt = replayGame(state.rules, state.moves.slice(0, keep));
  return { ...rebuilt, version: state.version + 1 };
}

export function getGameResult(state: GameState): Result {
  return state.result;
}
