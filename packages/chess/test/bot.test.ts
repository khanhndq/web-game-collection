import { describe, expect, it } from 'vitest';
import { chooseBotMove, evaluate, forfeit, getLegalMoves, initializeGame, makeMove, parseFen } from '../src';
import type { Difficulty, GameState } from '../src';
import { mv, seededRng } from './helpers';

function playMatch(white: Difficulty, black: Difficulty, seed: number, maxPly: number): GameState {
  const rng = seededRng(seed);
  let state = initializeGame();
  while (!state.result && state.history.length < maxPly) {
    const difficulty = state.turn === 'white' ? white : black;
    const move = chooseBotMove(state, difficulty, { rng, maxDepth: 3, timeLimitMs: 10_000 })!;
    const outcome = makeMove(state, move);
    if (!outcome.ok) throw new Error(outcome.error);
    state = outcome.state;
  }
  return state;
}

describe('bot cờ vua', () => {
  it('không chọn nước khi ván đã kết thúc; mọi mức đều trả về nước hợp lệ', () => {
    const state = initializeGame();
    for (const d of ['easy', 'medium', 'hard'] as const) {
      expect(chooseBotMove(forfeit(state, 'white', 'resignation'), d)).toBeNull();
      const move = chooseBotMove(state, d, { rng: seededRng(3), timeLimitMs: 200 })!;
      expect(getLegalMoves(state)).toContainEqual(move);
    }
  });

  it('chiếu hết trong một nước', () => {
    const state = parseFen('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1');
    for (const d of ['medium', 'hard'] as const) {
      const move = chooseBotMove(state, d, { rng: seededRng(1), timeLimitMs: 300 })!;
      expect(move).toMatchObject(mv('a1a8'));
    }
  });

  it('ăn Hậu treo; phong Hậu khi tới hàng cuối', () => {
    const hanging = parseFen('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
    expect(chooseBotMove(hanging, 'medium', { rng: seededRng(1) })).toMatchObject(mv('d1d5'));
    const promote = parseFen('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1');
    expect(chooseBotMove(promote, 'medium', { rng: seededRng(1) })).toMatchObject(mv('e7e8q'));
  });

  it('không tự làm hòa do hết nước đi khi đang thắng', () => {
    // Trắng hơn Hậu; Qf7 hoặc Qg6 sẽ làm Đen hết nước đi (hòa).
    const state = parseFen('7k/8/5K2/6Q1/8/8/8/8 w - - 0 1');
    const move = chooseBotMove(state, 'hard', { rng: seededRng(1), timeLimitMs: 500 })!;
    const outcome = makeMove(state, move);
    expect(outcome.ok && outcome.state.result?.reason).not.toBe('stalemate');
  });

  it('mức vừa hơn hẳn mức dễ', () => {
    let lead = 0;
    for (let seed = 1; seed <= 2; seed++) {
      const asWhite = playMatch('medium', 'easy', seed, 100);
      const asBlack = playMatch('easy', 'medium', seed + 20, 100);
      const score = (s: GameState, side: 'white' | 'black') =>
        s.result?.winner === side ? 3000 : s.result?.winner ? -3000 : evaluate(s.board, side);
      lead += score(asWhite, 'white') + score(asBlack, 'black');
    }
    expect(lead).toBeGreaterThan(2000);
  }, 180_000);
});
