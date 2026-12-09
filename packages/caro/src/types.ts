// Kiểu dữ liệu theo caro/luat-game.md mục 5, 7, 8.

export type Player = 'X' | 'O';
export type Cell = Player | null;
export interface Position {
  row: number;
  col: number;
}

export type RuleId =
  | 'CARO_EXACT5'
  | 'CARO_AT_LEAST5'
  | 'CARO_OVERLINE_WINS'
  | 'GOMOKU_FREESTYLE'
  | 'GOMOKU_EXACT5';

export interface Rules {
  id: RuleId;
  size: number;
  /** Mép bàn có tính là một đầu bị chặn không (chỉ có nghĩa với các luật có chặn hai đầu). */
  edgeBlocks: boolean;
}

export interface Move extends Position {
  player: Player;
  /** Bắt đầu từ 1. */
  ply: number;
}

export type WinReason = 'line' | 'resign' | 'timeout' | 'disconnect';
export type DrawReason = 'board-full' | 'agreement';

export type Result =
  | { kind: 'playing' }
  | { kind: 'win'; winner: Player; reason: WinReason }
  | { kind: 'draw'; reason: DrawReason };

export interface GameState {
  rules: Rules;
  /** board[row][col] */
  board: Cell[][];
  /** Sau nước kết thúc ván, giữ nguyên là người vừa đánh; `result` mới là nguồn sự thật. */
  currentPlayer: Player;
  moves: Move[];
  result: Result;
  winningLines: Position[][];
  version: number;
}

export type ErrorCode =
  | 'GAME_FINISHED'
  | 'NOT_YOUR_TURN'
  | 'INVALID_POSITION'
  | 'CELL_OCCUPIED'
  | 'INVALID_RULES'
  | 'STALE_VERSION'
  | 'NOT_A_PLAYER';

export type MoveOutcome = { ok: true; state: GameState } | { ok: false; error: ErrorCode };

export interface ScannedLine {
  cells: Position[];
  length: number;
  bothBlocked: boolean;
}
