// Test theo bảng "Test cases bắt buộc" trong caro/luat-game.md (mục 13).
// T45-T47, T50 thuộc server/UI nên chưa có ở đây.
import { describe, expect, it } from 'vitest';
import {
  CaroError,
  DEFAULT_RULES,
  createGame,
  getLegalMoves,
  getWinningLines,
  makeMove,
  replayGame,
  resign,
  forfeit,
  undoMove,
} from '../src';
import type { Position, Rules, RuleId } from '../src';
import { boardFrom, interleave, play } from './helpers';

const rules = (id: RuleId = 'CARO_EXACT5', size = 15, edgeBlocks = true): Rules => ({ id, size, edgeBlocks });

/** Đặt mẫu một dòng vào hàng 7 của bàn `size`, bắt đầu từ cột `col`, rồi xét thắng tại quân X ở vị trí `at` của mẫu. */
function winsOnRow(pattern: string, r: Rules, col = 3, at = pattern.indexOf('X')): boolean {
  const board = boardFrom(r.size, { 7: '.'.repeat(col) + pattern });
  return getWinningLines(board, { row: 7, col: col + at }, r).length > 0;
}

describe('khởi tạo và lượt chơi', () => {
  it('T01 khởi tạo 15×15: 225 ô trống, X đi trước', () => {
    const s = createGame();
    expect(s.board).toHaveLength(15);
    expect(s.board.flat().every((c) => c === null)).toBe(true);
    expect(s.board.flat()).toHaveLength(225);
    expect(s.currentPlayer).toBe('X');
    expect(getLegalMoves(s)).toHaveLength(225);
  });

  it('T02 đặt X vào tâm: thành công, đến lượt O', () => {
    const out = makeMove(createGame(), 'X', { row: 7, col: 7 });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.state.board[7]![7]).toBe('X');
    expect(out.state.currentPlayer).toBe('O');
    expect(out.state.moves).toEqual([{ row: 7, col: 7, player: 'X', ply: 1 }]);
  });

  it('T03 O đi đầu: NOT_YOUR_TURN', () => {
    expect(makeMove(createGame(), 'O', { row: 0, col: 0 })).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
  });

  it('T04 X đánh hai lượt liên tiếp: NOT_YOUR_TURN', () => {
    const s = play(rules(), [[7, 7]]);
    expect(makeMove(s, 'X', { row: 7, col: 8 })).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
  });

  it('T05 đặt vào ô có quân: CELL_OCCUPIED', () => {
    const s = play(rules(), [[7, 7]]);
    expect(makeMove(s, 'O', { row: 7, col: 7 })).toEqual({ ok: false, error: 'CELL_OCCUPIED' });
  });

  it.each([
    ['T06 tọa độ âm', { row: -1, col: 0 }],
    ['T07 tọa độ bằng size', { row: 0, col: 15 }],
    ['T08 tọa độ thập phân', { row: 1.5, col: 2 }],
    ['T08 tọa độ NaN', { row: NaN, col: 2 }],
  ])('%s: INVALID_POSITION', (_name, pos) => {
    expect(makeMove(createGame(), 'X', pos as Position)).toEqual({ ok: false, error: 'INVALID_POSITION' });
  });

  it('T09 nước sai không đổi state, version, lịch sử', () => {
    const s = play(rules(), [[7, 7]]);
    const snapshot = JSON.stringify(s);
    makeMove(s, 'O', { row: 7, col: 7 });
    makeMove(s, 'X', { row: 0, col: 0 });
    makeMove(s, 'O', { row: 99, col: 0 });
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it('nước hợp lệ cũng không sửa state cũ', () => {
    const s = createGame();
    makeMove(s, 'X', { row: 7, col: 7 });
    expect(s.board[7]![7]).toBeNull();
    expect(s.moves).toHaveLength(0);
  });

  it('T51 các hàng của bàn là mảng độc lập', () => {
    const out = makeMove(createGame(), 'X', { row: 0, col: 0 });
    if (!out.ok) throw new Error('unexpected');
    expect(out.state.board[1]![0]).toBeNull();
    expect(out.state.board.flat().filter(Boolean)).toHaveLength(1);
  });

  it.each([4, 0, -5, 7.5, NaN, 26])('T52 kích thước %s: INVALID_RULES', (size) => {
    expect(() => createGame(rules('CARO_EXACT5', size))).toThrowError(CaroError);
  });

  it('rule id lạ: INVALID_RULES', () => {
    expect(() => createGame({ id: 'RENJU' as RuleId, size: 15, edgeBlocks: true })).toThrowError(/INVALID_RULES/);
  });
});

describe('điều kiện thắng — CARO_EXACT5 (mặc định)', () => {
  const r = rules();

  it('T10 bốn quân liên tiếp: chưa thắng', () => {
    expect(winsOnRow('.XXXX.', r)).toBe(false);
  });

  it('T11 .XXXXX. ngang: thắng', () => {
    expect(winsOnRow('.XXXXX.', r)).toBe(true);
  });

  it('T12 .XXXXX. dọc: thắng', () => {
    const s = play(r, interleave([[3, 4], [4, 4], [5, 4], [6, 4], [7, 4]], [[3, 9], [4, 9], [5, 9], [6, 9]]));
    expect(s.result).toEqual({ kind: 'win', winner: 'X', reason: 'line' });
    expect(s.winningLines).toHaveLength(1);
    expect(s.winningLines[0]).toHaveLength(5);
  });

  it('T13 năm quân chéo xuống phải: thắng', () => {
    const s = play(r, interleave([[2, 2], [3, 3], [4, 4], [5, 5], [6, 6]], [[0, 9], [1, 9], [2, 9], [3, 9]]));
    expect(s.result.kind).toBe('win');
  });

  it('T14 năm quân chéo xuống trái: thắng', () => {
    const s = play(r, interleave([[2, 10], [3, 9], [4, 8], [5, 7], [6, 6]], [[0, 0], [1, 0], [2, 0], [3, 0]]));
    expect(s.result.kind).toBe('win');
  });

  it.each([
    ['T15', 'OXXXXX.', true],
    ['T16', '.XXXXXO', true],
    ['T17', 'OXXXXXO', false],
    ['T22', '.XX.XXX.', false],
    ['T23', '.XXOXXX.', false],
    ['T24', '.XXXXXX.', false],
  ])('%s %s -> thắng=%s', (_id, pattern, expected) => {
    expect(winsOnRow(pattern, r)).toBe(expected);
  });

  it('T18 #XXXXX. (sát mép): thắng', () => {
    expect(winsOnRow('XXXXX.', r, 0)).toBe(true);
  });

  it('T19 #XXXXXO: không thắng', () => {
    expect(winsOnRow('XXXXXO', r, 0)).toBe(false);
  });

  it('T20 #XXXXX# trên bàn rộng 5: không thắng', () => {
    const small = rules('CARO_EXACT5', 5);
    expect(getWinningLines(boardFrom(5, { 2: 'XXXXX' }), { row: 2, col: 2 }, small)).toHaveLength(0);
  });

  it('T21 #XXXXXO với edgeBlocks=false: thắng', () => {
    expect(winsOnRow('XXXXXO', rules('CARO_EXACT5', 15, false), 0)).toBe(true);
  });

  it('T25 lấp khoảng trống XXX.XX: nước hợp lệ nhưng không thắng', () => {
    const xs: Array<[number, number]> = [[7, 3], [7, 4], [7, 5], [7, 7], [7, 8], [7, 6]];
    const os: Array<[number, number]> = [[0, 0], [0, 2], [0, 4], [0, 6], [0, 8]];
    const s = play(r, interleave(xs, os));
    expect(s.board[7]!.slice(3, 9)).toEqual(['X', 'X', 'X', 'X', 'X', 'X']);
    expect(s.result.kind).toBe('playing');
    expect(s.currentPlayer).toBe('O');
  });

  it('T26 một trục 6+, trục khác đúng 5 mở: thắng và chỉ highlight trục đúng 5', () => {
    const board = boardFrom(15, {
      3: '......X',
      4: '......X',
      5: '......X',
      6: '......X',
      7: '...XXXXXX',
    });
    const lines = getWinningLines(board, { row: 7, col: 6 }, r);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.every((p) => p.col === 6)).toBe(true);
  });

  it('T27 hai trục đúng 5 hợp lệ: trả cả hai chuỗi', () => {
    const board = boardFrom(15, {
      3: '......X',
      4: '......X',
      5: '......X',
      6: '......X',
      7: '..XXXXX',
    });
    expect(getWinningLines(board, { row: 7, col: 6 }, r)).toHaveLength(2);
  });

  it('T28 hai trục 5 đều bị chặn hai đầu: không thắng', () => {
    const board = boardFrom(15, {
      2: '......O',
      3: '......X',
      4: '......X',
      5: '......X',
      6: '......X',
      7: '.OXXXXXO',
      8: '......O',
    });
    expect(getWinningLines(board, { row: 7, col: 6 }, r)).toHaveLength(0);
  });

  it('T29 O tạo chuỗi thắng: O thắng', () => {
    const xs: Array<[number, number]> = [[0, 0], [0, 2], [0, 4], [0, 6], [0, 8]];
    const os: Array<[number, number]> = [[7, 3], [7, 4], [7, 5], [7, 6], [7, 7]];
    const s = play(r, interleave(xs, os));
    expect(s.result).toEqual({ kind: 'win', winner: 'O', reason: 'line' });
    expect(s.currentPlayer).toBe('O'); // giữ nguyên người vừa đánh
  });
});

describe('các biến thể luật', () => {
  it.each([
    ['T33', 'GOMOKU_FREESTYLE', 'OXXXXXO', true],
    ['T34', 'GOMOKU_FREESTYLE', '.XXXXXX.', true],
    ['T35', 'GOMOKU_EXACT5', 'OXXXXXO', true],
    ['T36', 'GOMOKU_EXACT5', '.XXXXXX.', false],
    ['T37', 'CARO_AT_LEAST5', 'OXXXXXX.', true],
    ['T38', 'CARO_AT_LEAST5', 'OXXXXXXO', false],
    ['T39', 'CARO_OVERLINE_WINS', 'OXXXXXXO', true],
    ['   ', 'CARO_OVERLINE_WINS', 'OXXXXXO', false],
  ] as const)('%s %s: %s -> thắng=%s', (_id, id, pattern, expected) => {
    expect(winsOnRow(pattern, rules(id))).toBe(expected);
  });
});

describe('kết thúc ván', () => {
  // Bàn 5×5 lấp kín theo ô bàn cờ: X chiếm trọn hai đường chéo.
  const checker: Array<[number, number]> = [];
  for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) checker.push([row, col]);

  it('T31 ô cuối không tạo chuỗi thắng: hòa board-full (đường chéo 5 bị mép chặn hai đầu)', () => {
    const s = play(rules('CARO_EXACT5', 5), checker);
    expect(s.moves).toHaveLength(25);
    expect(s.result).toEqual({ kind: 'draw', reason: 'board-full' });
  });

  it('T30 ô cuối bàn tạo chuỗi thắng: thắng thay vì hòa', () => {
    // 13 X, 12 O; chỉ hàng cuối là chuỗi 5, hoàn thành ở nước thứ 25.
    const xs: Array<[number, number]> = [
      [0, 0], [0, 3], [1, 1], [1, 4], [2, 2], [2, 4], [3, 0], [3, 1],
      [4, 0], [4, 1], [4, 2], [4, 3], [4, 4],
    ];
    const os: Array<[number, number]> = [
      [0, 1], [0, 2], [0, 4], [1, 0], [1, 2], [1, 3], [2, 0], [2, 1], [2, 3], [3, 2], [3, 3], [3, 4],
    ];
    const s = play(rules('GOMOKU_FREESTYLE', 5), interleave(xs, os));
    expect(s.moves).toHaveLength(25);
    expect(s.result).toEqual({ kind: 'win', winner: 'X', reason: 'line' });
  });

  it('T32 đánh sau khi ván kết thúc: GAME_FINISHED', () => {
    const s = play(rules('CARO_EXACT5', 5), checker);
    expect(makeMove(s, 'X', { row: 0, col: 0 })).toEqual({ ok: false, error: 'GAME_FINISHED' });
    expect(getLegalMoves(s)).toHaveLength(0);
  });

  it('T40 đầu hàng: đối phương thắng', () => {
    const out = resign(play(rules(), [[7, 7]]), 'O');
    expect(out.ok && out.state.result).toEqual({ kind: 'win', winner: 'X', reason: 'resign' });
    if (out.ok) expect(resign(out.state, 'X')).toEqual({ ok: false, error: 'GAME_FINISHED' });
  });

  it('T41 hết giờ: đối phương thắng', () => {
    const out = forfeit(createGame(), 'X', 'timeout');
    expect(out.ok && out.state.result).toEqual({ kind: 'win', winner: 'O', reason: 'timeout' });
  });
});

describe('undo và replay', () => {
  const xs: Array<[number, number]> = [[7, 3], [7, 4], [7, 5], [7, 6], [7, 7]];
  const os: Array<[number, number]> = [[0, 0], [0, 2], [0, 4], [0, 6]];
  const history = interleave(xs, os);

  it('T42 undo: khôi phục ô, lượt, lịch sử, kết quả', () => {
    const won = play(rules(), history);
    expect(won.result.kind).toBe('win');
    const back = undoMove(won);
    expect(back.result).toEqual({ kind: 'playing' });
    expect(back.board[7]![7]).toBeNull();
    expect(back.currentPlayer).toBe('X');
    expect(back.moves).toHaveLength(8);
    expect(back.winningLines).toEqual([]);
    expect(undoMove(back, 2).moves).toHaveLength(6);
    expect(undoMove(createGame())).toEqual(createGame());
  });

  it('T43 replay hợp lệ: state logic giống bản gốc', () => {
    const original = play(rules(), history);
    const replayed = replayGame(DEFAULT_RULES, original.moves);
    expect(replayed).toEqual(original);
  });

  it('T44 replay có nước sau khi thắng: từ chối', () => {
    const original = play(rules(), history);
    expect(() => replayGame(DEFAULT_RULES, [...original.moves, { row: 10, col: 10 }])).toThrowError(/GAME_FINISHED/);
  });

  it('replay có nước sai lượt: từ chối', () => {
    expect(() => replayGame(DEFAULT_RULES, [{ row: 0, col: 0, player: 'O' }])).toThrowError(/NOT_YOUR_TURN/);
  });
});
