// Mô phỏng vật lý bàn bi-a, thuần dữ liệu và tất định: cùng thế bi + cùng lệnh đánh luôn cho cùng kết quả,
// nên client, bot và (sau này) server dùng chung được. Bi là quả cầu đặc cùng khối lượng chuyển động trên mặt phẳng.
//
// Xoáy: mỗi bi mang hai đại lượng, đều tính bằng tốc độ bề mặt (đơn vị bàn / giây):
//  - `s` (sx, sy): xoáy quanh trục ngang. Bi lăn không trượt khi s = v. Khi s ≠ v, bi trượt trên nỉ và ma sát kéo
//    v với s về gặp nhau ở (5v + 2s) / 7. Nhờ đó có cu-lê (s cùng chiều, bi cái đi tiếp sau khi chạm), trô (s ngược
//    chiều, bi cái lùi lại) và cú "chết" (s = 0 lúc chạm, bi cái đứng lại). Bi bị chạm bắt đầu với s = 0 nên trượt
//    một đoạn rồi mới lăn.
//  - `sz`: xoáy quanh trục đứng (phê). Chỉ có tác dụng khi chạm băng: ma sát với băng đổi hướng bật ra.
// Đè bi (mát-xê): dựng cán cơ rồi chạm lệch trái/phải thì một phần phê chuyển thành xoáy ngang vuông góc với hướng đi
// (s lệch khỏi v), nên ma sát với nỉ bẻ cong đường bi cái về phía chạm lệch cho tới khi bi hết trượt.
// Bỏ qua: bi chạm bi không truyền xoáy (không có "throw"), đầu cơ không đẩy lệch bi cái, bi không nhảy khỏi mặt bàn.

import type { Ball, ShotCommand, ShotSummary, Spin, Vec } from './types';

/** Mặt bàn tính theo đơn vị riêng: 2000 × 1000, gốc ở góc trên trái, đầu bàn (nơi phá bi) ở bên trái. */
export const TABLE_WIDTH = 2000;
export const TABLE_HEIGHT = 1000;
export const BALL_RADIUS = 25;
/** Vạch đầu bàn: khi phá bi, bi cái phải đặt ở bên trái vạch này. */
export const HEAD_STRING_X = TABLE_WIDTH / 4;
export const HEAD_SPOT: Vec = { x: TABLE_WIDTH / 4, y: TABLE_HEIGHT / 2 };
/** Điểm đặt bi đầu tam giác. */
export const FOOT_SPOT: Vec = { x: (TABLE_WIDTH * 3) / 4, y: TABLE_HEIGHT / 2 };

/** Một nhịp mô phỏng (giây). UI chạy đúng số nhịp theo thời gian thực. */
export const TICK = 1 / 120;
/** Tốc độ bi cái khi đánh hết lực (đơn vị bàn / giây). */
export const MAX_SPEED = 7400;
const MIN_POWER = 0.02;
/** Lực hãm khi bi lăn: phần cố định (đơn vị/s²) và phần tỉ lệ với tốc độ (1/s). */
const DECELERATION = 180;
const DRAG = 0.45;
const STOP_SPEED = 3;
/** Gia tốc do ma sát trượt giữa bi và nỉ (đơn vị/s²). */
const SLIDE_FRICTION = 1500;
/** Phê tự tắt dần với gia tốc này (đơn vị/s²). */
const SIDE_SPIN_DECAY = 700;
/** Đánh lệch tâm hết cỡ (nửa bán kính) cho xoáy bằng 1,25 lần tốc độ bi: 2,5 × độ lệch / bán kính. */
const SPIN_GAIN = 1.25;
/** Góc dựng cán cơ lớn nhất (độ). */
export const MAX_ELEVATION = 75;
const BALL_RESTITUTION = 0.96;
const CUSHION_RESTITUTION = 0.85;
/** Hệ số ma sát giữa bi và băng: giới hạn mức phê làm lệch hướng bật ra. */
const CUSHION_FRICTION = 0.14;
/** Quãng đường tối đa một bi đi trong một bước con, để không xuyên qua bi khác. */
const MAX_STEP = BALL_RADIUS * 0.4;
const MAX_TICKS = 120 * 40;

/** Khoảng hở của băng ở miệng lỗ góc (tính từ góc) và nửa miệng lỗ giữa. */
export const CORNER_GAP = 72;
export const SIDE_GAP = 56;

export interface Pocket extends Vec {
  /** Bi rơi khi tâm bi cách tâm lỗ gần hơn bán kính này. */
  radius: number;
  corner: boolean;
}
const W = TABLE_WIDTH;
const H = TABLE_HEIGHT;
/** Thứ tự: trên trái, trên giữa, trên phải, dưới trái, dưới giữa, dưới phải. */
export const POCKETS: readonly Pocket[] = [
  { x: 0, y: 0, radius: 58, corner: true },
  { x: W / 2, y: -10, radius: 34, corner: false },
  { x: W, y: 0, radius: 58, corner: true },
  { x: 0, y: H, radius: 58, corner: true },
  { x: W / 2, y: H + 10, radius: 34, corner: false },
  { x: W, y: H, radius: 58, corner: true },
];

/** Sáu đoạn băng [ax, ay, bx, by]; hai đầu mỗi đoạn là mỏ băng ở miệng lỗ. */
export const CUSHIONS: readonly (readonly [number, number, number, number])[] = [
  [CORNER_GAP, 0, W / 2 - SIDE_GAP, 0],
  [W / 2 + SIDE_GAP, 0, W - CORNER_GAP, 0],
  [CORNER_GAP, H, W / 2 - SIDE_GAP, H],
  [W / 2 + SIDE_GAP, H, W - CORNER_GAP, H],
  [0, CORNER_GAP, 0, H - CORNER_GAP],
  [W, CORNER_GAP, W, H - CORNER_GAP],
];

export type SimEvent =
  | { type: 'ball'; a: number; b: number; speed: number }
  | { type: 'cushion'; ball: number; speed: number }
  | { type: 'pocket'; ball: number; pocket: number };

/** Trạng thái mô phỏng (thay đổi tại chỗ để chạy nhanh). Chỉ số mảng = id bi. */
export interface Simulation {
  x: number[];
  y: number[];
  vx: number[];
  vy: number[];
  /** Xoáy quanh trục ngang, tính bằng tốc độ bề mặt: bi lăn không trượt khi (sx, sy) = (vx, vy). */
  sx: number[];
  sy: number[];
  /** Phê (xoáy quanh trục đứng), tốc độ bề mặt; dương = quay theo chiều từ trục x sang trục y. */
  sz: number[];
  /** Bi còn trên bàn. */
  active: boolean[];
  tick: number;
  moving: boolean;
  firstHit: number | null;
  pocketed: number[];
  railAfterContact: boolean;
  /** Sự kiện phát sinh trong nhịp vừa chạy (va chạm, rơi lỗ), để UI phát âm thanh / hiệu ứng. */
  events: SimEvent[];
}

export function clampPower(power: number): number {
  return Math.min(1, Math.max(MIN_POWER, power));
}

/** Đưa điểm chạm đầu cơ về trong hình tròn đơn vị (ngoài đó là trượt cơ). */
export function clampSpin(spin: Spin | undefined): Spin {
  if (!spin || !Number.isFinite(spin.x) || !Number.isFinite(spin.y)) return { x: 0, y: 0 };
  const length = Math.hypot(spin.x, spin.y);
  return length > 1 ? { x: spin.x / length, y: spin.y / length } : { x: spin.x, y: spin.y };
}

/** Góc dựng cán cơ hợp lệ, tính bằng độ: 0 (cơ nằm ngang) tới MAX_ELEVATION. */
export function clampElevation(elevation: number | undefined): number {
  if (elevation === undefined || !Number.isFinite(elevation)) return 0;
  return Math.min(MAX_ELEVATION, Math.max(0, elevation));
}

export function createSimulation(balls: readonly Ball[], shot: ShotCommand): Simulation {
  const strike = clampPower(shot.power) * MAX_SPEED;
  const tilt = (clampElevation(shot.elevation) * Math.PI) / 180;
  // Cơ dựng lên thì chỉ phần lực nằm ngang đẩy bi đi; phần còn lại ép bi xuống mặt bàn.
  const speed = strike * Math.cos(tilt);
  const spin = clampSpin(shot.spin);
  const sim: Simulation = {
    x: balls.map((b) => b.x),
    y: balls.map((b) => b.y),
    vx: balls.map(() => 0),
    vy: balls.map(() => 0),
    sx: balls.map(() => 0),
    sy: balls.map(() => 0),
    sz: balls.map(() => 0),
    active: balls.map((b) => !b.pocketed),
    tick: 0,
    moving: true,
    firstHit: null,
    pocketed: [],
    railAfterContact: false,
    events: [],
  };
  const dx = Math.cos(shot.angle);
  const dy = Math.sin(shot.angle);
  sim.vx[0] = dx * speed;
  sim.vy[0] = dy * speed;
  const forward = spin.y * SPIN_GAIN * strike;
  const side = spin.x * SPIN_GAIN * strike;
  // Chạm lệch trái/phải: cơ nằm ngang thì toàn bộ thành phê; cơ dựng lên thì một phần thành xoáy ngang hướng sang
  // bên chạm lệch (bên phải người đánh là (−dy, dx)), chính phần này làm bi đi cong.
  const curve = side * Math.sin(tilt);
  sim.sx[0] = dx * forward - dy * curve;
  sim.sy[0] = dy * forward + dx * curve;
  // Phê phải (nhìn từ người đánh) làm bi quay ngược chiều kim đồng hồ khi nhìn từ trên xuống.
  sim.sz[0] = -side * Math.cos(tilt);
  return sim;
}

function substep(sim: Simulation, h: number): void {
  const { x, y, vx, vy, sx, sy, sz, active } = sim;
  const count = x.length;
  const diameter = BALL_RADIUS * 2;

  for (let i = 0; i < count; i++) {
    if (!active[i]) continue;
    x[i]! += vx[i]! * h;
    y[i]! += vy[i]! * h;
  }

  // Bi chạm bi: hai bi cùng khối lượng trao đổi thành phần vận tốc dọc đường nối tâm; xoáy của mỗi bi giữ nguyên.
  for (let i = 0; i < count; i++) {
    if (!active[i]) continue;
    for (let j = i + 1; j < count; j++) {
      if (!active[j]) continue;
      if (vx[i] === 0 && vy[i] === 0 && vx[j] === 0 && vy[j] === 0) continue;
      const dx = x[j]! - x[i]!;
      const dy = y[j]! - y[i]!;
      const d2 = dx * dx + dy * dy;
      if (d2 >= diameter * diameter || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const approach = (vx[i]! - vx[j]!) * nx + (vy[i]! - vy[j]!) * ny;
      if (approach > 0) {
        const impulse = (approach * (1 + BALL_RESTITUTION)) / 2;
        vx[i]! -= impulse * nx;
        vy[i]! -= impulse * ny;
        vx[j]! += impulse * nx;
        vy[j]! += impulse * ny;
        if (i === 0 && sim.firstHit === null) sim.firstHit = j;
        sim.events.push({ type: 'ball', a: i, b: j, speed: approach });
      }
      const overlap = (diameter - d) / 2;
      x[i]! -= nx * overlap;
      y[i]! -= ny * overlap;
      x[j]! += nx * overlap;
      y[j]! += ny * overlap;
    }
  }

  for (let i = 0; i < count; i++) {
    if (!active[i]) continue;

    // Rơi lỗ (xét trước băng để bi đã vào miệng lỗ không bị mỏ băng đẩy ra).
    let fell = -1;
    for (let p = 0; p < POCKETS.length && fell < 0; p++) {
      const pocket = POCKETS[p]!;
      const dx = x[i]! - pocket.x;
      const dy = y[i]! - pocket.y;
      if (dx * dx + dy * dy < pocket.radius * pocket.radius) fell = p;
    }
    if (fell < 0 && (x[i]! < -10 || x[i]! > W + 10 || y[i]! < -10 || y[i]! > H + 10)) {
      // Lưới an toàn: bi lọt ra ngoài mặt bàn thì coi như rơi vào lỗ gần nhất.
      let best = Infinity;
      for (let p = 0; p < POCKETS.length; p++) {
        const d2 = (x[i]! - POCKETS[p]!.x) ** 2 + (y[i]! - POCKETS[p]!.y) ** 2;
        if (d2 < best) {
          best = d2;
          fell = p;
        }
      }
    }
    if (fell >= 0) {
      active[i] = false;
      vx[i] = 0;
      vy[i] = 0;
      sx[i] = 0;
      sy[i] = 0;
      sz[i] = 0;
      sim.pocketed.push(i);
      sim.events.push({ type: 'pocket', ball: i, pocket: fell });
      continue;
    }
    if (vx[i] === 0 && vy[i] === 0 && sx[i] === 0 && sy[i] === 0) continue;

    // Băng: phản xạ quanh pháp tuyến tại điểm gần nhất trên đoạn băng (đầu đoạn = mỏ băng tròn).
    for (const [ax, ay, bx, by] of CUSHIONS) {
      const ex = bx - ax;
      const ey = by - ay;
      let t = ((x[i]! - ax) * ex + (y[i]! - ay) * ey) / (ex * ex + ey * ey);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + ex * t;
      const cy = ay + ey * t;
      const dx = x[i]! - cx;
      const dy = y[i]! - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= BALL_RADIUS * BALL_RADIUS || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const into = vx[i]! * nx + vy[i]! * ny;
      if (into < 0) {
        const bounce = -(1 + CUSHION_RESTITUTION) * into;
        vx[i]! += bounce * nx;
        vy[i]! += bounce * ny;
        // Ma sát với băng: điểm chạm trượt dọc băng với tốc độ (v·t − sz); băng hãm bớt độ trượt đó,
        // nên phê làm bi bật lệch đi và bi không phê thì nhận một chút phê sau khi chạm băng.
        const tx = -ny;
        const ty = nx;
        const slide = vx[i]! * tx + vy[i]! * ty - sz[i]!;
        const limit = CUSHION_FRICTION * bounce;
        const push = Math.max(-limit, Math.min(limit, (-2 / 7) * slide));
        vx[i]! += push * tx;
        vy[i]! += push * ty;
        sz[i]! -= 2.5 * push;
        // Băng triệt phần xoáy ngang hướng vào băng.
        const spinInto = sx[i]! * nx + sy[i]! * ny;
        sx[i]! -= spinInto * nx;
        sy[i]! -= spinInto * ny;
        if (sim.firstHit !== null) sim.railAfterContact = true;
        sim.events.push({ type: 'cushion', ball: i, speed: -into });
      }
      x[i] = cx + nx * BALL_RADIUS;
      y[i] = cy + ny * BALL_RADIUS;
    }

    // Nỉ: đang trượt (v ≠ s) thì ma sát trượt kéo v và s lại gần nhau; đang lăn thì chỉ còn lực hãm lăn.
    const ux = vx[i]! - sx[i]!;
    const uy = vy[i]! - sy[i]!;
    const slip = Math.sqrt(ux * ux + uy * uy);
    const grip = SLIDE_FRICTION * h;
    if (slip > 3.5 * grip) {
      vx[i]! -= (grip * ux) / slip;
      vy[i]! -= (grip * uy) / slip;
      sx[i]! += (2.5 * grip * ux) / slip;
      sy[i]! += (2.5 * grip * uy) / slip;
    } else {
      if (slip > 0) {
        vx[i] = (5 * vx[i]! + 2 * sx[i]!) / 7;
        vy[i] = (5 * vy[i]! + 2 * sy[i]!) / 7;
      }
      const speed = Math.sqrt(vx[i]! * vx[i]! + vy[i]! * vy[i]!);
      const next = speed - (DECELERATION + DRAG * speed) * h;
      if (next <= STOP_SPEED) {
        vx[i] = 0;
        vy[i] = 0;
        sz[i] = 0;
      } else {
        const scale = next / speed;
        vx[i]! *= scale;
        vy[i]! *= scale;
      }
      sx[i] = vx[i]!;
      sy[i] = vy[i]!;
    }
    if (sz[i] !== 0) {
      const fade = SIDE_SPIN_DECAY * h;
      sz[i] = Math.abs(sz[i]!) <= fade ? 0 : sz[i]! - Math.sign(sz[i]!) * fade;
    }
  }
}

/** Chạy một nhịp TICK. Trả về true nếu còn bi đang lăn. */
export function stepSimulation(sim: Simulation): boolean {
  sim.events.length = 0;
  if (!sim.moving) return false;
  let fastest = 0;
  for (let i = 0; i < sim.x.length; i++) {
    if (!sim.active[i]) continue;
    const s2 = sim.vx[i]! * sim.vx[i]! + sim.vy[i]! * sim.vy[i]!;
    if (s2 > fastest) fastest = s2;
  }
  const steps = Math.max(1, Math.ceil((Math.sqrt(fastest) * TICK) / MAX_STEP));
  for (let s = 0; s < steps; s++) substep(sim, TICK / steps);
  sim.tick++;
  sim.moving =
    sim.tick < MAX_TICKS &&
    sim.vx.some((v, i) => sim.active[i] && (v !== 0 || sim.vy[i] !== 0 || sim.sx[i] !== 0 || sim.sy[i] !== 0));
  return sim.moving;
}

export function summaryOf(sim: Simulation): ShotSummary {
  return { firstHit: sim.firstHit, pocketed: sim.pocketed.slice(), railAfterContact: sim.railAfterContact };
}

/** Vị trí các bi theo mô phỏng (bi đã rơi giữ `pocketed`). */
export function ballsOf(sim: Simulation): Ball[] {
  return sim.x.map((x, id) => ({ id, x, y: sim.y[id]!, pocketed: !sim.active[id] }));
}

/** Mô phỏng trọn một cú đánh tới khi mọi bi dừng. */
export function simulateShot(balls: readonly Ball[], shot: ShotCommand): { balls: Ball[]; summary: ShotSummary; ticks: number } {
  const sim = createSimulation(balls, shot);
  while (stepSimulation(sim));
  return { balls: ballsOf(sim), summary: summaryOf(sim), ticks: sim.tick };
}

/** Vị trí đặt bi cái có hợp lệ không: trong lòng bàn, không đè bi khác, không nằm trong lỗ; `kitchen` = sau vạch đầu bàn. */
export function isCuePlacementValid(balls: readonly Ball[], pos: Vec, zone: 'kitchen' | 'anywhere'): boolean {
  const margin = BALL_RADIUS + 1;
  if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return false;
  if (pos.x < margin || pos.x > W - margin || pos.y < margin || pos.y > H - margin) return false;
  if (zone === 'kitchen' && pos.x > HEAD_STRING_X) return false;
  for (const pocket of POCKETS) {
    if ((pos.x - pocket.x) ** 2 + (pos.y - pocket.y) ** 2 < (pocket.radius + 2) ** 2) return false;
  }
  for (const ball of balls) {
    if (ball.id === 0 || ball.pocketed) continue;
    if ((pos.x - ball.x) ** 2 + (pos.y - ball.y) ** 2 < (BALL_RADIUS * 2 + 0.5) ** 2) return false;
  }
  return true;
}

export type AimContact =
  | { type: 'ball'; id: number; /** Vị trí tâm bi cái lúc chạm. */ ghost: Vec; /** Hướng bi mục tiêu sẽ lăn. */ push: Vec }
  | { type: 'cushion'; ghost: Vec };

/** Đường ngắm: bi cái đi theo hướng `angle` sẽ chạm gì trước (bỏ qua mỏ băng, chỉ dùng để vẽ gợi ý và cho bot). */
export function firstContact(balls: readonly Ball[], angle: number): AimContact {
  const cue = balls[0]!;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let bestT = Infinity;
  let hit: Ball | null = null;
  const reach = BALL_RADIUS * 2;
  for (const ball of balls) {
    if (ball.id === 0 || ball.pocketed) continue;
    const ox = ball.x - cue.x;
    const oy = ball.y - cue.y;
    const along = ox * dx + oy * dy;
    if (along <= 0) continue;
    const off2 = ox * ox + oy * oy - along * along;
    if (off2 >= reach * reach) continue;
    const t = along - Math.sqrt(reach * reach - off2);
    if (t >= 0 && t < bestT) {
      bestT = t;
      hit = ball;
    }
  }
  // Giới hạn bởi lòng bàn (tâm bi cách băng đúng một bán kính).
  let wallT = Infinity;
  if (dx > 0) wallT = Math.min(wallT, (W - BALL_RADIUS - cue.x) / dx);
  if (dx < 0) wallT = Math.min(wallT, (BALL_RADIUS - cue.x) / dx);
  if (dy > 0) wallT = Math.min(wallT, (H - BALL_RADIUS - cue.y) / dy);
  if (dy < 0) wallT = Math.min(wallT, (BALL_RADIUS - cue.y) / dy);
  wallT = Math.max(0, wallT);
  if (hit && bestT <= wallT) {
    const ghost = { x: cue.x + dx * bestT, y: cue.y + dy * bestT };
    return { type: 'ball', id: hit.id, ghost, push: { x: (hit.x - ghost.x) / reach, y: (hit.y - ghost.y) / reach } };
  }
  return { type: 'cushion', ghost: { x: cue.x + dx * wallT, y: cue.y + dy * wallT } };
}
