// Kiểu dữ liệu theo animal-chess/luat-game.md mục 9.

export type Side = 'red' | 'blue';
export type Animal = 'elephant' | 'lion' | 'tiger' | 'leopard' | 'dog' | 'wolf' | 'cat' | 'rat';
/** x = 0..6 (cột a..g), y = 0..8 từ trên xuống (hàng 9..1). Xanh ở trên, Đỏ ở dưới. */
export interface Pos {
  x: number;
  y: number;
}
export type Terrain = { kind: 'land' | 'water' } | { kind: 'trap' | 'den'; owner: Side };
export interface Piece {
  id: string;
  side: Side;
  animal: Animal;
}
export interface Move {
  from: Pos;
  to: Pos;
}
export interface LegalMove extends Move {
  kind: 'step' | 'jump';
  captureId?: string;
  /** Các ô đi qua, kết thúc ở ô đích (nhảy sông thì gồm cả các ô nước). */
  path: Pos[];
}
export type ResultReason =
  | 'den'
  | 'elimination'
  | 'no_legal_moves'
  | 'resignation'
  | 'timeout'
  | 'agreement'
  | 'repetition'
  | 'no_capture_limit';
export interface Result {
  /** null = hòa. */
  winner: Side | null;
  reason: ResultReason;
}
export interface Ruleset {
  id: 'jungle-vn-mvp-v1';
  repetitionLimit: 3 | null;
  noCapturePlyLimit: number | null;
}
export interface GameState {
  /** board[y][x], 9 hàng × 7 cột. */
  board: (Piece | null)[][];
  turn: Side;
  ply: number;
  noCapturePly: number;
  positionCounts: Record<string, number>;
  rules: Ruleset;
  result: Result | null;
  /** Nước vừa đi (để UI tô sáng); null ở đầu ván. */
  lastMove: LegalMove | null;
}
export type ErrorCode = 'GAME_FINISHED' | 'INVALID_POSITION' | 'NO_PIECE' | 'NOT_YOUR_PIECE' | 'ILLEGAL_MOVE';
export type MoveOutcome =
  | { ok: true; state: GameState; move: LegalMove; captured: Piece | null }
  | { ok: false; error: ErrorCode };
