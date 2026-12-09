// Kiểu dữ liệu cờ vua theo chess/luat-game.md mục 7.1.

export type Side = 'white' | 'black';
export type PieceType = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
export type PromotionType = 'Q' | 'R' | 'B' | 'N';
/** x = 0..7 (cột a..h), y = 0..7 từ trên xuống (hàng 8..1). Đen ở trên, Trắng ở dưới. */
export interface Square {
  x: number;
  y: number;
}
export interface Piece {
  id: string;
  side: Side;
  type: PieceType;
}
export interface Move {
  from: Square;
  to: Square;
  /** Bắt buộc khi Tốt đi tới hàng cuối. */
  promotion?: PromotionType;
}
export type MoveKind = 'normal' | 'double' | 'en_passant' | 'castle_king' | 'castle_queen';
export interface LegalMove extends Move {
  kind: MoveKind;
  /** Loại quân trước khi đi (Tốt phong cấp vẫn ghi 'P'). */
  piece: PieceType;
  capture: boolean;
}
/** Quyền nhập thành: K/Q của Trắng, k/q của Đen. */
export interface CastlingRights {
  K: boolean;
  Q: boolean;
  k: boolean;
  q: boolean;
}
export interface MoveRecord {
  move: LegalMove;
  mover: Side;
  captured: Piece | null;
  givesCheck: boolean;
  /** Các giá trị trước nước đi, để hoàn tác. */
  before: { castling: CastlingRights; enPassant: Square | null; halfmoveClock: number; fullmoveNumber: number };
}
export type ResultReason =
  | 'checkmate'
  | 'stalemate'
  | 'dead_position'
  | 'fivefold_repetition'
  | 'seventy_five_moves'
  | 'threefold_repetition'
  | 'fifty_moves'
  | 'agreement'
  | 'resignation'
  | 'timeout';
export interface Result {
  /** null = hòa. */
  winner: Side | null;
  reason: ResultReason;
}
/** Phần của thế cờ quyết định nước đi; GameState là tập cha của kiểu này. */
export interface Position {
  /** 64 ô, chỉ số = y * 8 + x. */
  board: (Piece | null)[];
  turn: Side;
  castling: CastlingRights;
  /** Ô Tốt đối phương vừa nhảy qua (đích của nước bắt tốt qua đường), nếu có. */
  enPassant: Square | null;
}
export interface GameState extends Position {
  /** Số half-move kể từ lần ăn quân hoặc đi Tốt gần nhất. */
  halfmoveClock: number;
  fullmoveNumber: number;
  positionCounts: Record<string, number>;
  history: MoveRecord[];
  result: Result | null;
  version: number;
}
export type ErrorCode =
  | 'GAME_FINISHED'
  | 'INVALID_SQUARE'
  | 'NO_PIECE'
  | 'NOT_YOUR_PIECE'
  | 'ILLEGAL_MOVE'
  | 'PROMOTION_REQUIRED'
  | 'NO_DRAW_CLAIM'
  | 'INVALID_FEN';
export type MoveOutcome = { ok: true; state: GameState; record: MoveRecord } | { ok: false; error: ErrorCode };
