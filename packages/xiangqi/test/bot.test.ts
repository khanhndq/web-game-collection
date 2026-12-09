import { describe, expect, it } from 'vitest';
import { chooseBotMove, forfeit, getLegalMoves, initializeGame, makeMove } from '../src';
import type { Difficulty, GameState, PieceType } from '../src';
import { mv, seededRng, setup } from './helpers';

const VALUE: Record<PieceType, number> = { K: 0, R: 9, C: 4.5, H: 4, A: 2, E: 2, P: 1 };

function material(state: GameState, side: 'red' | 'black'): number {
  let total = 0;
  for (const piece of state.board.flat()) if (piece?.side === side) total += VALUE[piece.type];
  return total;
}

function playMatch(red: Difficulty, black: Difficulty, seed: number, maxPly: number): GameState {
  const rng = seededRng(seed);
  let state = initializeGame();
  while (state.status === 'playing' && state.history.length < maxPly) {
    const difficulty = state.turn === 'red' ? red : black;
    const move = chooseBotMove(state, difficulty, { rng, maxDepth: 3, timeLimitMs: 10_000 })!;
    const outcome = makeMove(state, move);
    if (!outcome.ok) throw new Error(outcome.error);
    state = outcome.state;
  }
  return state;
}

describe('bot cờ tướng', () => {
  it('không chọn nước khi ván đã kết thúc; mọi mức đều trả về nước hợp lệ', () => {
    const state = initializeGame();
    for (const d of ['easy', 'medium', 'hard'] as const) {
      expect(chooseBotMove(forfeit(state, 'red', 'resignation'), d)).toBeNull();
      const move = chooseBotMove(state, d, { rng: seededRng(3), timeLimitMs: 200 })!;
      expect(getLegalMoves(state)).toContainEqual(move);
    }
  });

  it('chiếu bí trong một nước khi có thể', () => {
    const state = setup({ '4,0': 'k', '3,9': 'K', '0,1': 'R', '8,5': 'R' });
    for (const d of ['medium', 'hard'] as const) {
      const move = chooseBotMove(state, d, { rng: seededRng(1), timeLimitMs: 300 })!;
      const outcome = makeMove(state, move);
      expect(outcome.ok && outcome.state.result).toEqual({ winner: 'red', reason: 'checkmate' });
    }
  });

  it('ăn Xe treo, và không đi nước để mất Xe', () => {
    const hanging = setup({ '4,0': 'k', '4,9': 'K', '4,5': 'P', '0,9': 'R', '0,3': 'r', '8,0': 'c' });
    expect(chooseBotMove(hanging, 'medium', { rng: seededRng(1) })).toEqual(mv(0, 9, 0, 3));
    // Xe Đỏ đang bị Xe Đen có bảo vệ nhắm tới: mức vừa không được để mất trắng (đổi ngang giá thì được).
    const attacked = setup({ '4,0': 'k', '4,9': 'K', '4,5': 'P', '0,9': 'R', '0,3': 'r', '0,0': 'r' });
    const balance = (s: GameState) => material(s, 'red') - material(s, 'black');
    const move = chooseBotMove(attacked, 'medium', { rng: seededRng(1) })!;
    const after = makeMove(attacked, move);
    if (!after.ok) throw new Error(after.error);
    const reply = chooseBotMove(after.state, 'medium', { rng: seededRng(1) })!;
    const next = makeMove(after.state, reply);
    if (!next.ok) throw new Error(next.error);
    expect(balance(next.state)).toBeGreaterThanOrEqual(balance(attacked) - 1);
  });

  it('mức vừa hơn hẳn mức dễ', () => {
    let lead = 0;
    for (let seed = 1; seed <= 2; seed++) {
      const asRed = playMatch('medium', 'easy', seed, 120);
      const asBlack = playMatch('easy', 'medium', seed + 20, 120);
      const score = (s: GameState, side: 'red' | 'black') =>
        s.result?.winner === side ? 30 : material(s, side) - material(s, side === 'red' ? 'black' : 'red');
      lead += score(asRed, 'red') + score(asBlack, 'black');
    }
    expect(lead).toBeGreaterThan(30);
  }, 120_000);
});
