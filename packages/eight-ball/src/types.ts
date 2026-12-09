// Kiểu dữ liệu của game bi-a 8 bi (8-ball). Luật áp dụng: xem phần đầu engine.ts.

/** 0 = người phá bi ván đầu theo quy ước của UI, 1 = đối thủ. */
export type Player = 0 | 1;
/** Bi trơn (1–7) hoặc bi khoang (9–15). */
export type Group = 'solids' | 'stripes';
export interface Vec {
  x: number;
  y: number;
}
/** id 0 = bi cái, 1–7 = bi trơn, 8 = bi số 8, 9–15 = bi khoang. Tọa độ theo đơn vị bàn (xem physics.ts). */
export interface Ball {
  id: number;
  x: number;
  y: number;
  pocketed: boolean;
}
/** Quyền đặt bi cái: không, chỉ sau vạch đầu bàn (lúc phá bi), hoặc bất kỳ đâu (sau khi đối thủ phạm lỗi). */
export type BallInHand = 'none' | 'kitchen' | 'anywhere';
export type Foul = 'scratch' | 'no_contact' | 'wrong_ball' | 'no_rail';
export type ResultReason = 'eight_legal' | 'eight_early' | 'eight_foul' | 'resignation' | 'timeout';
export interface Result {
  winner: Player;
  reason: ResultReason;
}
/**
 * Điểm đầu cơ chạm vào bi cái, nhìn từ phía người đánh, trong hình tròn đơn vị:
 * `x` > 0 = phê phải, `x` < 0 = phê trái; `y` > 0 = cu-lê (đẩy, xoáy tới), `y` < 0 = trô (kéo, xoáy lùi).
 * Độ dài 1 ứng với chạm lệch tâm nửa bán kính bi, xa hơn nữa thì trượt cơ.
 */
export interface Spin {
  x: number;
  y: number;
}
/**
 * Lệnh đánh: hướng (radian, 0 = sang phải, dương = xuống dưới), lực 0..1, xoáy (bỏ trống = đánh giữa bi)
 * và góc dựng cán cơ tính bằng độ (bỏ trống = cơ nằm ngang). Dựng cơ kèm chạm lệch trái/phải là đè bi (mát-xê).
 */
export interface ShotCommand {
  angle: number;
  power: number;
  spin?: Spin;
  elevation?: number;
}
/** Những gì luật cần biết về một cú đánh sau khi mọi bi đã dừng. */
export interface ShotSummary {
  /** Bi đầu tiên bi cái chạm, hoặc null nếu không chạm bi nào. */
  firstHit: number | null;
  /** Các bi rơi lỗ, theo thứ tự rơi (gồm cả bi cái = 0). */
  pocketed: number[];
  /** Sau lần chạm đầu tiên có bi nào chạm băng không. */
  railAfterContact: boolean;
}
/** Tường thuật cú đánh vừa xong, để UI hiển thị. */
export interface ShotReport {
  shooter: Player;
  foul: Foul | null;
  firstHit: number | null;
  pocketed: number[];
  /** Nhóm bi người đánh vừa được nhận trong cú này (nếu có). */
  assigned: Group | null;
  /** Người đánh được đánh tiếp. */
  continues: boolean;
  /** Bi số 8 rơi trong cú phá và được đặt lại lên bàn. */
  respottedEight: boolean;
}
export interface GameState {
  /** 16 bi, chỉ số = id. */
  balls: Ball[];
  turn: Player;
  /** Nhóm bi của từng người; null khi bàn còn mở. */
  groups: [Group | null, Group | null];
  phase: 'break' | 'play' | 'finished';
  ballInHand: BallInHand;
  shotCount: number;
  lastShot: ShotReport | null;
  result: Result | null;
  version: number;
}
export type ErrorCode = 'GAME_FINISHED' | 'NOT_YOUR_TURN' | 'INVALID_SHOT' | 'NO_BALL_IN_HAND' | 'INVALID_PLACEMENT';
export type ShotOutcome = { ok: true; state: GameState; summary: ShotSummary } | { ok: false; error: ErrorCode };
export type PlaceOutcome = { ok: true; state: GameState } | { ok: false; error: ErrorCode };
