// Luật 8 bi (8-ball) bản giải trí, viết theo luật phổ thông của WPA và giản lược cho chơi nhanh:
//  - Người phá bi đặt bi cái sau vạch đầu bàn. Bi rơi trong cú phá không quyết định nhóm; bàn vẫn "mở".
//  - Bàn mở: được chạm bất kỳ bi nào trước, trừ bi số 8. Bi đầu tiên rơi hợp lệ quyết định nhóm (trơn 1–7 / khoang 9–15).
//  - Đã có nhóm: phải chạm bi nhóm mình trước; hết bi nhóm mình thì phải chạm bi số 8 trước.
//  - Lỗi: bi cái rơi lỗ, không chạm bi nào, chạm sai bi trước, hoặc sau khi chạm không có bi nào rơi lỗ hay chạm băng.
//    Phạm lỗi thì đối thủ được đặt bi cái ở bất kỳ đâu.
//  - Đánh rơi bi nhóm mình mà không phạm lỗi thì được đánh tiếp.
//  - Bi số 8: rơi khi đã hết bi nhóm mình và không phạm lỗi → thắng; rơi sớm, hoặc rơi cùng lúc phạm lỗi → thua.
//    Rơi trong cú phá → đặt lại lên bàn, không thua.
// Giản lược so với luật thi đấu: không phải gọi lỗ, không xét cú phá hợp lệ (đủ 4 bi chạm băng), không có bi nhảy khỏi bàn.

import {
  BALL_RADIUS,
  FOOT_SPOT,
  HEAD_SPOT,
  isCuePlacementValid,
  simulateShot,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from './physics';
import type {
  Ball,
  ErrorCode,
  Foul,
  GameState,
  Group,
  PlaceOutcome,
  Player,
  Result,
  ShotCommand,
  ShotOutcome,
  ShotSummary,
  Vec,
} from './types';

export class EightBallError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = 'EightBallError';
  }
}

export function other(player: Player): Player {
  return player === 0 ? 1 : 0;
}

export function otherGroup(group: Group): Group {
  return group === 'solids' ? 'stripes' : 'solids';
}

export function ballGroup(id: number): Group | 'eight' | 'cue' {
  if (id === 0) return 'cue';
  if (id === 8) return 'eight';
  return id < 8 ? 'solids' : 'stripes';
}

/** Các bi của `group` còn trên bàn. */
export function remainingOf(balls: readonly Ball[], group: Group): number[] {
  return balls.filter((ball) => !ball.pocketed && ballGroup(ball.id) === group).map((ball) => ball.id);
}

/** Những bi mà người đến lượt được phép chạm đầu tiên. */
export function legalFirstTargets(state: GameState): number[] {
  const onTable = state.balls.filter((ball) => !ball.pocketed && ball.id !== 0).map((ball) => ball.id);
  if (state.phase === 'break') return onTable;
  const group = state.groups[state.turn];
  if (group === null) {
    const open = onTable.filter((id) => id !== 8);
    return open.length > 0 ? open : onTable;
  }
  const own = remainingOf(state.balls, group);
  return own.length > 0 ? own : onTable.filter((id) => id === 8);
}

/** Người đến lượt đã hết bi nhóm mình và đang đánh bi số 8. */
export function isOnEight(state: GameState, player: Player = state.turn): boolean {
  const group = state.groups[player];
  return group !== null && remainingOf(state.balls, group).length === 0;
}

/** Xếp tam giác 15 bi: đầu tam giác ở điểm đặt bi, bi 8 ở giữa, hai góc đáy khác nhóm, còn lại xáo ngẫu nhiên. */
export function rackBalls(rng: () => number = Math.random): Ball[] {
  const solids = [1, 2, 3, 4, 5, 6, 7];
  const stripes = [9, 10, 11, 12, 13, 14, 15];
  const take = (pool: number[]) => pool.splice(Math.min(pool.length - 1, Math.floor(rng() * pool.length)), 1)[0]!;
  const cornerA = take(solids);
  const cornerB = take(stripes);
  const rest = [...solids, ...stripes];
  const spacing = BALL_RADIUS * 2 + 0.4;
  const balls: Ball[] = [{ id: 0, x: HEAD_SPOT.x, y: HEAD_SPOT.y, pocketed: false }];
  let slot = 0;
  for (let row = 0; row < 5; row++) {
    for (let k = 0; k <= row; k++, slot++) {
      let id: number;
      if (slot === 4) id = 8;
      else if (slot === 10) id = rng() < 0.5 ? cornerA : cornerB;
      else if (slot === 14) id = balls.some((ball) => ball.id === cornerA) ? cornerB : cornerA;
      else id = take(rest);
      balls.push({
        id,
        x: FOOT_SPOT.x + row * spacing * (Math.sqrt(3) / 2),
        y: FOOT_SPOT.y + (k - row / 2) * spacing,
        pocketed: false,
      });
    }
  }
  return balls.sort((a, b) => a.id - b.id);
}

export function createGame(options: { rng?: () => number; breaker?: Player } = {}): GameState {
  const breaker = options.breaker ?? 0;
  return {
    balls: rackBalls(options.rng),
    turn: breaker,
    groups: [null, null],
    phase: 'break',
    ballInHand: 'kitchen',
    shotCount: 0,
    lastShot: null,
    result: null,
    version: 0,
  };
}

/** Chỗ trống gần `preferred` nhất để đặt một bi (quét theo các vòng tròn lớn dần). */
export function findFreeSpot(balls: readonly Ball[], preferred: Vec, zone: 'kitchen' | 'anywhere' = 'anywhere'): Vec {
  if (isCuePlacementValid(balls, preferred, zone)) return preferred;
  for (let ring = 1; ring <= 60; ring++) {
    const radius = ring * BALL_RADIUS * 0.8;
    const steps = ring * 8;
    for (let s = 0; s < steps; s++) {
      const a = (s / steps) * Math.PI * 2;
      const pos = { x: preferred.x + Math.cos(a) * radius, y: preferred.y + Math.sin(a) * radius };
      if (isCuePlacementValid(balls, pos, zone)) return pos;
    }
  }
  return preferred;
}

/** Người đến lượt đặt lại bi cái (khi đang có quyền đặt bi). Có thể gọi nhiều lần trước khi đánh. */
export function placeCueBall(state: GameState, pos: Vec): PlaceOutcome {
  if (state.result) return { ok: false, error: 'GAME_FINISHED' };
  if (state.ballInHand === 'none') return { ok: false, error: 'NO_BALL_IN_HAND' };
  if (!pos || !isCuePlacementValid(state.balls, pos, state.ballInHand)) return { ok: false, error: 'INVALID_PLACEMENT' };
  const balls = state.balls.map((ball) => (ball.id === 0 ? { ...ball, x: pos.x, y: pos.y, pocketed: false } : ball));
  return { ok: true, state: { ...state, balls, version: state.version + 1 } };
}

/**
 * Áp luật cho một cú đánh đã mô phỏng xong: `balls` là vị trí bi sau cú đánh, `summary` là những gì đã xảy ra.
 * Tách riêng khỏi applyShot để UI (đã tự chạy mô phỏng cho hoạt ảnh) và test dùng được.
 */
export function resolveShot(state: GameState, balls: readonly Ball[], summary: ShotSummary): GameState {
  if (state.result) throw new EightBallError('GAME_FINISHED');
  const shooter = state.turn;
  const opponent = other(shooter);
  const isBreak = state.phase === 'break';
  const group = state.groups[shooter];
  const onEight = isOnEight(state);
  const legal = legalFirstTargets(state);
  const scratch = summary.pocketed.includes(0);
  const objects = summary.pocketed.filter((id) => id !== 0);
  const eightDown = objects.includes(8);

  let foul: Foul | null = null;
  if (scratch) foul = 'scratch';
  else if (summary.firstHit === null) foul = 'no_contact';
  else if (!legal.includes(summary.firstHit)) foul = 'wrong_ball';
  else if (objects.length === 0 && !summary.railAfterContact) foul = 'no_rail';

  let next = balls.map((ball) => ({ ...ball }));
  let result: Result | null = null;
  let respottedEight = false;
  if (eightDown) {
    if (isBreak) {
      const spot = findFreeSpot(next, FOOT_SPOT);
      next = next.map((ball) => (ball.id === 8 ? { ...ball, x: spot.x, y: spot.y, pocketed: false } : ball));
      respottedEight = true;
    } else if (onEight && !foul) {
      result = { winner: shooter, reason: 'eight_legal' };
    } else {
      result = { winner: opponent, reason: onEight ? 'eight_foul' : 'eight_early' };
    }
  }

  let groups = state.groups;
  let assigned: Group | null = null;
  if (!result && !isBreak && group === null && !foul) {
    const first = objects.find((id) => id !== 8);
    if (first !== undefined) {
      assigned = ballGroup(first) as Group;
      groups = shooter === 0 ? [assigned, otherGroup(assigned)] : [otherGroup(assigned), assigned];
    }
  }

  const mine = groups[shooter];
  const scored = isBreak ? objects.length > 0 : mine !== null && objects.some((id) => ballGroup(id) === mine);
  const continues = !result && !foul && scored;

  if (scratch && !result) {
    // Bi cái trở lại bàn ở chỗ trống gần điểm đầu bàn; đối thủ được dời đi nơi khác.
    const spot = findFreeSpot(next, HEAD_SPOT);
    next = next.map((ball) => (ball.id === 0 ? { ...ball, x: spot.x, y: spot.y, pocketed: false } : ball));
  }

  return {
    balls: next,
    turn: result || continues ? shooter : opponent,
    groups,
    phase: result ? 'finished' : 'play',
    ballInHand: !result && foul ? 'anywhere' : 'none',
    shotCount: state.shotCount + 1,
    lastShot: { shooter, foul, firstHit: summary.firstHit, pocketed: summary.pocketed.slice(), assigned, continues, respottedEight },
    result,
    version: state.version + 1,
  };
}

export function isValidShot(shot: ShotCommand): boolean {
  if (!shot || !Number.isFinite(shot.angle) || !Number.isFinite(shot.power) || shot.power <= 0 || shot.power > 1) return false;
  if (shot.elevation !== undefined && !Number.isFinite(shot.elevation)) return false;
  return shot.spin === undefined || (Number.isFinite(shot.spin.x) && Number.isFinite(shot.spin.y));
}

/** Thực hiện trọn một cú đánh: kiểm tra, mô phỏng, áp luật. State cũ không bị sửa. */
export function applyShot(state: GameState, shot: ShotCommand, player: Player = state.turn): ShotOutcome {
  if (state.result) return { ok: false, error: 'GAME_FINISHED' };
  if (player !== state.turn) return { ok: false, error: 'NOT_YOUR_TURN' };
  if (!isValidShot(shot)) return { ok: false, error: 'INVALID_SHOT' };
  const outcome = simulateShot(state.balls, shot);
  return { ok: true, state: resolveShot(state, outcome.balls, outcome.summary), summary: outcome.summary };
}

/** `loser` xin thua hoặc hết giờ. */
export function forfeit(state: GameState, loser: Player, reason: 'resignation' | 'timeout'): GameState {
  if (state.result) throw new EightBallError('GAME_FINISHED');
  return {
    ...state,
    phase: 'finished',
    ballInHand: 'none',
    result: { winner: other(loser), reason },
    version: state.version + 1,
  };
}

/** Kiểm tra bất biến của state (dùng trong test): đủ 16 bi, bi trên bàn nằm trong bàn và không đè nhau. */
export function assertInvariants(state: GameState): void {
  if (state.balls.length !== 16) throw new Error('Phải có đúng 16 bi');
  const onTable = state.balls.filter((ball) => !ball.pocketed);
  for (const ball of onTable) {
    if (!Number.isFinite(ball.x) || !Number.isFinite(ball.y)) throw new Error(`Bi ${ball.id} có tọa độ không hợp lệ`);
    if (ball.x < 0 || ball.x > TABLE_WIDTH || ball.y < 0 || ball.y > TABLE_HEIGHT) throw new Error(`Bi ${ball.id} nằm ngoài bàn`);
  }
  for (let i = 0; i < onTable.length; i++) {
    for (let j = i + 1; j < onTable.length; j++) {
      const a = onTable[i]!;
      const b = onTable[j]!;
      if (Math.hypot(a.x - b.x, a.y - b.y) < BALL_RADIUS * 2 - 0.5) throw new Error(`Bi ${a.id} và ${b.id} đè nhau`);
    }
  }
  if (!state.result && state.balls[0]!.pocketed) throw new Error('Bi cái phải ở trên bàn khi ván còn tiếp tục');
  if (!state.result && state.balls[8]!.pocketed) throw new Error('Bi số 8 rơi mà ván chưa kết thúc');
}
