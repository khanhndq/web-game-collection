// Engine cờ thú thuần dữ liệu, dùng chung cho client, bot và server.
// Đặc tả: animal-chess/luat-game.md (ruleset jungle-vn-mvp-v1).

import type {
  Animal,
  ErrorCode,
  GameState,
  LegalMove,
  Move,
  MoveOutcome,
  Piece,
  Pos,
  Result,
  Ruleset,
  Side,
  Terrain,
} from './types';

export const COLS = 7;
export const ROWS = 9;
export const RANK: Record<Animal, number> = {
  elephant: 8,
  lion: 7,
  tiger: 6,
  leopard: 5,
  dog: 4,
  wolf: 3,
  cat: 2,
  rat: 1,
};
export const DIRECTIONS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
] as const;
export const DEFAULT_RULES: Ruleset = { id: 'jungle-vn-mvp-v1', repetitionLimit: 3, noCapturePlyLimit: 100 };

/** Hang của mỗi phe: Xanh d9, Đỏ d1. */
export const DEN: Record<Side, Pos> = { blue: { x: 3, y: 0 }, red: { x: 3, y: 8 } };
const TRAPS: Record<Side, readonly Pos[]> = {
  blue: [
    { x: 2, y: 0 },
    { x: 4, y: 0 },
    { x: 3, y: 1 },
  ],
  red: [
    { x: 2, y: 8 },
    { x: 4, y: 8 },
    { x: 3, y: 7 },
  ],
};
/** Vị trí ban đầu của Xanh; Đỏ là ảnh quay 180° của Xanh. */
const BLUE_START: Record<Animal, Pos> = {
  lion: { x: 0, y: 0 },
  tiger: { x: 6, y: 0 },
  dog: { x: 1, y: 1 },
  cat: { x: 5, y: 1 },
  rat: { x: 0, y: 2 },
  leopard: { x: 2, y: 2 },
  wolf: { x: 4, y: 2 },
  elephant: { x: 6, y: 2 },
};
const ANIMAL_CODE: Record<Animal, string> = {
  elephant: 'e',
  lion: 'l',
  tiger: 't',
  leopard: 'p',
  dog: 'd',
  wolf: 'w',
  cat: 'c',
  rat: 'r',
};

export class JungleError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = 'JungleError';
  }
}

export function other(side: Side): Side {
  return side === 'red' ? 'blue' : 'red';
}

export function isInsideBoard(pos: Pos): boolean {
  return Number.isInteger(pos.x) && Number.isInteger(pos.y) && pos.x >= 0 && pos.x < COLS && pos.y >= 0 && pos.y < ROWS;
}

function isWaterAt(x: number, y: number): boolean {
  return y >= 3 && y <= 5 && (x === 1 || x === 2 || x === 4 || x === 5);
}

/** Địa hình là lớp tĩnh, xác định bằng tọa độ, không phụ thuộc quân đang đứng. */
export function getTerrain(pos: Pos): Terrain {
  if (isWaterAt(pos.x, pos.y)) return { kind: 'water' };
  for (const owner of ['red', 'blue'] as const) {
    if (DEN[owner].x === pos.x && DEN[owner].y === pos.y) return { kind: 'den', owner };
    if (TRAPS[owner].some((t) => t.x === pos.x && t.y === pos.y)) return { kind: 'trap', owner };
  }
  return { kind: 'land' };
}

/** Rank khi bị tấn công: 0 nếu quân đang đứng trên bẫy của đối phương. */
export function getDefensiveRank(piece: Piece, pos: Pos): number {
  const terrain = getTerrain(pos);
  return terrain.kind === 'trap' && terrain.owner !== piece.side ? 0 : RANK[piece.animal];
}

type Board = (Piece | null)[][];

function canCaptureOn(board: Board, from: Pos, to: Pos): boolean {
  const attacker = board[from.y]?.[from.x];
  const defender = board[to.y]?.[to.x];
  if (!attacker || !defender) return false;
  if (attacker.side === defender.side) return false;
  // Không ăn qua bờ sông theo bất kỳ chiều nào.
  if (isWaterAt(from.x, from.y) !== isWaterAt(to.x, to.y)) return false;
  // Quân địch trên bẫy của mình có rank 0: ưu tiên hơn ngoại lệ Voi–Chuột.
  if (getDefensiveRank(defender, to) === 0) return true;
  if (attacker.animal === 'elephant' && defender.animal === 'rat') return false;
  if (attacker.animal === 'rat' && defender.animal === 'elephant') return !isWaterAt(from.x, from.y);
  return RANK[attacker.animal] >= RANK[defender.animal];
}

/** Chỉ xét luật ăn (phe, ranh giới nước, bẫy, rank); không xét hình học đường đi. */
export function canCapture(state: GameState, from: Pos, to: Pos): boolean {
  return canCaptureOn(state.board, from, to);
}

function jumpPath(board: Board, from: Pos, dx: number, dy: number): Pos[] | null {
  const path: Pos[] = [];
  let x = from.x + dx;
  let y = from.y + dy;
  if (!isWaterAt(x, y)) return null;
  while (isWaterAt(x, y)) {
    if (board[y]![x]) return null; // có quân (Chuột) trên đường nhảy
    path.push({ x, y });
    x += dx;
    y += dy;
  }
  path.push({ x, y }); // hồ nằm trong lòng bàn nên ô này luôn hợp lệ
  return path;
}

/**
 * Ô hạ cánh khi Sư tử/Hổ nhảy sông từ `from` theo `direction`; null nếu ô kề không phải nước,
 * quân không biết nhảy, hoặc có quân chắn trên mặt nước. Chưa xét quân ở ô hạ cánh.
 */
export function getJumpDestination(state: GameState, from: Pos, direction: readonly [number, number]): Pos | null {
  const piece = state.board[from.y]?.[from.x];
  if (!piece || (piece.animal !== 'lion' && piece.animal !== 'tiger')) return null;
  const path = jumpPath(state.board, from, direction[0], direction[1]);
  return path ? path[path.length - 1]! : null;
}

/** Sinh nước đi của quân tại (x, y); không xét lượt hay kết quả ván (dùng chung cho engine và bot). */
export function movesFrom(board: Board, x: number, y: number, out: LegalMove[] = []): LegalMove[] {
  const piece = board[y]![x];
  if (!piece) return out;
  const from = { x, y };
  for (const [dx, dy] of DIRECTIONS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
    let to: Pos = { x: nx, y: ny };
    let kind: LegalMove['kind'] = 'step';
    let path: Pos[] = [to];
    if (isWaterAt(nx, ny) && piece.animal !== 'rat') {
      if (piece.animal !== 'lion' && piece.animal !== 'tiger') continue;
      const jump = jumpPath(board, from, dx, dy);
      if (!jump) continue;
      path = jump;
      to = jump[jump.length - 1]!;
      kind = 'jump';
    }
    const den = DEN[piece.side];
    if (to.x === den.x && to.y === den.y) continue; // không vào hang mình
    const target = board[to.y]![to.x];
    if (target) {
      if (target.side === piece.side || !canCaptureOn(board, from, to)) continue;
      out.push({ from, to, kind, path, captureId: target.id });
    } else {
      out.push({ from, to, kind, path });
    }
  }
  return out;
}

/** Toàn bộ nước đi của một phe trên bàn. */
export function movesOf(board: Board, side: Side): LegalMove[] {
  const out: LegalMove[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y]![x]?.side === side) movesFrom(board, x, y, out);
    }
  }
  return out;
}

/** Các bước và cú nhảy hợp lệ của quân tại `from`; rỗng nếu ván đã xong hoặc không phải quân của phe đến lượt. */
export function getLegalMoves(state: GameState, from: Pos): LegalMove[] {
  if (state.result || !isInsideBoard(from)) return [];
  if (state.board[from.y]![from.x]?.side !== state.turn) return [];
  return movesFrom(state.board, from.x, from.y);
}

export function getAllLegalMoves(state: GameState): LegalMove[] {
  return state.result ? [] : movesOf(state.board, state.turn);
}

function findLegal(state: GameState, move: Move): LegalMove | ErrorCode {
  if (state.result) return 'GAME_FINISHED';
  if (!move || !move.from || !move.to || !isInsideBoard(move.from) || !isInsideBoard(move.to)) return 'INVALID_POSITION';
  const piece = state.board[move.from.y]![move.from.x];
  if (!piece) return 'NO_PIECE';
  if (piece.side !== state.turn) return 'NOT_YOUR_PIECE';
  const legal = movesFrom(state.board, move.from.x, move.from.y).find((m) => m.to.x === move.to.x && m.to.y === move.to.y);
  return legal ?? 'ILLEGAL_MOVE';
}

/** Trả về mã lỗi, hoặc null nếu nước đi hợp lệ. */
export function validateMove(state: GameState, move: Move): ErrorCode | null {
  const found = findLegal(state, move);
  return typeof found === 'string' ? found : null;
}

/** Mã hóa 63 ô (phe + loài) kèm phe đến lượt; không gồm bộ đếm hay ID quân. */
export function getPositionKey(state: GameState): string {
  let key = '';
  for (const row of state.board) {
    for (const piece of row) {
      if (!piece) key += '.';
      else key += piece.side === 'red' ? ANIMAL_CODE[piece.animal].toUpperCase() : ANIMAL_CODE[piece.animal];
    }
  }
  return `${state.rules.id}|${key}|${state.turn}`;
}

/**
 * Kết quả của thế cờ sau khi `lastMove` vừa được đi (state.turn là phe sắp đi).
 * Thứ tự: chiếm hang → hết quân → hết nước → lặp thế cờ → giới hạn không ăn quân.
 */
export function getGameResult(state: GameState, lastMove: Move | null): Result | null {
  const mover = other(state.turn);
  if (lastMove) {
    const den = DEN[state.turn];
    if (lastMove.to.x === den.x && lastMove.to.y === den.y) return { winner: mover, reason: 'den' };
  }
  if (!state.board.some((row) => row.some((p) => p?.side === state.turn))) return { winner: mover, reason: 'elimination' };
  if (movesOf(state.board, state.turn).length === 0) return { winner: mover, reason: 'no_legal_moves' };
  const { repetitionLimit, noCapturePlyLimit } = state.rules;
  if (repetitionLimit !== null && (state.positionCounts[getPositionKey(state)] ?? 0) >= repetitionLimit) {
    return { winner: null, reason: 'repetition' };
  }
  if (noCapturePlyLimit !== null && state.noCapturePly >= noCapturePlyLimit) {
    return { winner: null, reason: 'no_capture_limit' };
  }
  return null;
}

export function initializeGame(rules: Ruleset = DEFAULT_RULES): GameState {
  const board: Board = Array.from({ length: ROWS }, () => Array<Piece | null>(COLS).fill(null));
  for (const animal of Object.keys(BLUE_START) as Animal[]) {
    const { x, y } = BLUE_START[animal];
    board[y]![x] = { id: `blue-${animal}`, side: 'blue', animal };
    board[ROWS - 1 - y]![COLS - 1 - x] = { id: `red-${animal}`, side: 'red', animal };
  }
  const state: GameState = {
    board,
    turn: 'red',
    ply: 0,
    noCapturePly: 0,
    positionCounts: {},
    rules: { ...rules },
    result: null,
    lastMove: null,
  };
  state.positionCounts[getPositionKey(state)] = 1;
  return state;
}

/** Thực hiện nước đi, trả state mới; nước sai trả mã lỗi và không đụng tới state cũ. */
export function applyMove(state: GameState, move: Move): MoveOutcome {
  const legal = findLegal(state, move);
  if (typeof legal === 'string') return { ok: false, error: legal };
  const board = state.board.map((row) => row.slice());
  const piece = board[legal.from.y]![legal.from.x]!;
  const captured = board[legal.to.y]![legal.to.x] ?? null;
  board[legal.from.y]![legal.from.x] = null;
  board[legal.to.y]![legal.to.x] = piece;
  const next: GameState = {
    ...state,
    board,
    turn: other(state.turn),
    ply: state.ply + 1,
    noCapturePly: captured ? 0 : state.noCapturePly + 1,
    positionCounts: { ...state.positionCounts },
    lastMove: legal,
  };
  const key = getPositionKey(next);
  next.positionCounts[key] = (next.positionCounts[key] ?? 0) + 1;
  next.result = getGameResult(next, legal);
  return { ok: true, state: next, move: legal, captured };
}

/** `loser` thua vì đầu hàng hoặc hết giờ. */
export function forfeit(state: GameState, loser: Side, reason: 'resignation' | 'timeout'): GameState {
  if (state.result) throw new JungleError('GAME_FINISHED');
  return { ...state, result: { winner: other(loser), reason } };
}

export function agreeDraw(state: GameState): GameState {
  if (state.result) throw new JungleError('GAME_FINISHED');
  return { ...state, result: { winner: null, reason: 'agreement' } };
}
