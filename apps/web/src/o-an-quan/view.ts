// Trạng thái hiển thị của bàn ô ăn quan và cách phát lại sự kiện của engine.
// Engine quyết định luật; file này chỉ dựng lại từng bước để vẽ.

import { other, PLAYER_PITS } from '@vnplay/o-an-quan';
import type { GameEvent, GameState, Pair, Pit, Player } from '@vnplay/o-an-quan';

export interface PitInfo {
  index: number;
  kind: 'quan' | 'dan';
  cx: number;
  cy: number;
  w: number;
  h: number;
}
/** Mô tả bàn trong manifest: tâm và vùng đặt sỏi của 12 ô, theo pixel ảnh bàn. */
export interface PitBoard {
  sprite: string;
  kind: 'pits';
  pits: PitInfo[];
}

/** quanBy[0]: ai đã ăn quan hoa sen (ô 0); quanBy[1]: ai đã ăn quan mây (ô 6). */
export type QuanBy = Pair<Player | null>;

export interface Snapshot {
  state: GameState;
  quanBy: QuanBy;
}

export interface Effect {
  /** Tăng dần theo từng sự kiện để hiệu ứng CSS chạy lại. */
  id: number;
  kind: 'pickup' | 'drop' | 'capture' | 'refill' | 'settle';
  pit?: number;
  player?: Player;
  /** Điểm vừa ăn được (kind = capture). */
  amount?: number;
}

export interface BoardView {
  pits: Pit[];
  capturedDan: Pair<number>;
  capturedQuan: Pair<number>;
  debt: Pair<number>;
  quanBy: QuanBy;
  /** Sỏi đang cầm trên tay và ô con trỏ đang đứng. */
  hand: { pit: number; count: number } | null;
  effect: Effect | null;
}

export function viewOf({ state, quanBy }: Snapshot): BoardView {
  return {
    pits: state.pits,
    capturedDan: state.capturedDan,
    capturedQuan: state.capturedQuan,
    debt: state.debt,
    quanBy,
    hand: null,
    effect: null,
  };
}

export function viewScores(view: BoardView, quanValue: number): Pair<number> {
  const raw = (p: Player) => view.capturedDan[p] + view.capturedQuan[p] * quanValue;
  return [raw(0) - view.debt[0] + view.debt[1], raw(1) - view.debt[1] + view.debt[0]];
}

function setPair<T>(pair: Pair<T>, index: number, value: T): Pair<T> {
  return index === 0 ? [value, pair[1]] : [pair[0], value];
}

/** Áp một sự kiện lên trạng thái hiển thị (không sửa `view`). */
export function applyEvent(view: BoardView, event: GameEvent, id: number, quanValue: number): BoardView {
  const pits = view.pits.map((p) => ({ ...p }));
  switch (event.type) {
    case 'PICKUP':
      pits[event.pit]!.dan = 0;
      return {
        ...view,
        pits,
        hand: { pit: event.pit, count: event.count },
        effect: { id, kind: 'pickup', pit: event.pit },
      };
    case 'DROP':
      pits[event.pit]!.dan += 1;
      return {
        ...view,
        pits,
        hand: { pit: event.pit, count: Math.max(0, (view.hand?.count ?? 1) - 1) },
        effect: { id, kind: 'drop', pit: event.pit },
      };
    case 'CAPTURE': {
      pits[event.pit] = { dan: 0, quan: 0 };
      const p = event.player;
      return {
        ...view,
        pits,
        hand: null,
        capturedDan: setPair(view.capturedDan, p, view.capturedDan[p] + event.dan),
        capturedQuan: setPair(view.capturedQuan, p, view.capturedQuan[p] + event.quan),
        quanBy: event.quan ? setPair(view.quanBy, event.pit === 0 ? 0 : 1, p) : view.quanBy,
        effect: { id, kind: 'capture', pit: event.pit, player: p, amount: event.dan + event.quan * quanValue },
      };
    }
    case 'REFILL': {
      const p = event.player;
      const lender = other(p);
      for (const index of PLAYER_PITS[p]) pits[index]!.dan = 1;
      let capturedDan = setPair(view.capturedDan, p, view.capturedDan[p] - event.own);
      capturedDan = setPair(capturedDan, lender, capturedDan[lender] - event.borrowed);
      return {
        ...view,
        pits,
        hand: null,
        capturedDan,
        debt: setPair(view.debt, p, view.debt[p] + event.borrowed),
        effect: { id, kind: 'refill', player: p },
      };
    }
    case 'SETTLE': {
      for (const player of [0, 1] as const) for (const index of PLAYER_PITS[player]) pits[index]!.dan = 0;
      return {
        ...view,
        pits,
        hand: null,
        capturedDan: [view.capturedDan[0] + event.collected[0], view.capturedDan[1] + event.collected[1]],
        effect: { id, kind: 'settle' },
      };
    }
    case 'TURN_END':
      return { ...view, hand: null };
    case 'LOAN': // đã tính trong REFILL
    case 'GAME_END':
      return view;
  }
}

/** Ai ăn quan nào sau khi phát hết `events`. */
export function quanByAfter(quanBy: QuanBy, events: readonly GameEvent[]): QuanBy {
  let next = quanBy;
  for (const event of events) {
    if (event.type === 'CAPTURE' && event.quan) next = setPair(next, event.pit === 0 ? 0 : 1, event.player);
  }
  return next;
}

export type Speed = 'slow' | 'normal' | 'fast';
const SPEED_FACTOR: Record<Speed, number> = { slow: 1.6, normal: 1, fast: 0.45 };
const BASE_MS: Record<GameEvent['type'], number> = {
  PICKUP: 320,
  DROP: 210,
  CAPTURE: 650,
  REFILL: 650,
  SETTLE: 800,
  LOAN: 0,
  TURN_END: 0,
  GAME_END: 0,
};

/** Thời gian giữ hình sau khi phát một sự kiện. */
export function eventDuration(event: GameEvent, speed: Speed): number {
  return Math.round(BASE_MS[event.type] * SPEED_FACTOR[speed]);
}

// ---------------------------------------------------------------- bố trí sỏi
export interface StoneSpot {
  /** Khóa ổn định của viên sỏi trong ô, để viên cũ không nhảy chỗ khi thêm viên mới. */
  key: string;
  x: number;
  y: number;
  rotate: number;
  variant: number;
}

const GOLDEN_ANGLE = 2.399963;
/** Số sỏi vẽ tối đa trong một ô; nhiều hơn thì xem số ở nhãn đếm. */
export const MAX_DRAWN_STONES = 24;

/** Rải `count` điểm theo hình xoắn ốc quanh (cx, cy): ít sỏi thì gọn, nhiều sỏi thì chồng lên nhau. */
function spiral(
  count: number,
  cx: number,
  cy: number,
  maxRadius: number,
  squash: number,
  seed: number,
  prefix: string,
): StoneSpot[] {
  const radius = Math.min(maxRadius, 22 * Math.sqrt(count));
  return Array.from({ length: count }, (_, k) => {
    const r = count === 1 ? 0 : radius * Math.sqrt((k + 0.5) / count);
    const angle = k * GOLDEN_ANGLE + seed;
    return {
      key: `${prefix}${k}`,
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle) * squash,
      rotate: ((seed * 53 + k * 97) % 50) - 25,
      variant: ((seed * 7 + k * 3) % 10) + 1,
    };
  });
}

/** Vị trí các viên dân trong một ô. Ô quan chia hai cụm trên/dưới để chừa chỗ cho viên quan. */
export function stoneSpots(pit: PitInfo, dan: number): StoneSpot[] {
  const count = Math.min(dan, MAX_DRAWN_STONES);
  if (pit.kind === 'dan') return spiral(count, pit.cx, pit.cy, 50, 1.08, pit.index, 's');
  const top = Math.ceil(count / 2);
  const offset = pit.h * 0.3;
  return [
    ...spiral(top, pit.cx, pit.cy - offset, 42, 0.9, pit.index, 't'),
    ...spiral(count - top, pit.cx, pit.cy + offset, 42, 0.9, pit.index + 5, 'b'),
  ];
}
