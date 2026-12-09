// Bot bi-a: liệt kê các cú "bi mục tiêu → lỗ" theo hình học (bi ma), rồi thử bằng chính bộ mô phỏng của game
// để chọn cú thực sự vào lỗ mà không phạm lỗi. Độ khó khác nhau ở mức sai số khi ngắm và ở việc tính thế cho cú sau.

import { applyShot, isOnEight, legalFirstTargets, placeCueBall } from './engine';
import { BALL_RADIUS, HEAD_SPOT, isCuePlacementValid, POCKETS, TABLE_HEIGHT } from './physics';
import type { Ball, GameState, ShotCommand, Vec } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface BotOptions {
  /** Nguồn ngẫu nhiên [0, 1); truyền hàm có seed để tái lập được. */
  rng?: () => number;
}

export interface BotMove {
  /** Vị trí đặt bi cái trước khi đánh (chỉ khi đang có quyền đặt bi và bot muốn dời). */
  place?: Vec;
  shot: ShotCommand;
}

/** Độ lệch chuẩn của sai số góc ngắm (radian). */
// Một cú trung bình (bi cái cách bi mục tiêu ~500, bi mục tiêu cách lỗ ~400) chỉ chịu được sai số cỡ 0,005 rad.
const AIM_NOISE: Record<Difficulty, number> = { easy: 0.011, medium: 0.0035, hard: 0.001 };
const MAX_CUT_COS = Math.cos((72 * Math.PI) / 180);
const POWERS = [0.3, 0.45, 0.62, 0.85];
/** Mức khó thử thêm cu-lê và trô (đánh giữa bi, đẩy, kéo) để chọn thế bi cái cho cú sau. */
const HARD_SPINS = [0, 0.7, -0.7];

/** Điểm ngắm của từng lỗ: lùi vào trong lòng bàn một chút so với tâm lỗ. */
const AIM_POINTS: readonly Vec[] = POCKETS.map((pocket) =>
  pocket.corner
    ? { x: pocket.x + (pocket.x === 0 ? 16 : -16), y: pocket.y + (pocket.y === 0 ? 16 : -16) }
    : { x: pocket.x, y: pocket.y < 0 ? 4 : TABLE_HEIGHT - 4 },
);

interface Candidate {
  target: number;
  pocket: number;
  angle: number;
  /** 0..1, càng cao càng dễ. */
  ease: number;
  /** Tâm bi cái lúc chạm và hướng bi mục tiêu đi tới lỗ. */
  ghost: Vec;
  toPocket: Vec;
}

function distanceToSegment(p: Vec, a: Vec, b: Vec): number {
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const length2 = ex * ex + ey * ey;
  let t = length2 === 0 ? 0 : ((p.x - a.x) * ex + (p.y - a.y) * ey) / length2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(p.x - (a.x + ex * t), p.y - (a.y + ey * t));
}

function pathClear(balls: readonly Ball[], a: Vec, b: Vec, ignore: number[]): boolean {
  for (const ball of balls) {
    if (ball.pocketed || ignore.includes(ball.id)) continue;
    if (distanceToSegment(ball, a, b) < BALL_RADIUS * 2 - 1) return false;
  }
  return true;
}

/** Bi ma của cú đưa `target` vào lỗ `pocket`, hoặc null nếu đường bi tới lỗ bị chắn hay góc vào lỗ giữa quá hẹp. */
function ghostFor(balls: readonly Ball[], target: Ball, pocket: number): { ghost: Vec; toPocket: Vec; distance: number } | null {
  const aim = AIM_POINTS[pocket]!;
  const distance = Math.hypot(aim.x - target.x, aim.y - target.y);
  if (distance < 1) return null;
  const toPocket = { x: (aim.x - target.x) / distance, y: (aim.y - target.y) / distance };
  if (!POCKETS[pocket]!.corner && Math.abs(toPocket.y) < 0.55) return null;
  if (!pathClear(balls, target, aim, [0, target.id])) return null;
  const ghost = { x: target.x - toPocket.x * BALL_RADIUS * 2, y: target.y - toPocket.y * BALL_RADIUS * 2 };
  return { ghost, toPocket, distance };
}

function candidatesFor(state: GameState): Candidate[] {
  const { balls } = state;
  const cue = balls[0]!;
  const out: Candidate[] = [];
  for (const id of legalFirstTargets(state)) {
    const target = balls[id]!;
    for (let pocket = 0; pocket < POCKETS.length; pocket++) {
      const line = ghostFor(balls, target, pocket);
      if (!line) continue;
      const { ghost, toPocket } = line;
      const toGhost = Math.hypot(ghost.x - cue.x, ghost.y - cue.y);
      if (toGhost < 1) continue;
      const dir = { x: (ghost.x - cue.x) / toGhost, y: (ghost.y - cue.y) / toGhost };
      const cut = dir.x * toPocket.x + dir.y * toPocket.y;
      if (cut < MAX_CUT_COS) continue;
      if (!pathClear(balls, cue, ghost, [0, id])) continue;
      const ease = (cut * cut) / (1 + (toGhost + line.distance * 1.5) / 1200);
      out.push({ target: id, pocket, angle: Math.atan2(dir.y, dir.x), ease, ghost, toPocket });
    }
  }
  return out.sort((a, b) => b.ease - a.ease);
}

/** Cú đánh có đạt mục đích không: không phạm lỗi, được đánh tiếp (hoặc thắng), và không thua vì bi số 8. */
function tryShot(state: GameState, shot: ShotCommand): { good: boolean; legal: boolean; next: GameState } | null {
  const outcome = applyShot(state, shot);
  if (!outcome.ok) return null;
  const next = outcome.state;
  const report = next.lastShot!;
  const lost = next.result !== null && next.result.winner !== state.turn;
  const won = next.result !== null && next.result.winner === state.turn;
  return { good: won || (!lost && report.foul === null && report.continues), legal: !lost && report.foul === null, next };
}

function gaussian(rng: () => number): number {
  // Box–Muller
  const u = Math.max(rng(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/** Khi được đặt bi cái tự do: đặt thẳng hàng sau bi ma của cú dễ nhất. */
function choosePlacement(state: GameState): Vec | undefined {
  const { balls } = state;
  let best: { pos: Vec; distance: number } | undefined;
  for (const id of legalFirstTargets(state)) {
    const target = balls[id]!;
    for (let pocket = 0; pocket < POCKETS.length; pocket++) {
      const line = ghostFor(balls, target, pocket);
      if (!line || (best && line.distance >= best.distance)) continue;
      for (const back of [320, 220, 450, 140]) {
        const pos = { x: line.ghost.x - line.toPocket.x * back, y: line.ghost.y - line.toPocket.y * back };
        if (!isCuePlacementValid(balls, pos, 'anywhere')) continue;
        if (!pathClear(balls, pos, line.ghost, [0, id])) continue;
        best = { pos, distance: line.distance };
        break;
      }
    }
  }
  return best?.pos;
}

/** Chọn cú đánh cho người đang đến lượt; null nếu ván đã kết thúc. */
export function chooseBotMove(state: GameState, difficulty: Difficulty, options: BotOptions = {}): BotMove | null {
  if (state.result) return null;
  const rng = options.rng ?? Math.random;
  const noise = () => gaussian(rng) * AIM_NOISE[difficulty];

  if (state.phase === 'break') {
    // Phá bi: đặt lệch khỏi tâm một chút rồi đánh mạnh vào bi đầu tam giác.
    const place = { x: HEAD_SPOT.x - 40, y: HEAD_SPOT.y + (rng() - 0.5) * 260 };
    const valid = state.ballInHand !== 'none' && isCuePlacementValid(state.balls, place, 'kitchen');
    const cue = valid ? place : state.balls[0]!;
    const apex = state.balls
      .filter((ball) => !ball.pocketed && ball.id !== 0)
      .reduce((a, b) => (b.x < a.x ? b : a));
    const angle = Math.atan2(apex.y - cue.y, apex.x - cue.x) + noise() * 0.5;
    return { ...(valid ? { place } : {}), shot: { angle, power: difficulty === 'easy' ? 0.85 : 1 } };
  }

  let base = state;
  let place: Vec | undefined;
  if (state.ballInHand === 'anywhere' && difficulty !== 'easy') {
    const pos = choosePlacement(state);
    const moved = pos ? placeCueBall(state, pos) : null;
    if (pos && moved?.ok) {
      base = moved.state;
      place = pos;
    }
  }
  const withPlace = (shot: ShotCommand): BotMove => ({ ...(place ? { place } : {}), shot });
  const candidates = candidatesFor(base);

  // Dễ: ngắm theo hình học, không thử trước, lực vừa phải.
  if (difficulty === 'easy' && candidates.length > 0) {
    const pick = candidates[Math.min(candidates.length - 1, Math.floor(rng() * 2))]!;
    return withPlace({ angle: pick.angle + noise(), power: 0.4 + rng() * 0.2 });
  }

  let best: { shot: ShotCommand; score: number } | null = null;
  const hard = difficulty === 'hard';
  for (const candidate of candidates.slice(0, hard ? 8 : 12)) {
    for (const power of POWERS) {
      for (const vertical of hard ? HARD_SPINS : [0]) {
        const shot: ShotCommand = { angle: candidate.angle, power, ...(vertical === 0 ? {} : { spin: { x: 0, y: vertical } }) };
        const outcome = tryShot(base, shot);
        if (!outcome?.good) continue;
        let score = candidate.ease;
        if (outcome.next.result) score += 10;
        else if (hard) {
          // Tính thế: cú này để lại cho mình một cú tiếp theo dễ tới đâu.
          const followUp = candidatesFor(outcome.next)[0];
          score += followUp ? followUp.ease * 0.8 : isOnEight(outcome.next) ? 0 : -0.2;
        }
        if (!best || score > best.score) best = { shot, score };
      }
      if (best && !hard) break; // mức vừa lấy lực nhỏ nhất đủ đưa bi vào lỗ
    }
    if (best && !hard) break;
  }
  if (best) return withPlace({ ...best.shot, angle: best.shot.angle + noise() });

  // Không có cú vào lỗ: tìm một cú hợp lệ (chạm đúng bi, có bi chạm băng) để không phạm lỗi.
  const cue = base.balls[0]!;
  const targets = legalFirstTargets(base)
    .map((id) => base.balls[id]!)
    .sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y));
  const direct = targets.map((target) => Math.atan2(target.y - cue.y, target.x - cue.x));
  if (difficulty === 'easy') {
    return withPlace({ angle: (direct[0] ?? rng() * Math.PI * 2) + noise(), power: 0.45 });
  }
  const sweep = Array.from({ length: 48 }, (_, i) => (i / 48) * Math.PI * 2);
  for (const angle of [...direct, ...sweep]) {
    for (const power of [0.4, 0.6, 0.25]) {
      if (tryShot(base, { angle, power })?.legal) return withPlace({ angle: angle + noise() * 0.5, power });
    }
  }
  return withPlace({ angle: direct[0] ?? rng() * Math.PI * 2, power: 0.45 });
}
