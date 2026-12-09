import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, chooseBotMove, createGame, findWinningMoves, makeMove } from '../src';
import type { Difficulty, GameState } from '../src';
import { play, seededRng, stateFrom } from './helpers';

const LEVELS: Difficulty[] = ['easy', 'medium', 'hard'];
const fast = { timeLimitMs: 300, rng: seededRng(7) };

describe('bot caro', () => {
  it('nước đầu tiên đánh vào tâm bàn', () => {
    expect(chooseBotMove(createGame(), 'hard')).toEqual({ row: 7, col: 7 });
  });

  it.each(LEVELS)('T48 có nước thắng ngay thì đánh nước đó (%s)', (level) => {
    const s = stateFrom(DEFAULT_RULES, { 7: '...XXXX', 9: '...OOO', 10: '...O' }, 'X');
    const move = chooseBotMove(s, level, fast)!;
    const out = makeMove(s, 'X', move);
    expect(out.ok && out.state.result).toEqual({ kind: 'win', winner: 'X', reason: 'line' });
  });

  it.each(['medium', 'hard'] as const)('chặn nước thắng ngay của đối phương (%s)', (level) => {
    // O có 4 quân, một đầu đã bị X chặn; ô còn lại duy nhất là (9, 7).
    const s = stateFrom(DEFAULT_RULES, { 9: '..XOOOO', 5: '...X', 3: '.....XX' }, 'X');
    expect(chooseBotMove(s, level, fast)).toEqual({ row: 9, col: 7 });
  });

  it('T49 không coi chuỗi 6+ là thắng khi luật đúng 5', () => {
    // X: XXX.XX (lấp vào thành 6 quân, không thắng). O dọa thắng ở (9, 7).
    const s = stateFrom(DEFAULT_RULES, { 7: '...XXX.XX', 9: '..XOOOO' }, 'X');
    expect(findWinningMoves(s, 'X')).toEqual([]);
    for (const level of ['medium', 'hard'] as const) {
      expect(chooseBotMove(s, level, fast)).toEqual({ row: 9, col: 7 });
    }
    // Cùng thế cờ nhưng luật freestyle thì lấp vào là thắng.
    const free = stateFrom({ ...DEFAULT_RULES, id: 'GOMOKU_FREESTYLE' }, { 7: '...XXX.XX', 9: '..XOOOO' }, 'X');
    expect(chooseBotMove(free, 'hard', fast)).toEqual({ row: 7, col: 6 });
  });

  it('không chọn nước khi ván đã kết thúc', () => {
    const xs = [[7, 3], [7, 4], [7, 5], [7, 6], [7, 7]];
    const os = [[0, 0], [0, 2], [0, 4], [0, 6]];
    const history = xs.flatMap((x, i) => (os[i] ? [x, os[i]!] : [x])) as Array<[number, number]>;
    const done = play(DEFAULT_RULES, history);
    expect(done.result.kind).toBe('win');
    expect(chooseBotMove(done, 'hard')).toBeNull();
  });

  it.each(LEVELS)('tự đấu hết ván không sinh nước sai (%s)', (level) => {
    let state: GameState = createGame({ ...DEFAULT_RULES, size: 9 });
    const rng = seededRng(42);
    for (let i = 0; i < 81 && state.result.kind === 'playing'; i++) {
      const move = chooseBotMove(state, level, { rng, timeLimitMs: 40, maxDepth: 2 });
      expect(move).not.toBeNull();
      const out = makeMove(state, state.currentPlayer, move!);
      expect(out.ok).toBe(true);
      if (out.ok) state = out.state;
    }
    expect(state.result.kind).not.toBe('playing');
  });

  it('mức khó thắng mức dễ', () => {
    let state: GameState = createGame();
    const rng = seededRng(3);
    for (let i = 0; i < 225 && state.result.kind === 'playing'; i++) {
      const level: Difficulty = state.currentPlayer === 'X' ? 'easy' : 'hard';
      const out = makeMove(state, state.currentPlayer, chooseBotMove(state, level, { rng, timeLimitMs: 60, maxDepth: 2 })!);
      if (!out.ok) throw new Error(out.error);
      state = out.state;
    }
    expect(state.result).toEqual({ kind: 'win', winner: 'O', reason: 'line' });
  });
});
