import { describe, expect, it } from 'vitest';
import { applyMove, chooseBotMove, forfeit, getAllLegalMoves, initializeGame } from '../src';
import type { Difficulty, GameState } from '../src';
import { fixture, seededRng, sq } from './helpers';

function playMatch(red: Difficulty, blue: Difficulty, seed: number): GameState {
  const rng = seededRng(seed);
  let state = initializeGame();
  while (!state.result) {
    const difficulty = state.turn === 'red' ? red : blue;
    const move = chooseBotMove(state, difficulty, { rng, maxDepth: 4, timeLimitMs: 10_000 })!;
    const outcome = applyMove(state, move);
    if (!outcome.ok) throw new Error(outcome.error);
    state = outcome.state;
  }
  return state;
}

describe('bot cờ thú', () => {
  it('không chọn nước khi ván đã kết thúc; mọi mức đều trả về nước hợp lệ', () => {
    const state = initializeGame();
    for (const d of ['easy', 'medium', 'hard'] as const) {
      expect(chooseBotMove(forfeit(state, 'red', 'resignation'), d)).toBeNull();
      const move = chooseBotMove(state, d, { rng: seededRng(3), timeLimitMs: 150 })!;
      expect(getAllLegalMoves(state)).toContainEqual(move);
    }
  });

  it('vào hang khi có thể, ở mọi mức', () => {
    const state = fixture({ d8: 'red cat', a3: 'red dog', a4: 'blue wolf', g9: 'blue lion' });
    for (const d of ['easy', 'medium', 'hard'] as const) {
      expect(chooseBotMove(state, d, { rng: seededRng(2), timeLimitMs: 150 })!.to).toEqual(sq('d9'));
    }
  });

  it('mức vừa ăn quân treo và không để mất quân vô ích', () => {
    const hanging = fixture({ a3: 'red dog', a4: 'blue wolf', g9: 'blue lion', g1: 'red lion' });
    expect(chooseBotMove(hanging, 'medium', { rng: seededRng(1) })!.to).toEqual(sq('a4'));
    // Hổ Đỏ bị Sư tử Xanh đe dọa: không đứng yên chịu ăn.
    const threatened = fixture({ a3: 'red tiger', a4: 'blue lion', g1: 'red cat', g9: 'blue cat' });
    const move = chooseBotMove(threatened, 'medium', { rng: seededRng(1) })!;
    expect(move.from).toEqual(sq('a3'));
  });

  it('mức mạnh hơn thắng mức yếu hơn', () => {
    let points = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const asRed = playMatch('medium', 'easy', seed).result!;
      const asBlue = playMatch('easy', 'medium', seed + 50).result!;
      points += asRed.winner === 'red' ? 1 : asRed.winner === null ? 0.5 : 0;
      points += asBlue.winner === 'blue' ? 1 : asBlue.winner === null ? 0.5 : 0;
    }
    expect(points).toBeGreaterThanOrEqual(4.5);
  }, 60_000);
});
