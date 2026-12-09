import { describe, expect, it } from 'vitest';
import { applyShot, assertInvariants, chooseBotMove, createGame, forfeit, HEAD_STRING_X, isCuePlacementValid, placeCueBall } from '../src';
import type { BotMove, Difficulty, GameState } from '../src';
import { layout, seededRng } from './helpers';

function play(state: GameState, move: BotMove): GameState {
  if (move.place) {
    const placed = placeCueBall(state, move.place);
    if (!placed.ok) throw new Error(`Đặt bi sai: ${placed.error}`);
    state = placed.state;
  }
  const outcome = applyShot(state, move.shot);
  if (!outcome.ok) throw new Error(`Cú đánh sai: ${outcome.error}`);
  return outcome.state;
}

function playGame(levels: [Difficulty, Difficulty], seed: number): GameState {
  const rng = seededRng(seed);
  let state = createGame({ rng, breaker: seed % 2 === 0 ? 0 : 1 });
  for (let shots = 0; !state.result && shots < 400; shots++) {
    state = play(state, chooseBotMove(state, levels[state.turn], { rng })!);
    assertInvariants(state);
  }
  return state;
}

describe('bot bi-a', () => {
  it('không đánh khi ván đã kết thúc; cú phá đặt bi sau vạch đầu bàn và chạm tam giác bi', () => {
    const start = createGame({ rng: seededRng(4) });
    expect(chooseBotMove(forfeit(start, 0, 'resignation'), 'hard')).toBeNull();
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const move = chooseBotMove(start, level, { rng: seededRng(9) })!;
      expect(move.place!.x).toBeLessThanOrEqual(HEAD_STRING_X);
      expect(isCuePlacementValid(start.balls, move.place!, 'kitchen')).toBe(true);
      const next = play(start, move);
      expect(next.lastShot!.firstHit).not.toBeNull();
      expect(next.lastShot!.foul).toBeNull();
    }
  });

  it('đưa được một bi thẳng lỗ', () => {
    const state = layout({ 0: [700, 650], 1: [300, 300], 9: [1500, 300] }, { groups: ['solids', 'stripes'] });
    const potted = (level: Difficulty) => {
      let count = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const next = play(state, chooseBotMove(state, level, { rng: seededRng(seed) })!);
        expect(next.lastShot!.foul).toBeNull();
        if (next.balls[1]!.pocketed) count++;
      }
      return count;
    };
    // Sai số ngắm tăng dần theo mức: khó gần như không trượt, dễ trượt nhiều hơn.
    const [easy, medium, hard] = [potted('easy'), potted('medium'), potted('hard')];
    expect(hard).toBe(20);
    expect(medium).toBeGreaterThanOrEqual(14);
    expect(easy).toBeLessThanOrEqual(medium);
  });

  it('được đặt bi thì dời bi cái tới chỗ đánh thẳng', () => {
    // Bi cái đang bị bi 9 và 10 chắn hết đường tới bi 1.
    const state = layout(
      { 0: [1700, 500], 1: [300, 300], 9: [1620, 470], 10: [1620, 530], 11: [1640, 420] },
      { groups: ['solids', 'stripes'], ballInHand: 'anywhere' },
    );
    const move = chooseBotMove(state, 'hard', { rng: seededRng(2) })!;
    expect(move.place).toBeDefined();
    const next = play(state, move);
    expect(next.lastShot).toMatchObject({ foul: null, continues: true });
  });

  it('không có cú vào lỗ thì vẫn tìm cú hợp lệ, không phạm lỗi', () => {
    // Bi 1 nằm sát băng giữa hai lỗ, không có đường vào lỗ nào.
    const state = layout({ 0: [500, 500], 1: [1500, 26], 9: [1000, 500] }, { groups: ['solids', 'stripes'] });
    const next = play(state, chooseBotMove(state, 'medium', { rng: seededRng(3) })!);
    expect(next.lastShot!.foul).toBeNull();
    expect(next.result).toBeNull();
  });

  it('không đánh bi số 8 vào lỗ khi chưa hết bi nhóm mình', () => {
    // Bi 8 nằm ngay miệng lỗ, bi 1 đứng sau nó trên cùng đường: cú dễ nhất sẽ làm rơi bi 8.
    const state = layout({ 0: [700, 700], 8: [80, 80], 1: [200, 200], 9: [1500, 300] }, { groups: ['solids', 'stripes'] });
    for (const level of ['medium', 'hard'] as const) {
      const next = play(state, chooseBotMove(state, level, { rng: seededRng(1) })!);
      expect(next.result).toBeNull();
    }
  });

  it('mức khó thắng mức dễ trong phần lớn các ván', () => {
    let wins = 0;
    const games = 6;
    for (let seed = 1; seed <= games; seed++) {
      const hardSeat = seed % 2 === 0 ? 0 : 1;
      const levels: [Difficulty, Difficulty] = hardSeat === 0 ? ['hard', 'easy'] : ['easy', 'hard'];
      const final = playGame(levels, seed * 7);
      expect(final.result).not.toBeNull();
      if (final.result!.winner === hardSeat) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(5);
  }, 120_000);
});
