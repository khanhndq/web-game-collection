// Engine cờ vua thuần dữ liệu, dùng chung cho client, bot và server.
// Đặc tả: chess/luat-game.md. Bộ sinh nước đi được kiểm chứng bằng perft (test/engine.test.ts).

import type {
  CastlingRights,
  ErrorCode,
  GameState,
  LegalMove,
  Move,
  MoveOutcome,
  MoveRecord,
  Piece,
  PieceType,
  Position,
  PromotionType,
  Result,
  Side,
  Square,
} from './types';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const PROMOTIONS: readonly PromotionType[] = ['Q', 'R', 'B', 'N'];

const KNIGHT = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
] as const;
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
const ALL_DIRECTIONS = [...ORTHOGONAL, ...DIAGONAL] as const;

export class ChessError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = 'ChessError';
  }
}

export function other(side: Side): Side {
  return side === 'white' ? 'black' : 'white';
}

export function isInsideBoard(square: Square): boolean {
  return (
    Number.isInteger(square.x) && Number.isInteger(square.y) && square.x >= 0 && square.x < 8 && square.y >= 0 && square.y < 8
  );
}

export function pieceAt(position: Position, square: Square): Piece | null {
  return position.board[square.y * 8 + square.x] ?? null;
}

/** Ô (x, y) có bị quân của `by` tấn công không. Không xét việc quân tấn công có bị ghim hay không. */
export function attacked(board: readonly (Piece | null)[], x: number, y: number, by: Side): boolean {
  // Tốt của `by` tiến theo dir nên nó đứng ở hàng y - dir.
  const pawnY = y - (by === 'white' ? -1 : 1);
  if (pawnY >= 0 && pawnY < 8) {
    for (const px of [x - 1, x + 1]) {
      if (px < 0 || px > 7) continue;
      const p = board[pawnY * 8 + px];
      if (p && p.side === by && p.type === 'P') return true;
    }
  }
  for (const [dx, dy] of KNIGHT) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || nx > 7 || ny < 0 || ny > 7) continue;
    const p = board[ny * 8 + nx];
    if (p && p.side === by && p.type === 'N') return true;
  }
  for (let d = 0; d < 8; d++) {
    const [dx, dy] = ALL_DIRECTIONS[d]!;
    const straight = d < 4;
    let nx = x + dx;
    let ny = y + dy;
    let distance = 1;
    while (nx >= 0 && nx <= 7 && ny >= 0 && ny <= 7) {
      const p = board[ny * 8 + nx];
      if (p) {
        if (p.side === by) {
          if (p.type === 'Q' || (straight ? p.type === 'R' : p.type === 'B')) return true;
          if (p.type === 'K' && distance === 1) return true;
        }
        break;
      }
      nx += dx;
      ny += dy;
      distance++;
    }
  }
  return false;
}

export function isSquareAttacked(position: Position, square: Square, by: Side): boolean {
  return attacked(position.board, square.x, square.y, by);
}

function kingIndex(board: readonly (Piece | null)[], side: Side): number {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.type === 'K' && p.side === side) return i;
  }
  return -1;
}

export function inCheck(board: readonly (Piece | null)[], side: Side): boolean {
  const k = kingIndex(board, side);
  return k >= 0 && attacked(board, k & 7, k >> 3, other(side));
}

/** Vua của `side` (mặc định: bên đến lượt) có đang bị chiếu không. */
export function isCheck(position: Position, side: Side = position.turn): boolean {
  return inCheck(position.board, side);
}

/** Sinh nước đi theo quy tắc của từng quân, gồm cả nước đặc biệt; chưa lọc nước để Vua mình bị chiếu. */
export function pseudoMoves(position: Position, out: LegalMove[] = []): LegalMove[] {
  const { board, turn, castling, enPassant } = position;
  const enemy = other(turn);
  const add = (x: number, y: number, tx: number, ty: number, piece: PieceType, kind: LegalMove['kind'] = 'normal') => {
    const capture = kind === 'en_passant' || board[ty * 8 + tx] != null;
    out.push({ from: { x, y }, to: { x: tx, y: ty }, kind, piece, capture });
  };
  for (let i = 0; i < 64; i++) {
    const piece = board[i];
    if (!piece || piece.side !== turn) continue;
    const x = i & 7;
    const y = i >> 3;
    switch (piece.type) {
      case 'P': {
        const dir = turn === 'white' ? -1 : 1;
        const ty = y + dir;
        if (ty < 0 || ty > 7) break;
        const promotes = ty === (turn === 'white' ? 0 : 7);
        const addPawn = (tx: number, kind: LegalMove['kind']) => {
          if (!promotes) return add(x, y, tx, ty, 'P', kind);
          const capture = board[ty * 8 + tx] != null;
          for (const promotion of PROMOTIONS) {
            out.push({ from: { x, y }, to: { x: tx, y: ty }, kind, piece: 'P', capture, promotion });
          }
        };
        if (!board[ty * 8 + x]) {
          addPawn(x, 'normal');
          const startY = turn === 'white' ? 6 : 1;
          if (y === startY && !board[(y + dir * 2) * 8 + x]) add(x, y, x, y + dir * 2, 'P', 'double');
        }
        for (const tx of [x - 1, x + 1]) {
          if (tx < 0 || tx > 7) continue;
          const target = board[ty * 8 + tx];
          if (target) {
            if (target.side === enemy) addPawn(tx, 'normal');
          } else if (enPassant && enPassant.x === tx && enPassant.y === ty) {
            add(x, y, tx, ty, 'P', 'en_passant');
          }
        }
        break;
      }
      case 'N':
        for (const [dx, dy] of KNIGHT) {
          const tx = x + dx;
          const ty = y + dy;
          if (tx < 0 || tx > 7 || ty < 0 || ty > 7) continue;
          if (board[ty * 8 + tx]?.side !== turn) add(x, y, tx, ty, 'N');
        }
        break;
      case 'K': {
        for (const [dx, dy] of ALL_DIRECTIONS) {
          const tx = x + dx;
          const ty = y + dy;
          if (tx < 0 || tx > 7 || ty < 0 || ty > 7) continue;
          if (board[ty * 8 + tx]?.side !== turn) add(x, y, tx, ty, 'K');
        }
        // Nhập thành: Vua và Xe chưa đi, đường trống, Vua không bị chiếu và không đi qua ô bị tấn công.
        const row = turn === 'white' ? 7 : 0;
        if (x !== 4 || y !== row) break;
        const rookAt = (rx: number) => {
          const rook = board[row * 8 + rx];
          return !!rook && rook.type === 'R' && rook.side === turn;
        };
        const free = (...xs: number[]) => xs.every((fx) => !board[row * 8 + fx]);
        const safe = (...xs: number[]) => xs.every((sx) => !attacked(board, sx, row, enemy));
        if ((turn === 'white' ? castling.K : castling.k) && rookAt(7) && free(5, 6) && safe(4, 5, 6)) {
          add(4, row, 6, row, 'K', 'castle_king');
        }
        if ((turn === 'white' ? castling.Q : castling.q) && rookAt(0) && free(1, 2, 3) && safe(4, 3, 2)) {
          add(4, row, 2, row, 'K', 'castle_queen');
        }
        break;
      }
      default: {
        const directions = piece.type === 'R' ? ORTHOGONAL : piece.type === 'B' ? DIAGONAL : ALL_DIRECTIONS;
        for (const [dx, dy] of directions) {
          let tx = x + dx;
          let ty = y + dy;
          while (tx >= 0 && tx <= 7 && ty >= 0 && ty <= 7) {
            const target = board[ty * 8 + tx];
            if (target) {
              if (target.side === enemy) add(x, y, tx, ty, piece.type);
              break;
            }
            add(x, y, tx, ty, piece.type);
            tx += dx;
            ty += dy;
          }
        }
      }
    }
  }
  return out;
}

/** Quân bị ăn bởi `move` (kể cả bắt tốt qua đường), hoặc null. */
export function capturedBy(position: Position, move: LegalMove): Piece | null {
  if (move.kind === 'en_passant') return position.board[move.from.y * 8 + move.to.x] ?? null;
  return position.board[move.to.y * 8 + move.to.x] ?? null;
}

/** Thế cờ sau nước đi (không sửa thế cờ cũ). `move` phải lấy từ bộ sinh nước đi. */
export function applyToPosition(position: Position, move: LegalMove): Position {
  const board = position.board.slice();
  const { from, to } = move;
  const side = position.turn;
  const piece = board[from.y * 8 + from.x]!;
  board[from.y * 8 + from.x] = null;
  if (move.kind === 'en_passant') board[from.y * 8 + to.x] = null;
  board[to.y * 8 + to.x] = move.promotion ? { ...piece, type: move.promotion } : piece;
  if (move.kind === 'castle_king') {
    board[to.y * 8 + 5] = board[to.y * 8 + 7]!;
    board[to.y * 8 + 7] = null;
  } else if (move.kind === 'castle_queen') {
    board[to.y * 8 + 3] = board[to.y * 8 + 0]!;
    board[to.y * 8 + 0] = null;
  }

  let { K, Q, k, q } = position.castling;
  if (move.piece === 'K') {
    if (side === 'white') K = Q = false;
    else k = q = false;
  }
  // Xe rời góc, hoặc quân ở góc bị ăn: mất quyền nhập thành phía đó.
  for (const s of [from, to]) {
    if (s.y === 7 && s.x === 7) K = false;
    else if (s.y === 7 && s.x === 0) Q = false;
    else if (s.y === 0 && s.x === 7) k = false;
    else if (s.y === 0 && s.x === 0) q = false;
  }
  return {
    board,
    turn: other(side),
    castling: { K, Q, k, q },
    enPassant: move.kind === 'double' ? { x: from.x, y: (from.y + to.y) / 2 } : null,
  };
}

/** Toàn bộ nước hợp lệ của bên đến lượt (đã loại nước để Vua mình bị chiếu). */
export function legalMoves(position: Position): LegalMove[] {
  const side = position.turn;
  return pseudoMoves(position).filter((move) => !inCheck(applyToPosition(position, move).board, side));
}

/** Nước hợp lệ của bên đến lượt; có `from` thì chỉ của quân tại đó. Rỗng nếu ván đã xong. */
export function getLegalMoves(state: GameState, from?: Square): LegalMove[] {
  if (state.result) return [];
  const moves = legalMoves(state);
  return from ? moves.filter((m) => m.from.x === from.x && m.from.y === from.y) : moves;
}

function findLegal(state: GameState, move: Move): LegalMove | ErrorCode {
  if (state.result) return 'GAME_FINISHED';
  if (!move || !move.from || !move.to || !isInsideBoard(move.from) || !isInsideBoard(move.to)) return 'INVALID_SQUARE';
  const piece = pieceAt(state, move.from);
  if (!piece) return 'NO_PIECE';
  if (piece.side !== state.turn) return 'NOT_YOUR_PIECE';
  const matches = legalMoves(state).filter(
    (m) => m.from.x === move.from.x && m.from.y === move.from.y && m.to.x === move.to.x && m.to.y === move.to.y,
  );
  if (matches.length === 0) return 'ILLEGAL_MOVE';
  if (!matches[0]!.promotion) return move.promotion ? 'ILLEGAL_MOVE' : matches[0]!;
  return matches.find((m) => m.promotion === move.promotion) ?? 'PROMOTION_REQUIRED';
}

/** Trả về mã lỗi, hoặc null nếu nước đi hợp lệ. */
export function validateMove(state: GameState, move: Move): ErrorCode | null {
  const found = findLegal(state, move);
  return typeof found === 'string' ? found : null;
}

const FEN_LETTER: Record<PieceType, string> = { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n', P: 'p' };

function placement(board: readonly (Piece | null)[]): string {
  const rows: string[] = [];
  for (let y = 0; y < 8; y++) {
    let row = '';
    let empty = 0;
    for (let x = 0; x < 8; x++) {
      const piece = board[y * 8 + x];
      if (!piece) {
        empty++;
        continue;
      }
      if (empty) row += empty;
      empty = 0;
      row += piece.side === 'white' ? piece.type : FEN_LETTER[piece.type];
    }
    rows.push(empty ? row + empty : row);
  }
  return rows.join('/');
}

function castlingText(c: CastlingRights): string {
  return `${c.K ? 'K' : ''}${c.Q ? 'Q' : ''}${c.k ? 'k' : ''}${c.q ? 'q' : ''}` || '-';
}

function squareName(square: Square): string {
  return `${'abcdefgh'[square.x]}${8 - square.y}`;
}

/**
 * Khóa thế cờ cho luật lặp: vị trí quân, bên đến lượt, quyền nhập thành, và ô bắt tốt qua đường
 * chỉ khi có Tốt đứng cạnh để bắt (hai thế cờ giống nhau phải có cùng các nước đi có thể thực hiện).
 */
export function getPositionKey(position: Position): string {
  const { board, turn, enPassant } = position;
  let ep = '-';
  if (enPassant) {
    const pawnY = enPassant.y + (turn === 'white' ? 1 : -1);
    for (const px of [enPassant.x - 1, enPassant.x + 1]) {
      const p = px >= 0 && px <= 7 ? board[pawnY * 8 + px] : null;
      if (p && p.type === 'P' && p.side === turn) ep = squareName(enPassant);
    }
  }
  return `${placement(board)} ${turn === 'white' ? 'w' : 'b'} ${castlingText(position.castling)} ${ep}`;
}

export function serializeFen(state: GameState): string {
  const ep = state.enPassant ? squareName(state.enPassant) : '-';
  const turn = state.turn === 'white' ? 'w' : 'b';
  return `${placement(state.board)} ${turn} ${castlingText(state.castling)} ${ep} ${state.halfmoveClock} ${state.fullmoveNumber}`;
}

/** Đọc FEN chuẩn. Ném ChessError nếu sai định dạng hoặc thiếu Vua. */
export function parseFen(fen: string): GameState {
  const [rowsPart, turnPart, castlingPart = '-', epPart = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
  const rows = (rowsPart ?? '').split('/');
  if (rows.length !== 8 || (turnPart !== 'w' && turnPart !== 'b')) throw new ChessError('INVALID_FEN');
  const board: (Piece | null)[] = [];
  const counters: Record<string, number> = {};
  for (const row of rows) {
    const start = board.length;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        for (let i = 0; i < Number(ch); i++) board.push(null);
        continue;
      }
      const type = ch.toUpperCase() as PieceType;
      if (!(type in FEN_LETTER)) throw new ChessError('INVALID_FEN');
      const side: Side = ch === type ? 'white' : 'black';
      const n = (counters[side + type] = (counters[side + type] ?? 0) + 1);
      board.push({ id: `${side}-${type}${n}`, side, type });
    }
    if (board.length - start !== 8) throw new ChessError('INVALID_FEN');
  }
  if (counters.whiteK !== 1 || counters.blackK !== 1 || !/^(-|[KQkq]{1,4})$/.test(castlingPart)) {
    throw new ChessError('INVALID_FEN');
  }
  let enPassant: Square | null = null;
  if (epPart !== '-') {
    if (!/^[a-h][36]$/.test(epPart)) throw new ChessError('INVALID_FEN');
    enPassant = { x: epPart.charCodeAt(0) - 97, y: 8 - Number(epPart[1]) };
  }
  const state: GameState = {
    board,
    turn: turnPart === 'w' ? 'white' : 'black',
    castling: {
      K: castlingPart.includes('K'),
      Q: castlingPart.includes('Q'),
      k: castlingPart.includes('k'),
      q: castlingPart.includes('q'),
    },
    enPassant,
    halfmoveClock: Number(half) || 0,
    fullmoveNumber: Number(full) || 1,
    positionCounts: {},
    history: [],
    result: null,
    version: 0,
  };
  state.positionCounts[getPositionKey(state)] = 1;
  state.result = getGameResult(state);
  return state;
}

export function initializeGame(): GameState {
  return parseFen(INITIAL_FEN);
}

/** Màu ô: true = ô sáng. a1 (x = 0, y = 7) là ô tối. */
function isLightSquare(index: number): boolean {
  return ((index & 7) + (index >> 3)) % 2 === 0;
}

/**
 * Thế cờ chết do thiếu quân: Vua đối Vua, Vua + một quân nhẹ đối Vua, hoặc chỉ còn các Tượng cùng màu ô.
 * Đây là các trường hợp chắc chắn, không phải mọi thế cờ chết có thể có.
 */
export function isDeadPosition(position: Position): boolean {
  let knights = 0;
  let lightBishops = 0;
  let darkBishops = 0;
  for (let i = 0; i < 64; i++) {
    const p = position.board[i];
    if (!p || p.type === 'K') continue;
    if (p.type === 'N') knights++;
    else if (p.type === 'B') isLightSquare(i) ? lightBishops++ : darkBishops++;
    else return false;
  }
  const minors = knights + lightBishops + darkBishops;
  if (minors <= 1) return true;
  return knights === 0 && (lightBishops === 0 || darkBishops === 0);
}

/** Bên `side` còn có thể chiếu hết bằng một chuỗi nước hợp lệ nào đó không (ước lượng theo quân còn lại). */
export function canPossiblyMate(position: Position, side: Side): boolean {
  let minors = 0;
  let enemyExtras = 0;
  for (const p of position.board) {
    if (!p || p.type === 'K') continue;
    if (p.side !== side) enemyExtras++;
    else if (p.type === 'N' || p.type === 'B') minors++;
    else return true;
  }
  // Một quân nhẹ chỉ chiếu hết được khi đối phương còn quân tự chắn đường Vua mình.
  return minors >= 2 || (minors === 1 && enemyExtras > 0);
}

/** Số lần thế cờ hiện tại đã xuất hiện. */
export function checkRepetition(state: GameState): number {
  return state.positionCounts[getPositionKey(state)] ?? 0;
}

/** Hòa mà bên đến lượt có quyền yêu cầu: lặp 3 lần hoặc 50 nước mỗi bên không ăn quân, không đi Tốt. */
export function getDrawClaim(state: GameState): 'threefold_repetition' | 'fifty_moves' | null {
  if (state.result) return null;
  if (checkRepetition(state) >= 3) return 'threefold_repetition';
  return state.halfmoveClock >= 100 ? 'fifty_moves' : null;
}

export function isCheckmate(state: GameState): boolean {
  return inCheck(state.board, state.turn) && legalMoves(state).length === 0;
}

export function isStalemate(state: GameState): boolean {
  return !inCheck(state.board, state.turn) && legalMoves(state).length === 0;
}

/** Kết quả tự động của thế cờ hiện tại: chiếu hết → hết nước → thế cờ chết → lặp 5 lần → 75 nước. */
export function getGameResult(state: GameState): Result | null {
  if (legalMoves(state).length === 0) {
    return inCheck(state.board, state.turn)
      ? { winner: other(state.turn), reason: 'checkmate' }
      : { winner: null, reason: 'stalemate' };
  }
  if (isDeadPosition(state)) return { winner: null, reason: 'dead_position' };
  if (checkRepetition(state) >= 5) return { winner: null, reason: 'fivefold_repetition' };
  if (state.halfmoveClock >= 150) return { winner: null, reason: 'seventy_five_moves' };
  return null;
}

/** Thực hiện nước đi, trả state mới; nước sai trả mã lỗi và không đụng tới state cũ. */
export function makeMove(state: GameState, move: Move): MoveOutcome {
  const legal = findLegal(state, move);
  if (typeof legal === 'string') return { ok: false, error: legal };
  const captured = capturedBy(state, legal);
  const position = applyToPosition(state, legal);
  const record: MoveRecord = {
    move: legal,
    mover: state.turn,
    captured,
    givesCheck: inCheck(position.board, position.turn),
    before: {
      castling: state.castling,
      enPassant: state.enPassant,
      halfmoveClock: state.halfmoveClock,
      fullmoveNumber: state.fullmoveNumber,
    },
  };
  const next: GameState = {
    ...position,
    halfmoveClock: legal.piece === 'P' || captured ? 0 : state.halfmoveClock + 1,
    fullmoveNumber: state.fullmoveNumber + (state.turn === 'black' ? 1 : 0),
    positionCounts: { ...state.positionCounts },
    history: [...state.history, record],
    result: null,
    version: state.version + 1,
  };
  const key = getPositionKey(next);
  next.positionCounts[key] = (next.positionCounts[key] ?? 0) + 1;
  next.result = getGameResult(next);
  return { ok: true, state: next, record };
}

/** Hoàn tác nước cuối: khôi phục bàn cờ, quyền nhập thành, ô bắt tốt qua đường, bộ đếm, lịch sử và kết quả. */
export function undoMove(state: GameState): GameState {
  const record = state.history[state.history.length - 1];
  if (!record) return state;
  const { move, captured, before, mover } = record;
  const board = state.board.slice();
  const { from, to } = move;
  const moved = board[to.y * 8 + to.x]!;
  board[from.y * 8 + from.x] = move.promotion ? { ...moved, type: 'P' } : moved;
  board[to.y * 8 + to.x] = null;
  if (move.kind === 'en_passant') board[from.y * 8 + to.x] = captured;
  else board[to.y * 8 + to.x] = captured;
  if (move.kind === 'castle_king') {
    board[to.y * 8 + 7] = board[to.y * 8 + 5]!;
    board[to.y * 8 + 5] = null;
  } else if (move.kind === 'castle_queen') {
    board[to.y * 8 + 0] = board[to.y * 8 + 3]!;
    board[to.y * 8 + 3] = null;
  }
  const positionCounts = { ...state.positionCounts };
  const key = getPositionKey(state);
  if ((positionCounts[key] ?? 0) <= 1) delete positionCounts[key];
  else positionCounts[key]!--;
  return {
    board,
    turn: mover,
    castling: before.castling,
    enPassant: before.enPassant,
    halfmoveClock: before.halfmoveClock,
    fullmoveNumber: before.fullmoveNumber,
    positionCounts,
    history: state.history.slice(0, -1),
    result: null,
    version: state.version + 1,
  };
}

function finish(state: GameState, result: Result): GameState {
  if (state.result) throw new ChessError('GAME_FINISHED');
  return { ...state, result, version: state.version + 1 };
}

/** Bên đến lượt yêu cầu hòa theo luật lặp 3 lần hoặc 50 nước. */
export function claimDraw(state: GameState): GameState {
  if (state.result) throw new ChessError('GAME_FINISHED');
  const reason = getDrawClaim(state);
  if (!reason) throw new ChessError('NO_DRAW_CLAIM');
  return finish(state, { winner: null, reason });
}

/** `loser` đầu hàng hoặc hết giờ; hòa nếu bên kia không còn khả năng chiếu hết. */
export function forfeit(state: GameState, loser: Side, reason: 'resignation' | 'timeout'): GameState {
  const winner = other(loser);
  return finish(state, { winner: canPossiblyMate(state, winner) ? winner : null, reason });
}

export function agreeDraw(state: GameState): GameState {
  return finish(state, { winner: null, reason: 'agreement' });
}
