// Kiểu dữ liệu theo o-an-quan/luat-game.md mục 6 và 10.

/** 0 = P1 (hàng dưới, ô 7..11), 1 = P2 (hàng trên, ô 1..5). */
export type Player = 0 | 1;
/** +1 = chiều kim đồng hồ (chỉ số ô tăng), -1 = ngược chiều. */
export type Direction = 1 | -1;
export interface Pit {
  dan: number;
  quan: 0 | 1;
}
export type Pair<T> = [T, T];

export type ResultReason =
  | 'BOTH_QUAN_EMPTY'
  | 'REFILL_IMPOSSIBLE'
  | 'THREEFOLD_REPEAT'
  | 'TURN_LIMIT'
  | 'RESIGN'
  | 'TIMEOUT'
  | 'DISCONNECT';

export interface Rules {
  quanValue: 5 | 10;
  /** Quan non: ô quan còn quan chỉ bị ăn khi có đủ `minDanForQuan` dân đi kèm. */
  protectYoungQuan: boolean;
  minDanForQuan: 3 | 5;
  /** Ô quan rỗng có được dùng làm ô cách để ăn không. */
  allowEmptyQuanAsGap: boolean;
  repetitionLimit: number | null;
  turnLimit: number | null;
}

export interface Move {
  pit: number;
  dir: Direction;
}

export interface GameResult {
  winner: Player | 'DRAW';
  reason: ResultReason;
  /** Điểm ròng (đã tính nợ). Với hòa kỹ thuật / đầu hàng đây chỉ là điểm tham khảo. */
  scores: Pair<number>;
  /** true nếu ván kết thúc bằng thu quân và tính điểm. */
  settled: boolean;
}

export interface GameState {
  /** Đúng 12 ô; ô 0 và 6 là ô quan. */
  pits: Pit[];
  capturedDan: Pair<number>;
  capturedQuan: Pair<number>;
  /** debt[p] = số dân p đang nợ đối thủ. */
  debt: Pair<number>;
  currentPlayer: Player;
  firstPlayer: Player;
  /** Số lượt đã hoàn tất. */
  turnNumber: number;
  rules: Rules;
  phase: 'AWAIT_MOVE' | 'FINISHED';
  /** Số lần mỗi thế cờ đầu lượt đã xuất hiện. */
  repetitions: Record<string, number>;
  result: GameResult | null;
  version: number;
}

/** Sự kiện để UI phát lại tuần tự; animation không quyết định luật. */
export type GameEvent =
  | { type: 'PICKUP'; pit: number; count: number }
  | { type: 'DROP'; pit: number }
  | { type: 'CAPTURE'; pit: number; player: Player; dan: number; quan: number }
  | { type: 'REFILL'; player: Player; own: number; borrowed: number }
  | { type: 'LOAN'; from: Player; to: Player; amount: number }
  | { type: 'TURN_END'; player: Player }
  | { type: 'SETTLE'; collected: Pair<number> }
  | { type: 'GAME_END'; result: GameResult };

export type ErrorCode =
  | 'GAME_FINISHED'
  | 'NOT_YOUR_TURN'
  | 'INVALID_MOVE'
  | 'NOT_YOUR_PIT'
  | 'EMPTY_PIT'
  | 'INVALID_RULES';

export type MoveOutcome =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: ErrorCode };
