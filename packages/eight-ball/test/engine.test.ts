import { describe, expect, it } from 'vitest';
import {
  applyShot,
  assertInvariants,
  BALL_RADIUS,
  ballGroup,
  createGame,
  EightBallError,
  FOOT_SPOT,
  forfeit,
  HEAD_SPOT,
  isOnEight,
  legalFirstTargets,
  placeCueBall,
  remainingOf,
  resolveShot,
} from '../src';
import type { ShotSummary } from '../src';
import { after, layout, seededRng, snapshotOf } from './helpers';

const shot = (firstHit: number | null, pocketed: number[] = [], railAfterContact = true): ShotSummary => ({
  firstHit,
  pocketed,
  railAfterContact,
});
/** Một thế giữa ván điển hình: mỗi nhóm còn hai bi. */
const midGame = (options: Parameters<typeof layout>[1] = {}) =>
  layout({ 1: [800, 300], 2: [900, 700], 9: [1200, 300], 10: [1300, 700] }, options);

describe('khởi tạo', () => {
  it('xếp 15 bi thành tam giác: bi 8 ở giữa, hai góc đáy khác nhóm, không bi nào đè nhau', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const state = createGame({ rng: seededRng(seed) });
      assertInvariants(state);
      expect(state.balls.map((ball) => ball.id)).toEqual(Array.from({ length: 16 }, (_, i) => i));
      expect(state.balls[0]).toMatchObject({ x: HEAD_SPOT.x, y: HEAD_SPOT.y });
      const rack = state.balls.slice(1);
      const apex = rack.reduce((a, b) => (b.x < a.x ? b : a));
      expect(apex.x).toBeCloseTo(FOOT_SPOT.x, 6);
      expect(apex.y).toBeCloseTo(FOOT_SPOT.y, 6);
      const backRow = rack.filter((ball) => ball.x > apex.x + BALL_RADIUS * 6.5).sort((a, b) => a.y - b.y);
      expect(backRow).toHaveLength(5);
      expect(new Set([ballGroup(backRow[0]!.id), ballGroup(backRow[4]!.id)])).toEqual(new Set(['solids', 'stripes']));
      const eight = state.balls[8]!;
      expect(eight.y).toBeCloseTo(FOOT_SPOT.y, 6);
      expect(rack.filter((ball) => ball.x < eight.x - 1)).toHaveLength(3);
    }
    const state = createGame({ breaker: 1 });
    expect(state).toMatchObject({ turn: 1, phase: 'break', ballInHand: 'kitchen', groups: [null, null], result: null });
    expect(legalFirstTargets(state)).toHaveLength(15);
  });
});

describe('cú phá', () => {
  const start = () => createGame({ rng: seededRng(3) });

  it('có bi rơi: được đánh tiếp, bàn vẫn mở', () => {
    const state = start();
    const next = resolveShot(state, after(state, [3, 12]), shot(1, [3, 12]));
    expect(next).toMatchObject({ turn: 0, phase: 'play', groups: [null, null], ballInHand: 'none' });
    expect(next.lastShot).toMatchObject({ foul: null, continues: true, assigned: null });
  });

  it('không bi nào rơi: đổi lượt, không ai được đặt bi', () => {
    const state = start();
    const next = resolveShot(state, after(state, []), shot(1));
    expect(next).toMatchObject({ turn: 1, phase: 'play', ballInHand: 'none' });
  });

  it('bi cái rơi: lỗi, đối thủ được đặt bi, bi cái trở lại bàn', () => {
    const state = start();
    const next = resolveShot(state, after(state, [0, 4]), shot(1, [4, 0]));
    expect(next).toMatchObject({ turn: 1, ballInHand: 'anywhere' });
    expect(next.lastShot).toMatchObject({ foul: 'scratch', continues: false });
    expect(next.balls[0]!.pocketed).toBe(false);
    expect(next.balls[4]!.pocketed).toBe(true);
    assertInvariants(next);
  });

  it('bi số 8 rơi: đặt lại lên bàn, ván tiếp tục', () => {
    const state = start();
    const next = resolveShot(state, after(state, [8]), shot(1, [8]));
    expect(next.result).toBeNull();
    expect(next.balls[8]!.pocketed).toBe(false);
    expect(next.lastShot).toMatchObject({ respottedEight: true, continues: true });
    assertInvariants(next);
    // Kèm bi cái rơi thì vẫn chỉ là lỗi, không thua.
    const both = resolveShot(state, after(state, [8, 0]), shot(1, [8, 0]));
    expect(both).toMatchObject({ result: null, turn: 1, ballInHand: 'anywhere' });
    assertInvariants(both);
  });
});

describe('bàn mở và chia nhóm', () => {
  it('bi đầu tiên rơi hợp lệ quyết định nhóm; người đánh đi tiếp', () => {
    const state = midGame();
    const solids = resolveShot(state, after(state, [2]), shot(2, [2]));
    expect(solids).toMatchObject({ groups: ['solids', 'stripes'], turn: 0 });
    expect(solids.lastShot).toMatchObject({ assigned: 'solids', continues: true });
    const asSecond = midGame({ turn: 1 });
    expect(resolveShot(asSecond, after(asSecond, [9]), shot(9, [9])).groups).toEqual(['solids', 'stripes']);
    expect(resolveShot(asSecond, after(asSecond, [1]), shot(1, [1])).groups).toEqual(['stripes', 'solids']);
  });

  it('rơi cả hai nhóm trong một cú: tính theo bi rơi trước', () => {
    const state = midGame();
    expect(resolveShot(state, after(state, [9, 1]), shot(1, [9, 1])).groups).toEqual(['stripes', 'solids']);
  });

  it('được chạm bi nào trước cũng được, trừ bi số 8', () => {
    const state = midGame();
    expect(legalFirstTargets(state)).toEqual([1, 2, 9, 10]);
    expect(resolveShot(state, after(state, []), shot(9)).lastShot!.foul).toBeNull();
    const next = resolveShot(state, after(state, [1]), shot(8, [1]));
    expect(next.lastShot).toMatchObject({ foul: 'wrong_ball', assigned: null });
    expect(next).toMatchObject({ groups: [null, null], turn: 1, ballInHand: 'anywhere' });
  });

  it('không bi nào rơi: bàn vẫn mở, đổi lượt', () => {
    const state = midGame();
    expect(resolveShot(state, after(state, []), shot(1))).toMatchObject({ groups: [null, null], turn: 1, ballInHand: 'none' });
  });
});

describe('lỗi', () => {
  const state = () => midGame({ groups: ['solids', 'stripes'] });

  it('không chạm bi nào', () => {
    const next = resolveShot(state(), after(state(), []), shot(null, [], false));
    expect(next.lastShot!.foul).toBe('no_contact');
    expect(next).toMatchObject({ turn: 1, ballInHand: 'anywhere' });
  });

  it('chạm bi của đối thủ trước, kể cả khi sau đó bi mình rơi', () => {
    expect(legalFirstTargets(state())).toEqual([1, 2]);
    const next = resolveShot(state(), after(state(), [1]), shot(9, [1]));
    expect(next.lastShot).toMatchObject({ foul: 'wrong_ball', continues: false });
    expect(next.turn).toBe(1);
    expect(next.balls[1]!.pocketed).toBe(true); // bi đã rơi thì nằm lại trong lỗ
  });

  it('sau khi chạm không có bi nào rơi lỗ hay chạm băng', () => {
    expect(resolveShot(state(), after(state(), []), shot(1, [], false)).lastShot!.foul).toBe('no_rail');
    expect(resolveShot(state(), after(state(), []), shot(1, [], true)).lastShot!.foul).toBeNull();
    expect(resolveShot(state(), after(state(), [1]), shot(1, [1], false)).lastShot!.foul).toBeNull();
  });

  it('bi cái rơi lỗ: lỗi dù bi mình cũng rơi', () => {
    const next = resolveShot(state(), after(state(), [0, 1]), shot(1, [1, 0]));
    expect(next.lastShot).toMatchObject({ foul: 'scratch', continues: false });
    expect(next).toMatchObject({ turn: 1, ballInHand: 'anywhere' });
    expect(next.balls[0]!.pocketed).toBe(false);
  });
});

describe('lượt đánh', () => {
  const state = () => midGame({ groups: ['solids', 'stripes'] });

  it('rơi bi nhóm mình: đánh tiếp; chỉ rơi bi đối thủ: mất lượt nhưng không lỗi', () => {
    expect(resolveShot(state(), after(state(), [1]), shot(1, [1]))).toMatchObject({ turn: 0, ballInHand: 'none' });
    const gift = resolveShot(state(), after(state(), [9]), shot(1, [9]));
    expect(gift).toMatchObject({ turn: 1, ballInHand: 'none' });
    expect(gift.lastShot!.foul).toBeNull();
    expect(resolveShot(state(), after(state(), [1, 9]), shot(1, [9, 1])).turn).toBe(0);
  });

  it('hết bi nhóm mình thì phải chạm bi số 8 trước', () => {
    const last = layout({ 9: [1200, 300] }, { groups: ['solids', 'stripes'] });
    expect(isOnEight(last)).toBe(true);
    expect(isOnEight(last, 1)).toBe(false);
    expect(legalFirstTargets(last)).toEqual([8]);
    expect(remainingOf(last.balls, 'stripes')).toEqual([9]);
    expect(resolveShot(last, after(last, []), shot(9)).lastShot!.foul).toBe('wrong_ball');
    expect(resolveShot(last, after(last, []), shot(8)).lastShot!.foul).toBeNull();
  });
});

describe('bi số 8', () => {
  it('rơi khi đã hết bi nhóm mình và không lỗi: thắng', () => {
    const state = layout({ 9: [1200, 300] }, { groups: ['solids', 'stripes'] });
    const next = resolveShot(state, after(state, [8]), shot(8, [8]));
    expect(next).toMatchObject({ phase: 'finished', result: { winner: 0, reason: 'eight_legal' }, ballInHand: 'none' });
  });

  it('rơi sớm: thua, kể cả khi bàn còn mở hoặc vừa rơi bi cuối của mình trong cùng cú đó', () => {
    const state = midGame({ groups: ['solids', 'stripes'] });
    expect(resolveShot(state, after(state, [8]), shot(1, [8])).result).toEqual({ winner: 1, reason: 'eight_early' });
    const open = midGame();
    expect(resolveShot(open, after(open, [8]), shot(1, [8])).result).toEqual({ winner: 1, reason: 'eight_early' });
    const lastBall = layout({ 1: [800, 300], 9: [1200, 300] }, { groups: ['solids', 'stripes'] });
    expect(resolveShot(lastBall, after(lastBall, [1, 8]), shot(1, [1, 8])).result).toEqual({ winner: 1, reason: 'eight_early' });
  });

  it('rơi cùng lúc phạm lỗi: thua; phạm lỗi mà bi 8 không rơi: chỉ mất lượt', () => {
    const state = layout({ 9: [1200, 300] }, { groups: ['solids', 'stripes'], turn: 0 });
    expect(resolveShot(state, after(state, [8, 0]), shot(8, [8, 0])).result).toEqual({ winner: 1, reason: 'eight_foul' });
    expect(resolveShot(state, after(state, [8]), shot(9, [8])).result).toEqual({ winner: 1, reason: 'eight_foul' });
    const scratch = resolveShot(state, after(state, [0]), shot(8, [0]));
    expect(scratch).toMatchObject({ result: null, turn: 1, ballInHand: 'anywhere' });
  });
});

describe('đặt bi cái', () => {
  it('chỉ khi có quyền; lúc phá bi phải đặt sau vạch đầu bàn', () => {
    const start = createGame({ rng: seededRng(1) });
    expect(placeCueBall(start, { x: 300, y: 200 })).toMatchObject({ ok: true });
    expect(placeCueBall(start, { x: 700, y: 200 })).toEqual({ ok: false, error: 'INVALID_PLACEMENT' });
    const none = midGame();
    expect(placeCueBall(none, { x: 300, y: 200 })).toEqual({ ok: false, error: 'NO_BALL_IN_HAND' });
    const free = midGame({ ballInHand: 'anywhere' });
    const moved = placeCueBall(free, { x: 1500, y: 200 });
    if (!moved.ok) throw new Error(moved.error);
    expect(moved.state.balls[0]).toMatchObject({ x: 1500, y: 200 });
    expect(moved.state.ballInHand).toBe('anywhere'); // còn dời tiếp được cho tới khi đánh
    expect(free.balls[0]).toMatchObject({ x: 500, y: 500 });
    expect(placeCueBall(free, { x: 810, y: 300 })).toEqual({ ok: false, error: 'INVALID_PLACEMENT' });
    expect(placeCueBall(forfeit(free, 0, 'resignation'), { x: 300, y: 200 })).toEqual({ ok: false, error: 'GAME_FINISHED' });
  });

  it('sau khi đánh thì hết quyền đặt bi', () => {
    const free = layout({ 0: [600, 600], 1: [300, 300], 9: [1500, 300] }, { ballInHand: 'anywhere', groups: ['solids', 'stripes'] });
    const outcome = applyShot(free, { angle: Math.atan2(-1, -1), power: 0.4 });
    if (!outcome.ok) throw new Error(outcome.error);
    expect(outcome.summary.pocketed).toEqual([1]);
    expect(outcome.state).toMatchObject({ ballInHand: 'none', turn: 0, shotCount: 4 });
    expect(outcome.state.lastShot).toMatchObject({ shooter: 0, foul: null, continues: true, pocketed: [1] });
  });
});

describe('applyShot và kết thúc', () => {
  it('từ chối lệnh sai và không sửa state cũ', () => {
    const state = midGame();
    const before = snapshotOf(state);
    expect(applyShot(state, { angle: 0, power: 0 })).toEqual({ ok: false, error: 'INVALID_SHOT' });
    expect(applyShot(state, { angle: 0, power: 1.2 })).toEqual({ ok: false, error: 'INVALID_SHOT' });
    expect(applyShot(state, { angle: Number.NaN, power: 0.5 })).toEqual({ ok: false, error: 'INVALID_SHOT' });
    expect(applyShot(state, { angle: 0, power: 0.5 }, 1)).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
    expect(applyShot(state, { angle: 1, power: 0.7 }).ok).toBe(true);
    expect(state).toEqual(before);
    const done = forfeit(state, 0, 'resignation');
    expect(done).toMatchObject({ phase: 'finished', result: { winner: 1, reason: 'resignation' } });
    expect(applyShot(done, { angle: 0, power: 0.5 })).toEqual({ ok: false, error: 'GAME_FINISHED' });
    expect(() => forfeit(done, 1, 'timeout')).toThrow(EightBallError);
    expect(() => resolveShot(done, done.balls, shot(1))).toThrow(EightBallError);
  });

  it('một cú đánh trượt thật: không chạm bi nào là lỗi, đối thủ được đặt bi', () => {
    const state = midGame({ groups: ['solids', 'stripes'] });
    const outcome = applyShot(state, { angle: Math.PI, power: 0.2 });
    if (!outcome.ok) throw new Error(outcome.error);
    expect(outcome.state.lastShot!.foul).toBe('no_contact');
    expect(outcome.state).toMatchObject({ turn: 1, ballInHand: 'anywhere' });
  });
});
