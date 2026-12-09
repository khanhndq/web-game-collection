// Kiểu dữ liệu theo xiangqi-chess/luat-game.md mục 8.

export type Side = 'red' | 'black';
/** K Tướng, A Sĩ, E Tượng, R Xe, H Mã, C Pháo, P Tốt. */
export type PieceType = 'K' | 'A' | 'E' | 'R' | 'H' | 'C' | 'P';
/** x = 0..8, y = 0..9; gốc ở góc trên trái, Đen ở trên, Đỏ ở dưới. */
export interface Point {
  x: number;
  y: number;
}
export interface Piece {
  id: string;
  side: Side;
  type: PieceType;
}
export interface Move {
  from: Point;
  to: Point;
}
export interface MoveRecord {
  move: Move;
  pieceId: string;
  captured: Piece | null;
  mover: Side;
  givesCheck: boolean;
  positionKeyAfter: string;
  noCapturePlyBefore: number;
}
export type ResultReason =
  | 'checkmate'
  | 'stalemate'
  | 'resignation'
  | 'timeout'
  | 'agreement'
  | 'repetition'
  | 'perpetual_check'
  | 'no_capture_limit';
export interface Result {
  /** null = hòa. */
  winner: Side | null;
  reason: ResultReason;
}
/**
 * Ruleset casual-v1 (quyết định sản phẩm, không phải luật thi đấu): lặp thế cờ 3 lần thì hòa,
 * riêng bên chiếu liên tục trong vòng lặp thì thua; chưa phân xử đuổi dai; bí nước là thua.
 */
export interface Ruleset {
  id: 'casual-v1';
  repetitionThreshold: number | null;
  noCapturePlyLimit: number | null;
}
export interface GameState {
  /** board[y][x], 10 hàng × 9 cột. */
  board: (Piece | null)[][];
  turn: Side;
  history: MoveRecord[];
  /** Khóa các thế cờ đã qua, gồm cả thế ban đầu. */
  positionHistory: string[];
  noCapturePly: number;
  rules: Ruleset;
  status: 'playing' | 'finished';
  result: Result | null;
  version: number;
}
export type ErrorCode =
  | 'GAME_FINISHED'
  | 'INVALID_POSITION'
  | 'NO_PIECE'
  | 'NOT_YOUR_PIECE'
  | 'ILLEGAL_MOVE'
  /** Đi đúng hình học nhưng để Tướng mình bị chiếu hoặc hai Tướng lộ mặt. */
  | 'KING_IN_CHECK'
  | 'INVALID_FEN';
export type MoveOutcome = { ok: true; state: GameState; record: MoveRecord } | { ok: false; error: ErrorCode };
