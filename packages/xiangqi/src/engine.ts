// Engine cờ tướng thuần dữ liệu, dùng chung cho client, bot và server.
// Đặc tả: xiangqi-chess/luat-game.md (ruleset casual-v1).

import type {
  ErrorCode,
  GameState,
  Move,
  MoveOutcome,
  MoveRecord,
  Piece,
  PieceType,
  Point,
  Result,
  Ruleset,
  Side,
} from './types';

export const COLS = 9;
export const ROWS = 10;
export const DEFAULT_RULES: Ruleset = { id: 'casual-v1', repetitionThreshold: 3, noCapturePlyLimit: 100 };
export const INITIAL_FEN = 'rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR w - - 0 1';

export type Board = (Piece | null)[][];

const ORTHOGONAL = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
] as const;
const DIAGONAL = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;
const HORSE = [
  [1, 2],
  [1, -2],
  [-1, 2],
  [-1, -2],
  [2, 1],
  [2, -1],
  [-2, 1],
  [-2, -1],
] as const;

export class XiangqiError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = 'XiangqiError';
  }
}

export function other(side: Side): Side {
  return side === 'red' ? 'black' : 'red';
}

export function isInsideBoard(point: Point): boolean {
  return (
    Number.isInteger(point.x) && Number.isInteger(point.y) && point.x >= 0 && point.x < COLS && point.y >= 0 && point.y < ROWS
  );
}

function inPalace(x: number, y: number, side: Side): boolean {
  return x >= 3 && x <= 5 && (side === 'black' ? y >= 0 && y <= 2 : y >= 7 && y <= 9);
}

export function isInsidePalace(point: Point, side: Side): boolean {
  return inPalace(point.x, point.y, side);
}

function crossed(y: number, side: Side): boolean {
  return side === 'red' ? y <= 4 : y >= 5;
}

/** Điểm này có nằm bên kia sông so với phe `side` không. */
export function hasCrossedRiver(point: Point, side: Side): boolean {
  return crossed(point.y, side);
}

function countBetween(board: Board, fx: number, fy: number, tx: number, ty: number): number {
  const dx = Math.sign(tx - fx);
  const dy = Math.sign(ty - fy);
  let count = 0;
  for (let x = fx + dx, y = fy + dy; x !== tx || y !== ty; x += dx, y += dy) if (board[y]![x]) count++;
  return count;
}

/** Số quân nằm giữa hai điểm cùng hàng hoặc cùng cột (không tính hai đầu). */
export function countPiecesBetween(state: GameState, from: Point, to: Point): number {
  if (from.x !== to.x && from.y !== to.y) throw new XiangqiError('INVALID_POSITION');
  return countBetween(state.board, from.x, from.y, to.x, to.y);
}

/** Chân Mã của nước `from → to` có bị cản không (bất kể quân cản thuộc phe nào). */
export function isHorseLegBlocked(state: GameState, from: Point, to: Point): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const leg = Math.abs(dx) === 2 ? state.board[from.y]![from.x + Math.sign(dx)] : state.board[from.y + Math.sign(dy)]![from.x];
  return leg != null;
}

/** Mắt Tượng của nước `from → to` có bị cản không. */
export function isElephantEyeBlocked(state: GameState, from: Point, to: Point): boolean {
  return state.board[(from.y + to.y) / 2]![(from.x + to.x) / 2] != null;
}

/** Sinh các đích theo hình học và vật cản của quân tại (x, y); chưa xét an toàn của Tướng. */
export function pseudoDestinations(board: Board, x: number, y: number, out: Point[] = []): Point[] {
  const piece = board[y]![x];
  if (!piece) return out;
  const { side } = piece;
  const push = (tx: number, ty: number) => {
    if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return;
    if (board[ty]![tx]?.side !== side) out.push({ x: tx, y: ty });
  };
  switch (piece.type) {
    case 'K':
      for (const [dx, dy] of ORTHOGONAL) if (inPalace(x + dx, y + dy, side)) push(x + dx, y + dy);
      break;
    case 'A':
      for (const [dx, dy] of DIAGONAL) if (inPalace(x + dx, y + dy, side)) push(x + dx, y + dy);
      break;
    case 'E':
      for (const [dx, dy] of DIAGONAL) {
        const tx = x + dx * 2;
        const ty = y + dy * 2;
        if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS || crossed(ty, side)) continue;
        if (!board[y + dy]![x + dx]) push(tx, ty);
      }
      break;
    case 'H':
      for (const [dx, dy] of HORSE) {
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) continue;
        const leg = Math.abs(dx) === 2 ? board[y]![x + Math.sign(dx)] : board[y + Math.sign(dy)]![x];
        if (!leg) push(tx, ty);
      }
      break;
    case 'R':
    case 'C':
      for (const [dx, dy] of ORTHOGONAL) {
        let tx = x + dx;
        let ty = y + dy;
        while (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS && !board[ty]![tx]) {
          out.push({ x: tx, y: ty });
          tx += dx;
          ty += dy;
        }
        if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) continue;
        if (piece.type === 'R') {
          push(tx, ty);
          continue;
        }
        // Pháo: nhảy qua đúng một ngòi rồi ăn quân đầu tiên gặp phải.
        tx += dx;
        ty += dy;
        while (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS && !board[ty]![tx]) {
          tx += dx;
          ty += dy;
        }
        if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) push(tx, ty);
      }
      break;
    case 'P': {
      const forward = side === 'red' ? -1 : 1;
      push(x, y + forward);
      if (crossed(y, side)) {
        push(x - 1, y);
        push(x + 1, y);
      }
      break;
    }
  }
  return out;
}

/** Quân tại (fx, fy) có đang tấn công điểm (tx, ty) không: kiểm tra hình học độc lập với bộ sinh nước đi. */
function attacks(board: Board, fx: number, fy: number, tx: number, ty: number): boolean {
  const piece = board[fy]![fx]!;
  const dx = tx - fx;
  const dy = ty - fy;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  switch (piece.type) {
    case 'K':
      return ax + ay === 1 && inPalace(tx, ty, piece.side);
    case 'A':
      return ax === 1 && ay === 1 && inPalace(tx, ty, piece.side);
    case 'E':
      return ax === 2 && ay === 2 && !crossed(ty, piece.side) && !board[fy + dy / 2]![fx + dx / 2];
    case 'H':
      if (!((ax === 2 && ay === 1) || (ax === 1 && ay === 2))) return false;
      return !(ax === 2 ? board[fy]![fx + Math.sign(dx)] : board[fy + Math.sign(dy)]![fx]);
    case 'R':
      return (dx === 0) !== (dy === 0) && countBetween(board, fx, fy, tx, ty) === 0;
    case 'C':
      return (dx === 0) !== (dy === 0) && countBetween(board, fx, fy, tx, ty) === 1;
    case 'P': {
      const forward = piece.side === 'red' ? -1 : 1;
      if (dx === 0 && dy === forward) return true;
      return ay === 0 && ax === 1 && crossed(fy, piece.side);
    }
  }
}

export function squareAttacked(board: Board, tx: number, ty: number, bySide: Side): boolean {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y]![x]?.side === bySide && (x !== tx || y !== ty) && attacks(board, x, y, tx, ty)) return true;
    }
  }
  return false;
}

/** Điểm `point` có bị quân của `bySide` tấn công không (không tính luật lộ mặt Tướng). */
export function isSquareAttacked(state: GameState, point: Point, bySide: Side): boolean {
  return squareAttacked(state.board, point.x, point.y, bySide);
}

function findKing(board: Board, side: Side): Point | null {
  const from = side === 'black' ? 0 : 7;
  for (let y = from; y <= from + 2; y++) {
    for (let x = 3; x <= 5; x++) {
      const piece = board[y]![x];
      if (piece?.type === 'K' && piece.side === side) return { x, y };
    }
  }
  return null;
}

export function generalsFacing(board: Board): boolean {
  const red = findKing(board, 'red');
  const black = findKing(board, 'black');
  return !!red && !!black && red.x === black.x && countBetween(board, red.x, red.y, black.x, black.y) === 0;
}

/** Hai Tướng cùng cột và không còn quân chắn giữa (lộ mặt Tướng). */
export function areGeneralsFacing(state: GameState): boolean {
  return generalsFacing(state.board);
}

export function inCheck(board: Board, side: Side): boolean {
  const king = findKing(board, side);
  if (!king) return true;
  return squareAttacked(board, king.x, king.y, other(side)) || generalsFacing(board);
}

/** Tướng của `side` có đang bị chiếu không (gồm cả lộ mặt Tướng). */
export function isInCheck(state: GameState, side: Side): boolean {
  return inCheck(state.board, side);
}

/** Thử nước đi ngay trên bàn rồi hoàn lại: Tướng của bên đi có an toàn không. */
function isSafe(board: Board, fx: number, fy: number, tx: number, ty: number): boolean {
  const piece = board[fy]![fx]!;
  const captured = board[ty]![tx] ?? null;
  board[fy]![fx] = null;
  board[ty]![tx] = piece;
  const safe = !inCheck(board, piece.side);
  board[fy]![fx] = piece;
  board[ty]![tx] = captured;
  return safe;
}

function legalFrom(board: Board, x: number, y: number, out: Move[]): Move[] {
  for (const to of pseudoDestinations(board, x, y)) {
    if (isSafe(board, x, y, to.x, to.y)) out.push({ from: { x, y }, to });
  }
  return out;
}

export function legalMovesOf(board: Board, side: Side): Move[] {
  const out: Move[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y]![x]?.side === side) legalFrom(board, x, y, out);
    }
  }
  return out;
}

function hasLegalMove(board: Board, side: Side): boolean {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y]![x]?.side !== side) continue;
      for (const to of pseudoDestinations(board, x, y)) if (isSafe(board, x, y, to.x, to.y)) return true;
    }
  }
  return false;
}

/** Nước theo hình học của quân tại `from` (không bắt buộc Tướng an toàn). */
export function generatePseudoLegalMoves(state: GameState, from: Point): Move[] {
  if (!isInsideBoard(from)) return [];
  return pseudoDestinations(state.board, from.x, from.y).map((to) => ({ from: { ...from }, to }));
}

/** Nước hợp lệ của phe đến lượt; có `from` thì chỉ của quân tại đó. Rỗng nếu ván đã xong. */
export function getLegalMoves(state: GameState, from?: Point): Move[] {
  if (state.status === 'finished') return [];
  // isSafe sửa rồi hoàn lại ô cờ, nên làm trên bản sao để state luôn bất biến với bên ngoài.
  const board = state.board.map((row) => row.slice());
  if (!from) return legalMovesOf(board, state.turn);
  if (!isInsideBoard(from) || board[from.y]![from.x]?.side !== state.turn) return [];
  return legalFrom(board, from.x, from.y, []);
}

/** Trả về mã lỗi, hoặc null nếu nước đi hợp lệ. */
export function validateMove(state: GameState, move: Move): ErrorCode | null {
  if (state.status === 'finished') return 'GAME_FINISHED';
  if (!move || !move.from || !move.to || !isInsideBoard(move.from) || !isInsideBoard(move.to)) return 'INVALID_POSITION';
  const piece = state.board[move.from.y]![move.from.x];
  if (!piece) return 'NO_PIECE';
  if (piece.side !== state.turn) return 'NOT_YOUR_PIECE';
  const reachable = pseudoDestinations(state.board, move.from.x, move.from.y).some((p) => p.x === move.to.x && p.y === move.to.y);
  if (!reachable) return 'ILLEGAL_MOVE';
  const board = state.board.map((row) => row.slice());
  return isSafe(board, move.from.x, move.from.y, move.to.x, move.to.y) ? null : 'KING_IN_CHECK';
}

const LETTER: Record<PieceType, string> = { K: 'k', A: 'a', E: 'e', R: 'r', H: 'h', C: 'c', P: 'p' };

function placement(board: Board): string {
  return board
    .map((row) => {
      let out = '';
      let empty = 0;
      for (const piece of row) {
        if (!piece) {
          empty++;
          continue;
        }
        if (empty) out += empty;
        empty = 0;
        out += piece.side === 'red' ? piece.type : LETTER[piece.type];
      }
      return empty ? out + empty : out;
    })
    .join('/');
}

/** Khóa thế cờ: bố trí loại quân, phe và bên đến lượt; không gồm đồng hồ, số lượt hay ID quân. */
export function getPositionKey(state: Pick<GameState, 'board' | 'turn'>): string {
  return `${placement(state.board)} ${state.turn === 'red' ? 'w' : 'b'}`;
}

export function serializeFen(state: GameState): string {
  return `${getPositionKey(state)} - - ${state.noCapturePly} ${Math.floor(state.history.length / 2) + 1}`;
}

/** Đọc FEN cờ tướng (chữ H/E; chấp nhận cả N/B của dialect khác). Ném XiangqiError nếu sai. */
export function parseFen(fen: string, rules: Ruleset = DEFAULT_RULES): GameState {
  const [rowsPart, turnPart = 'w', , , noCapture = '0'] = fen.trim().split(/\s+/);
  const rows = (rowsPart ?? '').split('/');
  if (rows.length !== ROWS || (turnPart !== 'w' && turnPart !== 'b' && turnPart !== 'r')) throw new XiangqiError('INVALID_FEN');
  const counters: Record<string, number> = {};
  const kings = { red: 0, black: 0 };
  const board: Board = rows.map((row) => {
    const cells: (Piece | null)[] = [];
    for (const ch of row) {
      if (ch >= '1' && ch <= '9') {
        for (let i = 0; i < Number(ch); i++) cells.push(null);
        continue;
      }
      const upper = ch.toUpperCase();
      const type = (upper === 'N' ? 'H' : upper === 'B' ? 'E' : upper) as PieceType;
      if (!(type in LETTER)) throw new XiangqiError('INVALID_FEN');
      const side: Side = ch === upper ? 'red' : 'black';
      const n = (counters[side + type] = (counters[side + type] ?? 0) + 1);
      if (type === 'K') kings[side]++;
      cells.push({ id: `${side}-${type}${n}`, side, type });
    }
    if (cells.length !== COLS) throw new XiangqiError('INVALID_FEN');
    return cells;
  });
  if (kings.red !== 1 || kings.black !== 1 || !findKing(board, 'red') || !findKing(board, 'black')) {
    throw new XiangqiError('INVALID_FEN');
  }
  const state: GameState = {
    board,
    turn: turnPart === 'b' ? 'black' : 'red',
    history: [],
    positionHistory: [],
    noCapturePly: Number(noCapture) || 0,
    rules: { ...rules },
    status: 'playing',
    result: null,
    version: 0,
  };
  state.positionHistory.push(getPositionKey(state));
  return finalize(state);
}

export function initializeBoard(): Board {
  return parseFen(INITIAL_FEN).board;
}

export function initializeGame(rules: Ruleset = DEFAULT_RULES): GameState {
  return parseFen(INITIAL_FEN, rules);
}

export function isCheckmate(state: GameState): boolean {
  const board = state.board.map((row) => row.slice());
  return inCheck(board, state.turn) && !hasLegalMove(board, state.turn);
}

export function isStalemate(state: GameState): boolean {
  const board = state.board.map((row) => row.slice());
  return !inCheck(board, state.turn) && !hasLegalMove(board, state.turn);
}

/**
 * Phân xử khi thế cờ hiện tại đã xuất hiện đủ số lần (casual-v1): xét đoạn từ lần xuất hiện đầu tiên
 * trong các lần gần nhất tới nay; nếu đúng một bên chiếu ở mọi nước của mình thì bên đó thua, còn lại hòa.
 */
export function adjudicateRepetition(state: GameState): Result | null {
  const threshold = state.rules.repetitionThreshold;
  if (threshold === null) return null;
  const keys = state.positionHistory;
  const current = keys[keys.length - 1];
  const seen: number[] = [];
  keys.forEach((key, index) => key === current && seen.push(index));
  if (seen.length < threshold) return null;
  // history[i] là nước biến thế cờ thứ i thành thế cờ thứ i + 1 (tính từ cuối, phòng khi ván dựng từ FEN).
  const span = keys.length - 1 - seen[seen.length - threshold]!;
  const segment = state.history.slice(state.history.length - span);
  const alwaysChecks = (side: Side) => {
    const own = segment.filter((record) => record.mover === side);
    return own.length > 0 && own.every((record) => record.givesCheck);
  };
  const red = alwaysChecks('red');
  const black = alwaysChecks('black');
  if (red !== black) return { winner: red ? 'black' : 'red', reason: 'perpetual_check' };
  return { winner: null, reason: 'repetition' };
}

/** Kết quả của thế cờ hiện tại: hết nước → vòng lặp → giới hạn không ăn quân. */
export function getGameResult(state: GameState): Result | null {
  const board = state.board.map((row) => row.slice());
  if (!hasLegalMove(board, state.turn)) {
    return { winner: other(state.turn), reason: inCheck(board, state.turn) ? 'checkmate' : 'stalemate' };
  }
  const repetition = adjudicateRepetition(state);
  if (repetition) return repetition;
  const limit = state.rules.noCapturePlyLimit;
  if (limit !== null && state.noCapturePly >= limit) return { winner: null, reason: 'no_capture_limit' };
  return null;
}

function finalize(state: GameState): GameState {
  state.result = getGameResult(state);
  state.status = state.result ? 'finished' : 'playing';
  return state;
}

/** Thực hiện nước đi, trả state mới; nước sai trả mã lỗi và không đụng tới state cũ. */
export function makeMove(state: GameState, move: Move): MoveOutcome {
  const error = validateMove(state, move);
  if (error) return { ok: false, error };
  const board = state.board.map((row) => row.slice());
  const piece = board[move.from.y]![move.from.x]!;
  const captured = board[move.to.y]![move.to.x] ?? null;
  board[move.from.y]![move.from.x] = null;
  board[move.to.y]![move.to.x] = piece;
  const turn = other(state.turn);
  const positionKeyAfter = getPositionKey({ board, turn });
  const record: MoveRecord = {
    move: { from: { ...move.from }, to: { ...move.to } },
    pieceId: piece.id,
    captured,
    mover: state.turn,
    givesCheck: inCheck(board, turn),
    positionKeyAfter,
    noCapturePlyBefore: state.noCapturePly,
  };
  const next: GameState = {
    ...state,
    board,
    turn,
    history: [...state.history, record],
    positionHistory: [...state.positionHistory, positionKeyAfter],
    noCapturePly: captured ? 0 : state.noCapturePly + 1,
    version: state.version + 1,
  };
  return { ok: true, state: finalize(next), record };
}

/** Hoàn tác nước cuối: khôi phục quân bị ăn, lượt, lịch sử, khóa thế cờ, bộ đếm và kết quả. */
export function undoMove(state: GameState): GameState {
  const record = state.history[state.history.length - 1];
  if (!record) return state;
  const board = state.board.map((row) => row.slice());
  const { from, to } = record.move;
  board[from.y]![from.x] = board[to.y]![to.x]!;
  board[to.y]![to.x] = record.captured;
  return {
    ...state,
    board,
    turn: record.mover,
    history: state.history.slice(0, -1),
    positionHistory: state.positionHistory.slice(0, -1),
    noCapturePly: record.noCapturePlyBefore,
    status: 'playing',
    result: null,
    version: state.version + 1,
  };
}

function finish(state: GameState, result: Result): GameState {
  if (state.status === 'finished') throw new XiangqiError('GAME_FINISHED');
  return { ...state, status: 'finished', result, version: state.version + 1 };
}

/** `loser` thua vì đầu hàng hoặc hết giờ. */
export function forfeit(state: GameState, loser: Side, reason: 'resignation' | 'timeout'): GameState {
  return finish(state, { winner: other(loser), reason });
}

export function agreeDraw(state: GameState): GameState {
  return finish(state, { winner: null, reason: 'agreement' });
}
