// Test nghiệm thu theo o-an-quan/luat-game.md mục 12 (ID Txx giữ nguyên theo tài liệu).
// T45, T46 thuộc về server (moveId / expectedVersion) nên chưa có ở đây.
// T42 (TURN_CYCLE) không dựng được: xem ghi chú đầu engine.ts; thay bằng phép thử "lượt nào cũng dừng".

import { describe, expect, it } from 'vitest';
import {
  applyMove,
  assertInvariants,
  calculateScores,
  canCapture,
  createGame,
  DEFAULT_RULES,
  forfeit,
  getLegalMoves,
  getPositionKey,
  isEmpty,
  isGapAllowed,
  nextPit,
  OanquanError,
  PLAYER_PITS,
  prepareTurn,
  replayGame,
  validateMove,
} from '../src';
import type { GameEvent, GameState, Move, MoveOutcome, Rules } from '../src';
import { fixture, seededRng, snapshotOf } from './helpers';

const EMPTY_QUAN = { dan: 0, quan: 0 } as const;

function ok(outcome: MoveOutcome): { state: GameState; events: GameEvent[] } {
  if (!outcome.ok) throw new Error(`Nước đi bị từ chối: ${outcome.error}`);
  return outcome;
}
const drops = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'DROP' ? [e.pit] : []));
const captures = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'CAPTURE' ? [e.pit] : []));
const pickups = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'PICKUP' ? [[e.pit, e.count]] : []));

describe('khởi tạo và xác thực nước đi', () => {
  it('T01 khởi tạo: 12 ô, 50 dân, 2 quan, 70 điểm', () => {
    const s = createGame();
    expect(s.pits).toHaveLength(12);
    expect(s.pits.reduce((sum, p) => sum + p.dan, 0)).toBe(50);
    expect(s.pits.reduce((sum, p) => sum + p.quan, 0)).toBe(2);
    expect(s.pits[0]).toEqual({ dan: 0, quan: 1 });
    expect(s.pits[6]).toEqual({ dan: 0, quan: 1 });
    expect(s.pits.reduce((sum, p) => sum + p.dan + p.quan * s.rules.quanValue, 0)).toBe(70);
    expect(s.phase).toBe('AWAIT_MOVE');
    expect(s.currentPlayer).toBe(0);
    expect(Object.values(s.repetitions)).toEqual([1]);
    assertInvariants(s);
  });

  it('createGame từ chối cấu hình sai', () => {
    expect(() => createGame({ ...DEFAULT_RULES, quanValue: 7 as 5 })).toThrow(OanquanError);
    expect(() => createGame({ ...DEFAULT_RULES, turnLimit: 0 })).toThrow(OanquanError);
    expect(createGame(DEFAULT_RULES, 1).currentPlayer).toBe(1);
  });

  it('T02 P1 đầu lượt có 10 lựa chọn', () => {
    const moves = getLegalMoves(createGame());
    expect(moves).toHaveLength(10);
    expect(new Set(moves.map((m) => m.pit))).toEqual(new Set(PLAYER_PITS[0]));
  });

  it('T03 chọn ô quan bị từ chối', () => {
    const s = createGame();
    expect(validateMove(s, 0, { pit: 0, dir: 1 })).toBe('NOT_YOUR_PIT');
    expect(validateMove(s, 0, { pit: 6, dir: -1 })).toBe('NOT_YOUR_PIT');
  });

  it('T04 P1 chọn ô của P2 bị từ chối; sai lượt bị từ chối', () => {
    const s = createGame();
    expect(validateMove(s, 0, { pit: 1, dir: 1 })).toBe('NOT_YOUR_PIT');
    expect(validateMove(s, 1, { pit: 1, dir: 1 })).toBe('NOT_YOUR_TURN');
  });

  it('T05 chọn ô rỗng bị từ chối', () => {
    const s = fixture({ 8: 5, 3: 5 });
    expect(validateMove(s, 0, { pit: 7, dir: 1 })).toBe('EMPTY_PIT');
    expect(getLegalMoves(s)).toEqual([
      { pit: 8, dir: 1 },
      { pit: 8, dir: -1 },
    ]);
  });

  it('T06 hướng 0, index 12 hoặc index lẻ bị từ chối và không đổi state', () => {
    const s = createGame();
    const before = snapshotOf(s);
    for (const move of [
      { pit: 7, dir: 0 },
      { pit: 12, dir: 1 },
      { pit: -1, dir: 1 },
      { pit: 7.5, dir: 1 },
    ]) {
      expect(applyMove(s, move as Move)).toEqual({ ok: false, error: 'INVALID_MOVE' });
    }
    expect(s).toEqual(before);
  });

  it('T07, T08 chỉ số vòng', () => {
    expect(nextPit(11, 1)).toBe(0);
    expect(nextPit(0, -1)).toBe(11);
    expect(nextPit(5, 1)).toBe(6);
  });
});

describe('rải quân', () => {
  it('T09 bốc 5 dân ô 7 theo chiều kim đồng hồ', () => {
    const { events } = ok(applyMove(createGame(), { pit: 7, dir: 1 }));
    expect(events[0]).toEqual({ type: 'PICKUP', pit: 7, count: 5 });
    expect(drops(events).slice(0, 5)).toEqual([8, 9, 10, 11, 0]);
  });

  it('T10 bốc 5 dân ô 7 ngược chiều kim đồng hồ', () => {
    const { events } = ok(applyMove(createGame(), { pit: 7, dir: -1 }));
    expect(drops(events).slice(0, 5)).toEqual([6, 5, 4, 3, 2]);
  });

  it('T11 bốc 13 dân: đi hết vòng, ô nguồn cũng nhận dân', () => {
    const { events } = ok(applyMove(fixture({ 7: 13 }), { pit: 7, dir: 1 }));
    expect(drops(events).slice(0, 13)).toEqual([8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('T12 rải qua ô quan: tăng dân, không đổi quan', () => {
    const { state } = ok(applyMove(fixture({ 11: 2, 2: 1 }), { pit: 11, dir: 1 }));
    expect(state.pits[0]).toEqual({ dan: 1, quan: 1 });
    expect(state.pits[1]!.dan).toBe(1);
  });

  it('T13 ô kế là ô dân có quân: bốc lên rải tiếp cùng chiều', () => {
    const { state, events } = ok(applyMove(fixture({ 7: 1, 9: 2, 3: 1 }), { pit: 7, dir: 1 }));
    expect(pickups(events)).toEqual([
      [7, 1],
      [9, 2],
    ]);
    expect(drops(events)).toEqual([8, 10, 11]);
    expect(state.pits[9]!.dan).toBe(0);
    expect(state.currentPlayer).toBe(1);
  });

  it('T14 ô kế là ô quan chứa dân: hết lượt, không bốc', () => {
    const start = fixture({ 0: { dan: 2, quan: 0 }, 10: 1, 1: 3, 3: 1 });
    const { state, events } = ok(applyMove(start, { pit: 10, dir: 1 }));
    expect(pickups(events)).toEqual([[10, 1]]);
    expect(captures(events)).toEqual([]);
    expect(state.pits[0]).toEqual({ dan: 2, quan: 0 });
    expect(state.pits[1]!.dan).toBe(3);
    expect(state.currentPlayer).toBe(1);
  });

  it('T15 ô kế là ô quan chỉ chứa quan: hết lượt, không bốc', () => {
    const { state, events } = ok(applyMove(fixture({ 10: 1, 1: 3 }), { pit: 10, dir: 1 }));
    expect(captures(events)).toEqual([]);
    expect(state.pits[0]).toEqual({ dan: 0, quan: 1 });
    expect(state.capturedDan).toEqual([10, 10]);
  });
});

describe('ăn quân', () => {
  it('T16, T23 ô kế rỗng, ô sau có 4 dân (bên mình): ăn 4 dân', () => {
    const { state, events } = ok(applyMove(fixture({ 7: 1, 10: 4, 11: 1, 3: 1 }), { pit: 7, dir: 1 }));
    expect(events).toContainEqual({ type: 'CAPTURE', pit: 10, player: 0, dan: 4, quan: 0 });
    expect(state.capturedDan).toEqual([14, 10]);
    expect(state.pits[10]!.dan).toBe(0);
  });

  it('T17 ô sau có 1 quan và 3 dân: ăn cả hai khi tắt quan non', () => {
    const start = fixture({ 9: 1, 0: { dan: 3, quan: 1 }, 1: 1 });
    const { state, events } = ok(applyMove(start, { pit: 9, dir: 1 }));
    expect(events).toContainEqual({ type: 'CAPTURE', pit: 0, player: 0, dan: 3, quan: 1 });
    expect(state.capturedDan[0]).toBe(13);
    expect(state.capturedQuan).toEqual([1, 0]);
    expect(isEmpty(state.pits[0]!)).toBe(true);
    expect(state.phase).toBe('AWAIT_MOVE');
  });

  it('T18 hai ô kế đều rỗng: hết lượt', () => {
    const { state, events } = ok(applyMove(fixture({ 7: 1, 3: 1 }), { pit: 7, dir: 1 }));
    expect(captures(events)).toEqual([]);
    expect(state.capturedDan).toEqual([10, 10]);
    expect(state.currentPlayer).toBe(1);
  });

  it('T19 ô quan rỗng làm ô cách: ăn ô sau', () => {
    const start = fixture({ 0: EMPTY_QUAN, 10: 1, 1: 3, 2: 1 });
    const { state, events } = ok(applyMove(start, { pit: 10, dir: 1 }));
    expect(captures(events)).toEqual([1]);
    expect(state.capturedDan[0]).toBe(13);
  });

  it('T20 như T19 nhưng tắt allowEmptyQuanAsGap: hết lượt', () => {
    const start = fixture({ 0: EMPTY_QUAN, 10: 1, 1: 3, 2: 1 }, { rules: { allowEmptyQuanAsGap: false } });
    expect(isGapAllowed(0, start)).toBe(false);
    const { state, events } = ok(applyMove(start, { pit: 10, dir: 1 }));
    expect(captures(events)).toEqual([]);
    expect(state.pits[1]!.dan).toBe(3);
  });

  it('T21, T24 hai cặp rỗng–có quân liên tiếp (bên đối phương): ăn cả hai', () => {
    const { state, events } = ok(applyMove(fixture({ 11: 1, 2: 2, 4: 3, 5: 1 }), { pit: 11, dir: 1 }));
    expect(captures(events)).toEqual([2, 4]);
    expect(state.capturedDan).toEqual([15, 10]);
    expect(state.pits[5]!.dan).toBe(1);
    expect(pickups(events)).toHaveLength(1);
  });

  it('T22 sau khi ăn, ô kế có dân: dừng, không bốc lại', () => {
    const { state, events } = ok(applyMove(fixture({ 7: 1, 10: 4, 11: 2, 3: 1 }), { pit: 7, dir: 1 }));
    expect(captures(events)).toEqual([10]);
    expect(pickups(events)).toEqual([[7, 1]]);
    expect(state.pits[11]!.dan).toBe(2);
  });

  it('T25 quan non: quan + 4 dân, ngưỡng 5 thì không ăn', () => {
    const start = fixture({ 9: 1, 0: { dan: 4, quan: 1 }, 1: 1 }, { rules: { protectYoungQuan: true } });
    expect(canCapture(0, start)).toBe(false);
    const { state, events } = ok(applyMove(start, { pit: 9, dir: 1 }));
    expect(captures(events)).toEqual([]);
    expect(state.pits[0]).toEqual({ dan: 4, quan: 1 });
    expect(state.capturedQuan).toEqual([0, 0]);
  });

  it('T26 quan non: quan + 5 dân, ngưỡng 5 thì ăn toàn bộ', () => {
    const start = fixture({ 9: 1, 0: { dan: 5, quan: 1 }, 1: 1 }, { rules: { protectYoungQuan: true } });
    const { state } = ok(applyMove(start, { pit: 9, dir: 1 }));
    expect(state.capturedDan[0]).toBe(15);
    expect(state.capturedQuan).toEqual([1, 0]);
  });

  it('quan non: ngưỡng 3 thì quan + 3 dân bị ăn', () => {
    const rules = { protectYoungQuan: true, minDanForQuan: 3 } as const;
    const start = fixture({ 9: 1, 0: { dan: 3, quan: 1 }, 1: 1 }, { rules });
    expect(ok(applyMove(start, { pit: 9, dir: 1 })).state.capturedQuan).toEqual([1, 0]);
  });

  it('T27 ô quan hết quan, còn 1 dân: vẫn bị ăn dù bật quan non', () => {
    const start = fixture({ 9: 1, 0: { dan: 1, quan: 0 }, 1: 1 }, { rules: { protectYoungQuan: true } });
    const { state, events } = ok(applyMove(start, { pit: 9, dir: 1 }));
    expect(captures(events)).toEqual([0]);
    expect(state.capturedDan[0]).toBe(11);
  });

  it('T28 ô quan còn quan, không dân: không phải ô rỗng', () => {
    const start = fixture({ 10: 1, 1: 3 });
    expect(isEmpty(start.pits[0]!)).toBe(false);
    expect(isGapAllowed(0, start)).toBe(false);
    expect(captures(ok(applyMove(start, { pit: 10, dir: 1 })).events)).toEqual([]);
  });
});

describe('xuất quân và vay dân', () => {
  it('T29 5 ô mình rỗng, kho có 7 dân: rải 5, kho còn 2, không đổi lượt', () => {
    const { state, events } = prepareTurn(fixture({ 3: 5 }, { capturedDan: [7, 10] }));
    expect(PLAYER_PITS[0].map((i) => state.pits[i]!.dan)).toEqual([1, 1, 1, 1, 1]);
    expect(state.capturedDan).toEqual([2, 10]);
    expect(state.debt).toEqual([0, 0]);
    expect(state.currentPlayer).toBe(0);
    expect(state.phase).toBe('AWAIT_MOVE');
    expect(events).toEqual([{ type: 'REFILL', player: 0, own: 5, borrowed: 0 }]);
  });

  it('T30 kho mình 3, kho đối thủ 8: vay 2, nợ tăng 2, kho đối thủ còn 6', () => {
    const { state, events } = prepareTurn(fixture({ 3: 5 }, { capturedDan: [3, 8] }));
    expect(state.capturedDan).toEqual([0, 6]);
    expect(state.debt).toEqual([2, 0]);
    expect(events).toContainEqual({ type: 'LOAN', from: 1, to: 0, amount: 2 });
    // Điểm ròng không đổi vì vay: P1 = 0 - 2, P2 = 6 + 2.
    expect(calculateScores(state)).toEqual([-2, 8]);
  });

  it('T31 kho mình 0, đối thủ đủ 5: vay 5, không tạo thêm dân', () => {
    const start = fixture({ 3: 5 }, { capturedDan: [0, 5] });
    const total = (s: GameState) => s.pits.reduce((sum, p) => sum + p.dan, 0) + s.capturedDan[0] + s.capturedDan[1];
    const { state } = prepareTurn(start);
    expect(state.capturedDan).toEqual([0, 0]);
    expect(state.debt).toEqual([5, 0]);
    expect(total(state)).toBe(total(start));
  });

  it('T32 hai kho cộng lại chỉ 4: REFILL_IMPOSSIBLE, không rải một phần', () => {
    const { state, events } = prepareTurn(fixture({ 3: 5 }, { capturedDan: [1, 3] }));
    expect(state.phase).toBe('FINISHED');
    expect(state.result).toMatchObject({ reason: 'REFILL_IMPOSSIBLE', settled: true, winner: 1, scores: [1, 8] });
    expect(events.some((e) => e.type === 'REFILL')).toBe(false);
    expect(state.pits.every((p) => p.dan === 0)).toBe(true);
    expect(state.capturedDan).toEqual([1, 8]);
  });

  it('xuất quân của người kế tiếp diễn ra ngay sau lượt trước, và T47 snapshot cũ không bị sửa', () => {
    const start = fixture({ 7: 1 }, { capturedDan: [8, 3] });
    const snapshot = snapshotOf(start);
    const { state, events } = ok(applyMove(start, { pit: 7, dir: 1 }));
    expect(state.currentPlayer).toBe(1);
    expect(PLAYER_PITS[1].map((i) => state.pits[i]!.dan)).toEqual([1, 1, 1, 1, 1]);
    expect(state.capturedDan).toEqual([6, 0]);
    expect(state.debt).toEqual([0, 2]);
    expect(events.map((e) => e.type)).toEqual(['PICKUP', 'DROP', 'TURN_END', 'REFILL', 'LOAN']);
    // Hoàn tác = quay về snapshot trước: kho, nợ, lượt và bảng đếm lặp còn nguyên.
    expect(start).toEqual(snapshot);
  });
});

describe('kết thúc và tính điểm', () => {
  it('T33 còn 1 ô quan có quân: chưa kết thúc', () => {
    expect(prepareTurn(fixture({ 0: EMPTY_QUAN, 7: 1, 3: 1 })).state.phase).toBe('AWAIT_MOVE');
  });

  it('T34 hai quan lớn đã bị ăn nhưng ô quan còn dân: chưa kết thúc', () => {
    const start = fixture({ 0: EMPTY_QUAN, 6: { dan: 2, quan: 0 }, 7: 1, 3: 1 }, { capturedQuan: [1, 1] });
    expect(prepareTurn(start).state.phase).toBe('AWAIT_MOVE');
  });

  it('T35 hai ô quan hoàn toàn rỗng: thu dân đúng bên, không xuất quân nữa', () => {
    const start = fixture({ 0: EMPTY_QUAN, 6: EMPTY_QUAN, 2: 4 }, { capturedQuan: [1, 1] });
    const { state, events } = prepareTurn(start);
    expect(state.result).toMatchObject({ reason: 'BOTH_QUAN_EMPTY', settled: true, winner: 1, scores: [20, 24] });
    expect(state.capturedDan).toEqual([10, 14]);
    expect(events.map((e) => e.type)).toEqual(['SETTLE', 'GAME_END']);
    expect(state.pits.every(isEmpty)).toBe(true);
  });

  it('T35 ăn hết quan giữa lượt: kết thúc ngay, không đổi lượt', () => {
    const start = fixture(
      { 6: EMPTY_QUAN, 9: 1, 0: { dan: 2, quan: 1 }, 3: 4, 8: 2 },
      { capturedQuan: [0, 1] },
    );
    const { state, events } = ok(applyMove(start, { pit: 9, dir: 1 }));
    expect(events).toContainEqual({ type: 'SETTLE', collected: [3, 4] });
    expect(state.capturedDan).toEqual([15, 14]);
    expect(state.capturedQuan).toEqual([1, 1]);
    expect(state.result).toMatchObject({ winner: 0, reason: 'BOTH_QUAN_EMPTY', scores: [25, 24] });
    expect(state.turnNumber).toBe(1);
    expect(events.some((e) => e.type === 'TURN_END')).toBe(false);
  });

  it('T36 điểm có nợ: 24 dân + 1 quan nợ 2, 26 dân + 1 quan → 32–38', () => {
    const s = fixture({}, { capturedDan: [24, 26], capturedQuan: [1, 1], debt: [2, 0] });
    expect(calculateScores(s)).toEqual([32, 38]);
  });

  it('T37 mỗi bên 25 dân + 1 quan: hòa 35–35', () => {
    const start = fixture({ 0: EMPTY_QUAN, 6: EMPTY_QUAN }, { capturedDan: [25, 25], capturedQuan: [1, 1] });
    expect(prepareTurn(start).state.result).toMatchObject({ winner: 'DRAW', scores: [35, 35], settled: true });
  });

  it('T38 quan quy đổi 5: tổng điểm cuối 60', () => {
    const start = fixture(
      { 0: EMPTY_QUAN, 6: EMPTY_QUAN },
      { capturedDan: [25, 25], capturedQuan: [2, 0], rules: { quanValue: 5 } },
    );
    const { state } = prepareTurn(start);
    expect(state.result!.scores).toEqual([35, 25]);
    assertInvariants(state);
  });

  it('T39 lặp trạng thái lần thứ 3: hòa kỹ thuật nếu bật', () => {
    const base = fixture({ 7: 1, 3: 1 });
    const repetitions = { [getPositionKey(base)]: 2 };
    const { state } = prepareTurn({ ...base, repetitions });
    expect(state.result).toMatchObject({ winner: 'DRAW', reason: 'THREEFOLD_REPEAT', settled: false });
    expect(state.pits[7]!.dan).toBe(1); // hòa kỹ thuật không thu quân
    const off = prepareTurn({ ...fixture({ 7: 1, 3: 1 }, { rules: { repetitionLimit: null } }), repetitions });
    expect(off.state.phase).toBe('AWAIT_MOVE');
  });

  it('T40, T41 position key phân biệt người đi và nợ', () => {
    const a = fixture({ 7: 1, 3: 1 });
    expect(getPositionKey(a)).not.toBe(getPositionKey(fixture({ 7: 1, 3: 1 }, { currentPlayer: 1 })));
    expect(getPositionKey(a)).not.toBe(getPositionKey(fixture({ 7: 1, 3: 1 }, { debt: [1, 0] })));
    expect(getPositionKey(a)).toBe(getPositionKey(fixture({ 7: 1, 3: 1 }, { turnNumber: 9 })));
    // Ô quan còn quan khác ô quan chỉ có dân.
    expect(getPositionKey(a)).not.toBe(getPositionKey(fixture({ 0: EMPTY_QUAN, 7: 1, 3: 1 })));
  });

  it('T43 hết giới hạn lượt: hòa kỹ thuật, nhưng kết thúc tự nhiên được ưu tiên', () => {
    const limit = { turnNumber: 499 };
    const quiet = ok(applyMove(fixture({ 7: 1, 3: 1 }, limit), { pit: 7, dir: 1 }));
    expect(quiet.state.result).toMatchObject({ winner: 'DRAW', reason: 'TURN_LIMIT', settled: false });

    const natural = fixture(
      { 6: EMPTY_QUAN, 9: 1, 0: { dan: 2, quan: 1 }, 3: 4 },
      { ...limit, capturedQuan: [0, 1] },
    );
    expect(ok(applyMove(natural, { pit: 9, dir: 1 })).state.result).toMatchObject({
      reason: 'BOTH_QUAN_EMPTY',
      settled: true,
    });
  });

  it('T44 gửi nước đi sau khi kết thúc: từ chối, không đổi state', () => {
    const finished = ok(forfeit(createGame(), 0, 'RESIGN')).state;
    expect(finished.result).toMatchObject({ winner: 1, reason: 'RESIGN', settled: false });
    const before = snapshotOf(finished);
    expect(applyMove(finished, { pit: 7, dir: 1 })).toEqual({ ok: false, error: 'GAME_FINISHED' });
    expect(forfeit(finished, 1, 'TIMEOUT')).toEqual({ ok: false, error: 'GAME_FINISHED' });
    expect(getLegalMoves(finished)).toEqual([]);
    expect(finished).toEqual(before);
  });
});

describe('ván ngẫu nhiên', () => {
  const VARIANTS: Rules[] = [
    DEFAULT_RULES,
    { ...DEFAULT_RULES, quanValue: 5 },
    { ...DEFAULT_RULES, protectYoungQuan: true },
    { ...DEFAULT_RULES, protectYoungQuan: true, minDanForQuan: 3, allowEmptyQuanAsGap: false },
    { ...DEFAULT_RULES, repetitionLimit: null, turnLimit: 200 },
  ];

  function playRandom(rules: Rules, seed: number) {
    const rng = seededRng(seed);
    let state = createGame(rules, seed % 2 === 0 ? 0 : 1);
    const moves: Move[] = [];
    const events: GameEvent[] = [];
    while (state.phase === 'AWAIT_MOVE') {
      const legal = getLegalMoves(state);
      expect(legal.length).toBeGreaterThan(0);
      const move = legal[Math.floor(rng() * legal.length)]!;
      const outcome = ok(applyMove(state, move));
      // Một lượt luôn dừng sau hữu hạn bước (thay cho T42).
      expect(outcome.events.length).toBeLessThan(2000);
      state = outcome.state;
      assertInvariants(state);
      moves.push(move);
      events.push(...outcome.events);
    }
    return { state, moves, events, firstPlayer: (seed % 2 === 0 ? 0 : 1) as 0 | 1 };
  }

  it('T50 300 ván ngẫu nhiên: bảo toàn quân và điểm, ván nào cũng kết thúc', () => {
    const reasons = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const rules = VARIANTS[seed % VARIANTS.length]!;
      const { state } = playRandom(rules, seed);
      const result = state.result!;
      reasons.add(result.reason);
      if (rules.turnLimit !== null) expect(state.turnNumber).toBeLessThanOrEqual(rules.turnLimit);
      if (result.settled) {
        expect(state.pits.every((p) => p.dan === 0)).toBe(true);
        const onBoardQuan = state.pits.reduce((sum, p) => sum + p.quan, 0) * rules.quanValue;
        expect(result.scores[0] + result.scores[1] + onBoardQuan).toBe(50 + 2 * rules.quanValue);
        if (result.reason === 'BOTH_QUAN_EMPTY') expect(onBoardQuan).toBe(0);
      }
    }
    expect(reasons.has('BOTH_QUAN_EMPTY')).toBe(true);
  });

  it('T48 replay cùng luật và nước đi: state và event giống hệt', () => {
    for (const seed of [3, 14, 27]) {
      const played = playRandom(DEFAULT_RULES, seed);
      const replayed = replayGame(DEFAULT_RULES, played.firstPlayer, played.moves);
      expect(replayed.state).toEqual(played.state);
      expect(replayed.events).toEqual(played.events);
    }
    expect(() => replayGame(DEFAULT_RULES, 0, [{ pit: 1, dir: 1 }])).toThrow(OanquanError);
  });
});
