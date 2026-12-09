import { describe, expect, it } from 'vitest';
import {
  applyShot,
  assertInvariants,
  BALL_RADIUS,
  clampElevation,
  clampSpin,
  createGame,
  createSimulation,
  firstContact,
  isCuePlacementValid,
  simulateShot,
  stepSimulation,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from '../src';
import { layout, seededRng } from './helpers';

const UP_LEFT = Math.atan2(-1, -1);

describe('vật lý', () => {
  it('bi cái lăn thẳng rồi dừng vì ma sát; lực mạnh hơn thì đi xa hơn', () => {
    const state = layout({ 0: [300, 500] });
    const soft = simulateShot(state.balls, { angle: 0, power: 0.1 });
    const harder = simulateShot(state.balls, { angle: 0, power: 0.2 });
    expect(soft.summary).toEqual({ firstHit: null, pocketed: [], railAfterContact: false });
    expect(soft.balls[0]!.y).toBeCloseTo(500, 6);
    expect(soft.balls[0]!.x).toBeGreaterThan(400);
    expect(harder.balls[0]!.x).toBeGreaterThan(soft.balls[0]!.x + 100);
  });

  it('chạm chính diện: bi cái gần như dừng lại, bi mục tiêu đi tiếp theo đường thẳng', () => {
    // Đánh giữa bi ở cự ly gần: bi cái còn đang trượt (chưa kịp lăn) nên chạm xong là đứng lại.
    const state = layout({ 0: [700, 500], 1: [900, 500] });
    const { balls, summary } = simulateShot(state.balls, { angle: 0, power: 0.25 });
    expect(summary.firstHit).toBe(1);
    expect(balls[1]!.x).toBeGreaterThan(1200);
    expect(balls[1]!.y).toBeCloseTo(500, 3);
    expect(balls[0]!.x).toBeGreaterThan(840);
    expect(balls[0]!.x).toBeLessThan(900);
  });

  it('va chạm không sinh thêm năng lượng', () => {
    const state = layout({ 0: [500, 520], 1: [900, 500], 2: [960, 540] });
    const sim = createSimulation(state.balls, { angle: 0, power: 0.6, spin: { x: 0.5, y: 0.6 } });
    // Động năng tịnh tiến + động năng quay của quả cầu đặc (xoáy tính bằng tốc độ bề mặt).
    const energy = () =>
      sim.vx.reduce(
        (sum, vx, i) => sum + (vx * vx + sim.vy[i]! ** 2) / 2 + (sim.sx[i]! ** 2 + sim.sy[i]! ** 2 + sim.sz[i]! ** 2) / 5,
        0,
      );
    let last = energy();
    while (stepSimulation(sim)) {
      const now = energy();
      expect(now).toBeLessThanOrEqual(last + 1e-6);
      last = now;
    }
  });

  it('bật băng: đổi chiều, mất bớt tốc độ, không lọt ra ngoài', () => {
    const state = layout({ 0: [1500, 500] });
    const sim = createSimulation(state.balls, { angle: 0, power: 0.5 });
    let bounces = 0;
    let maxX = 0;
    let speedBefore = Math.abs(sim.vx[0]!);
    while (stepSimulation(sim)) {
      maxX = Math.max(maxX, sim.x[0]!);
      if (sim.events.some((event) => event.type === 'cushion')) {
        // Lần đầu chạm băng phải (đang đi sang phải) thì quay sang trái, lần sau ngược lại.
        expect(Math.sign(sim.vx[0]!)).toBe(bounces % 2 === 0 ? -1 : 1);
        expect(Math.abs(sim.vx[0]!)).toBeLessThan(speedBefore * 0.9);
        bounces++;
      }
      speedBefore = Math.abs(sim.vx[0]!);
    }
    expect(bounces).toBeGreaterThanOrEqual(1);
    expect(maxX).toBeLessThanOrEqual(TABLE_WIDTH - BALL_RADIUS + 1e-6);
    expect(sim.y[0]!).toBeCloseTo(500, 6);
  });

  it('bi trượt rồi chuyển sang lăn: xoáy ngang đuổi kịp vận tốc', () => {
    const sim = createSimulation(layout({ 0: [300, 500] }).balls, { angle: 0, power: 0.3 });
    expect(sim.sx[0]).toBe(0);
    const startSpeed = sim.vx[0]!;
    for (let i = 0; i < 120; i++) stepSimulation(sim);
    expect(sim.vx[0]!).toBeGreaterThan(0);
    expect(sim.sx[0]!).toBeCloseTo(sim.vx[0]!, 9);
    // Trượt xong còn 5/7 tốc độ ban đầu, sau đó chỉ giảm dần vì lăn.
    expect(sim.vx[0]!).toBeLessThan((startSpeed * 5) / 7);
  });

  it('cu-lê đưa bi cái đi tiếp, trô kéo bi cái lùi lại, đánh giữa bi thì đứng lại', () => {
    const state = layout({ 0: [700, 500], 1: [900, 500] });
    const cueAfter = (y: number) => simulateShot(state.balls, { angle: 0, power: 0.2, spin: { x: 0, y } }).balls[0]!;
    const follow = cueAfter(1);
    const stun = cueAfter(0);
    const draw = cueAfter(-1);
    expect(follow.x).toBeGreaterThan(1100);
    expect(stun.x).toBeGreaterThan(840);
    expect(stun.x).toBeLessThan(900);
    expect(draw.x).toBeLessThan(700);
    for (const cue of [follow, stun, draw]) expect(cue.y).toBeCloseTo(500, 3);
  });

  it('trô yếu dần theo quãng đường: bi mục tiêu ở xa thì bi cái không còn lùi được', () => {
    const cueAfter = (targetX: number) =>
      simulateShot(layout({ 0: [200, 500], 1: [targetX, 500] }).balls, { angle: 0, power: 0.3, spin: { x: 0, y: -0.6 } }).balls[0]!;
    expect(cueAfter(320).x).toBeLessThan(270);
    expect(cueAfter(1800).x).toBeGreaterThan(1750);
  });

  it('phê đổi hướng bi bật ra khỏi băng: phê phải lệch về bên phải người đánh', () => {
    const state = layout({ 0: [1500, 500] });
    // Đánh sang phải (hướng +x) thì bên phải người đánh là phía y tăng.
    const afterRail = (x: number) => {
      const sim = createSimulation(state.balls, { angle: 0, power: 0.4, spin: { x, y: 0 } });
      while (stepSimulation(sim)) if (sim.vx[0]! < 0) return { vy: sim.vy[0]!, sz: sim.sz[0]! };
      throw new Error('bi không bật lại');
    };
    expect(afterRail(0).vy).toBeCloseTo(0, 9);
    expect(afterRail(1).vy).toBeGreaterThan(100);
    expect(afterRail(-1).vy).toBeLessThan(-100);
    expect(afterRail(-1).vy).toBeCloseTo(-afterRail(1).vy, 6);
    // Băng ăn bớt phê.
    expect(Math.abs(afterRail(1).sz)).toBeLessThan(1.25 * 0.4 * 7400);
  });

  it('phê không làm lệch đường đi trước khi chạm băng, và điểm chạm ngoài hình tròn đơn vị được kéo về mép', () => {
    const state = layout({ 0: [300, 300], 1: [1100, 420], 2: [1500, 800] });
    const plain = simulateShot(state.balls, { angle: 0.15, power: 0.5 });
    const side = simulateShot(state.balls, { angle: 0.15, power: 0.5, spin: { x: 1, y: 0 } });
    expect(side.summary.firstHit).toBe(plain.summary.firstHit);
    const clamped = simulateShot(state.balls, { angle: 0.15, power: 0.5, spin: { x: 3, y: 4 } });
    expect(clamped.balls).toEqual(simulateShot(state.balls, { angle: 0.15, power: 0.5, spin: { x: 0.6, y: 0.8 } }).balls);
    expect(clampSpin({ x: 3, y: 4 })).toEqual({ x: 0.6, y: 0.8 });
    expect(clampSpin(undefined)).toEqual({ x: 0, y: 0 });
    expect(applyShot(state, { angle: 0, power: 0.5, spin: { x: Number.NaN, y: 0 } })).toEqual({ ok: false, error: 'INVALID_SHOT' });
  });

  it('đè bi (mát-xê): dựng cơ và chạm lệch phải thì bi cái đi cong sang phải, lệch trái thì cong sang trái', () => {
    const state = layout({ 0: [300, 500] });
    // Đánh theo hướng +x: bên phải người đánh là phía y tăng.
    const afterCurve = (x: number, elevation: number, ticks = 90) => {
      const sim = createSimulation(state.balls, { angle: 0, power: 0.5, spin: { x, y: 0 }, elevation });
      for (let i = 0; i < ticks; i++) stepSimulation(sim);
      return { y: sim.y[0]!, vy: sim.vy[0]!, vx: sim.vx[0]! };
    };
    const right = afterCurve(1, 60);
    expect(right.y).toBeGreaterThan(600);
    expect(right.vy).toBeGreaterThan(300);
    expect(right.vx).toBeGreaterThan(0);
    const left = afterCurve(-1, 60);
    expect(left.y).toBeCloseTo(1000 - right.y, 6);
    // Cơ nằm ngang thì phê không bẻ cong đường đi; dựng cơ mà đánh giữa bi cũng đi thẳng.
    expect(afterCurve(1, 0, 40).y).toBe(500); // 40 nhịp: chưa tới băng
    expect(afterCurve(0, 60).y).toBe(500);
    // Dựng cao hơn thì cong gắt hơn.
    expect(afterCurve(1, 70).vy / afterCurve(1, 70).vx).toBeGreaterThan(right.vy / right.vx);
  });

  it('đè bi vòng qua bi chắn để chạm bi nằm khuất phía sau; cơ nằm ngang thì không thể', () => {
    const state = layout({ 0: [300, 500], 1: [700, 500], 2: [1200, 500] });
    const reaches = (elevation: number) => {
      for (let angle = -0.3; angle < -0.1; angle += 0.01) {
        for (const power of [0.5, 0.7]) {
          const shot = { angle, power, spin: { x: 1, y: 0 }, elevation };
          if (simulateShot(state.balls, shot).summary.firstHit === 2) return true;
        }
      }
      return false;
    };
    expect(reaches(0)).toBe(false);
    expect([40, 55, 70].some(reaches)).toBe(true);
  });

  it('dựng cơ làm bi đi chậm hơn; góc dựng được giới hạn trong 0..75 độ', () => {
    const state = layout({ 0: [300, 500] });
    const level = simulateShot(state.balls, { angle: 0, power: 0.2 }).balls[0]!;
    const raised = simulateShot(state.balls, { angle: 0, power: 0.2, elevation: 60 }).balls[0]!;
    expect(raised.x).toBeLessThan(level.x - 100);
    expect(raised.y).toBe(500);
    expect(clampElevation(200)).toBe(75);
    expect(clampElevation(-5)).toBe(0);
    expect(clampElevation(undefined)).toBe(0);
    const capped = simulateShot(state.balls, { angle: 0, power: 0.2, spin: { x: 1, y: 0 }, elevation: 200 });
    expect(capped.balls).toEqual(simulateShot(state.balls, { angle: 0, power: 0.2, spin: { x: 1, y: 0 }, elevation: 75 }).balls);
    expect(applyShot(state, { angle: 0, power: 0.5, elevation: Number.NaN })).toEqual({ ok: false, error: 'INVALID_SHOT' });
  });

  it('đưa bi vào lỗ góc và lỗ giữa', () => {
    const corner = simulateShot(layout({ 0: [600, 600], 1: [300, 300] }).balls, { angle: UP_LEFT, power: 0.4 });
    expect(corner.summary.firstHit).toBe(1);
    expect(corner.summary.pocketed).toEqual([1]);
    expect(corner.balls[1]!.pocketed).toBe(true);
    const side = simulateShot(layout({ 0: [1000, 600], 1: [1000, 200] }).balls, { angle: -Math.PI / 2, power: 0.35 });
    expect(side.summary.pocketed).toEqual([1]);
  });

  it('bi lăn dọc băng đi qua miệng lỗ giữa mà không rơi; bi cái bắn thẳng vào lỗ thì rơi', () => {
    const alongRail = simulateShot(layout({ 0: [600, BALL_RADIUS] }).balls, { angle: 0, power: 0.15 });
    expect(alongRail.summary.pocketed).toEqual([]);
    expect(alongRail.balls[0]!.x).toBeGreaterThan(1100);
    const scratch = simulateShot(layout({ 0: [400, 400] }).balls, { angle: UP_LEFT, power: 0.4 });
    expect(scratch.summary.pocketed).toEqual([0]);
  });

  it('chỉ tính "chạm băng" sau lần chạm bi đầu tiên', () => {
    // Bi cái chạm băng trước rồi mới chạm bi 1 nhẹ: không có bi nào chạm băng sau đó.
    const state = layout({ 0: [1800, 500], 1: [1500, 500] });
    const off = simulateShot(state.balls, { angle: 0, power: 0.2 });
    expect(off.summary.firstHit).toBe(1);
    expect(off.summary.railAfterContact).toBe(false);
    const through = simulateShot(layout({ 0: [500, 500], 1: [900, 500] }).balls, { angle: 0, power: 0.5 });
    expect(through.summary.railAfterContact).toBe(true);
  });

  it('tất định: cùng thế bi và cùng lệnh đánh cho cùng kết quả', () => {
    const state = createGame({ rng: seededRng(5) });
    const shot = { angle: 0.013, power: 1 };
    expect(simulateShot(state.balls, shot)).toEqual(simulateShot(state.balls, shot));
  });

  it('cú phá hết lực làm tung tam giác bi và kết thúc trong thời gian hợp lý', () => {
    const state = createGame({ rng: seededRng(2) });
    const { balls, ticks } = simulateShot(state.balls, { angle: 0, power: 1 });
    const moved = balls.filter((ball, id) => id > 0 && (ball.pocketed || Math.hypot(ball.x - state.balls[id]!.x, ball.y - state.balls[id]!.y) > 60));
    expect(moved.length).toBeGreaterThanOrEqual(10);
    expect(ticks).toBeLessThan(120 * 15);
  });

  it('đánh ngẫu nhiên 300 cú: bi luôn trong bàn, không đè nhau, bi đã rơi không quay lại', () => {
    const rng = seededRng(11);
    let state = createGame({ rng });
    for (let i = 0; i < 300; i++) {
      const before = state;
      const outcome = applyShot(state, { angle: rng() * Math.PI * 2, power: 0.1 + rng() * 0.9 });
      if (!outcome.ok) throw new Error(outcome.error);
      state = outcome.state;
      assertInvariants(state);
      for (const ball of before.balls) {
        if (ball.pocketed) expect(state.balls[ball.id]!.pocketed).toBe(true);
      }
      if (state.result) state = createGame({ rng });
    }
  });
});

describe('đường ngắm và đặt bi cái', () => {
  it('firstContact trả về vị trí bi ma và hướng bi mục tiêu', () => {
    const state = layout({ 0: [500, 500], 1: [900, 500], 2: [900, 700] });
    const straight = firstContact(state.balls, 0);
    expect(straight).toMatchObject({ type: 'ball', id: 1 });
    if (straight.type !== 'ball') throw new Error('phải chạm bi');
    expect(straight.ghost.x).toBeCloseTo(850, 6);
    expect(straight.push.x).toBeCloseTo(1, 6);
    // Ngắm lệch nửa bi: vẫn chạm bi 1, bi 1 bị đẩy chếch đi.
    const cut = firstContact(state.balls, Math.atan2(-25, 400));
    expect(cut.type === 'ball' && cut.push.y).toBeGreaterThan(0.3);
    const wall = firstContact(state.balls, Math.PI);
    expect(wall.type).toBe('cushion');
    expect(wall.ghost.x).toBeCloseTo(BALL_RADIUS, 6);
    expect(wall.ghost.y).toBeCloseTo(500, 6);
    // Kết quả mô phỏng khớp với đường ngắm.
    expect(simulateShot(state.balls, { angle: 0, power: 0.3 }).summary.firstHit).toBe(1);
  });

  it('isCuePlacementValid: trong bàn, không đè bi, không trong lỗ, đúng vùng', () => {
    const { balls } = layout({ 1: [900, 500] });
    expect(isCuePlacementValid(balls, { x: 400, y: 300 }, 'anywhere')).toBe(true);
    expect(isCuePlacementValid(balls, { x: 400, y: 300 }, 'kitchen')).toBe(true);
    expect(isCuePlacementValid(balls, { x: 600, y: 300 }, 'kitchen')).toBe(false);
    expect(isCuePlacementValid(balls, { x: 930, y: 500 }, 'anywhere')).toBe(false);
    expect(isCuePlacementValid(balls, { x: 951, y: 500 }, 'anywhere')).toBe(true);
    expect(isCuePlacementValid(balls, { x: 10, y: 300 }, 'anywhere')).toBe(false);
    expect(isCuePlacementValid(balls, { x: 30, y: 30 }, 'anywhere')).toBe(false);
    expect(isCuePlacementValid(balls, { x: 1000, y: TABLE_HEIGHT - 20 }, 'anywhere')).toBe(false);
    expect(isCuePlacementValid(balls, { x: Number.NaN, y: 300 }, 'anywhere')).toBe(false);
  });
});
