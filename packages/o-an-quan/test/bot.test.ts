import { describe, expect, it } from 'vitest';
import { applyMove, chooseBotMove, createGame, forfeit, getLegalMoves, simulateMove, validateMove } from '../src';
import type { Difficulty, GameState } from '../src';
import { fixture, seededRng } from './helpers';

function playMatch(first: Difficulty, second: Difficulty, seed: number): GameState {
  const rng = seededRng(seed);
  let state = createGame();
  while (state.phase === 'AWAIT_MOVE') {
    const difficulty = state.currentPlayer === 0 ? first : second;
    const move = chooseBotMove(state, difficulty, { rng, maxDepth: 4, timeLimitMs: 10_000 })!;
    expect(validateMove(state, state.currentPlayer, move)).toBeNull();
    const outcome = applyMove(state, move);
    if (!outcome.ok) throw new Error(outcome.error);
    state = outcome.state;
  }
  return state;
}

describe('bot ô ăn quan', () => {
  it('T49 không chọn nước khi ván đã kết thúc', () => {
    const outcome = forfeit(createGame(), 0, 'RESIGN');
    if (!outcome.ok) throw new Error(outcome.error);
    for (const d of ['easy', 'medium', 'hard'] as const) expect(chooseBotMove(outcome.state, d)).toBeNull();
  });

  it('mọi mức đều trả về nước hợp lệ, mức dễ tái lập được theo seed', () => {
    const state = createGame();
    for (const d of ['easy', 'medium', 'hard'] as const) {
      const move = chooseBotMove(state, d, { rng: seededRng(5), timeLimitMs: 200 })!;
      expect(getLegalMoves(state)).toContainEqual(move);
    }
    expect(chooseBotMove(state, 'easy', { rng: seededRng(9) })).toEqual(
      chooseBotMove(state, 'easy', { rng: seededRng(9) }),
    );
  });

  it('mức vừa ăn quan khi có cơ hội', () => {
    const state = fixture({ 9: 1, 0: { dan: 5, quan: 1 }, 1: 1, 7: 1, 3: 2, 4: 1 });
    const move = chooseBotMove(state, 'medium', { rng: seededRng(1) })!;
    expect(simulateMove(state, move).capturedQuan[0]).toBe(1);
  });

  it('simulateMove cho cùng kết quả bàn cờ với applyMove', () => {
    let state = createGame();
    const rng = seededRng(11);
    for (let i = 0; i < 40 && state.phase === 'AWAIT_MOVE'; i++) {
      const legal = getLegalMoves(state);
      const move = legal[Math.floor(rng() * legal.length)]!;
      const outcome = applyMove(state, move);
      if (!outcome.ok) throw new Error(outcome.error);
      const { repetitions: _a, version: _b, result: fullResult, ...full } = outcome.state;
      const { repetitions: _c, version: _d, result: simResult, ...sim } = simulateMove(state, move);
      // Bản mô phỏng không đếm lặp thế cờ nên chỉ so khi ván không kết thúc vì lặp.
      if (fullResult?.reason !== 'THREEFOLD_REPEAT') {
        expect(sim).toEqual(full);
        expect(simResult).toEqual(fullResult);
      }
      state = outcome.state;
    }
  });

  it('mức khó thắng mức dễ, mức vừa thắng mức dễ', () => {
    for (const strong of ['hard', 'medium'] as const) {
      let margin = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const asFirst = playMatch(strong, 'easy', seed).result!;
        const asSecond = playMatch('easy', strong, seed + 100).result!;
        margin += asFirst.scores[0] - asFirst.scores[1];
        margin += asSecond.scores[1] - asSecond.scores[0];
      }
      expect(margin).toBeGreaterThan(60);
    }
  }, 60_000);
});
