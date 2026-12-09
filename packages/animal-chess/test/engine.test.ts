// Test bắt buộc theo animal-chess/luat-game.md mục 11 (ID Txx giữ nguyên theo tài liệu).

import { describe, expect, it } from 'vitest';
import {
  agreeDraw,
  applyMove,
  canCapture,
  COLS,
  forfeit,
  getAllLegalMoves,
  getDefensiveRank,
  getJumpDestination,
  getLegalMoves,
  getPositionKey,
  getTerrain,
  initializeGame,
  JungleError,
  ROWS,
  validateMove,
} from '../src';
import type { GameState, Move, Piece } from '../src';
import { fixture, mv, snapshotOf, sq } from './helpers';

function play(state: GameState, ...moves: Move[]): GameState {
  for (const move of moves) {
    const outcome = applyMove(state, move);
    if (!outcome.ok) throw new Error(`Nước đi bị từ chối: ${outcome.error}`);
    state = outcome.state;
  }
  return state;
}
const legal = (state: GameState, from: string, to: string) => validateMove(state, mv(from, to)) === null;
const pieces = (state: GameState) => state.board.flat().filter((p): p is Piece => p !== null);

describe('bàn cờ và khởi tạo', () => {
  it('T01 khởi tạo: 63 ô, 16 quân, Đỏ đi trước', () => {
    const s = initializeGame();
    expect(s.board).toHaveLength(ROWS);
    expect(s.board.every((row) => row.length === COLS)).toBe(true);
    expect(pieces(s)).toHaveLength(16);
    expect(pieces(s).filter((p) => p.side === 'red')).toHaveLength(8);
    expect(s.turn).toBe('red');
    expect(s.result).toBeNull();
    expect(Object.values(s.positionCounts)).toEqual([1]);
    expect(s.board[sq('a3').y]![sq('a3').x]).toMatchObject({ side: 'red', animal: 'elephant' });
    expect(s.board[sq('g9').y]![sq('g9').x]).toMatchObject({ side: 'blue', animal: 'tiger' });
    expect(s.board[sq('b8').y]![sq('b8').x]).toMatchObject({ side: 'blue', animal: 'dog' });
    expect(s.board[sq('g3').y]![sq('g3').x]).toMatchObject({ side: 'red', animal: 'rat' });
  });

  it('T02 địa hình: 43 đất, 12 nước, 6 bẫy, 2 hang', () => {
    const count: Record<string, number> = {};
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) count[getTerrain({ x, y }).kind] = (count[getTerrain({ x, y }).kind] ?? 0) + 1;
    expect(count).toEqual({ land: 43, water: 12, trap: 6, den: 2 });
    expect(getTerrain(sq('d9'))).toEqual({ kind: 'den', owner: 'blue' });
    expect(getTerrain(sq('d1'))).toEqual({ kind: 'den', owner: 'red' });
    for (const name of ['c9', 'e9', 'd8']) expect(getTerrain(sq(name))).toEqual({ kind: 'trap', owner: 'blue' });
    for (const name of ['c1', 'e1', 'd2']) expect(getTerrain(sq(name))).toEqual({ kind: 'trap', owner: 'red' });
    expect(getTerrain(sq('b5')).kind).toBe('water');
    expect(getTerrain(sq('d5')).kind).toBe('land');
  });

  it('T03 quay 180° thì mỗi quân khớp quân cùng loài của phe kia', () => {
    const s = initializeGame();
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const piece = s.board[y]![x];
        const mirror = s.board[ROWS - 1 - y]![COLS - 1 - x];
        if (!piece) expect(mirror).toBeNull();
        else expect(mirror).toMatchObject({ animal: piece.animal, side: piece.side === 'red' ? 'blue' : 'red' });
      }
    }
  });
});

describe('di chuyển', () => {
  const base = { g9: 'blue lion' } as const;

  it('T04–T07 bước một ô trực giao; không chéo, không hai bước, không ra ngoài, không đứng yên', () => {
    const s = fixture({ ...base, a3: 'red cat', c3: 'red elephant' });
    expect(legal(s, 'a3', 'a4')).toBe(true);
    expect(legal(s, 'a3', 'b4')).toBe(false);
    expect(legal(s, 'c3', 'c1')).toBe(false);
    expect(validateMove(s, { from: sq('a3'), to: { x: -1, y: 6 } })).toBe('INVALID_POSITION');
    expect(validateMove(s, { from: sq('a3'), to: { x: 0, y: 6.5 } })).toBe('INVALID_POSITION');
    expect(validateMove(s, mv('a3', 'a3'))).toBe('ILLEGAL_MOVE');
    expect(validateMove(s, mv('b3', 'b4'))).toBe('NO_PIECE');
  });

  it('T06 Voi a3→a5 không hợp lệ', () => {
    expect(legal(fixture({ ...base, a3: 'red elephant' }), 'a3', 'a5')).toBe(false);
  });

  it('T08 chọn quân khác phe, T09 ô đích có quân mình', () => {
    const s = fixture({ ...base, a3: 'red cat', a4: 'red dog', g8: 'blue cat' });
    expect(validateMove(s, mv('g8', 'g7'))).toBe('NOT_YOUR_PIECE');
    expect(validateMove(s, mv('a3', 'a4'))).toBe('ILLEGAL_MOVE');
    expect(getLegalMoves(s, sq('g8'))).toEqual([]);
  });

  it('T15–T17 chỉ Chuột xuống nước', () => {
    const s = fixture({ ...base, a5: 'red rat', a6: 'red dog', c4: 'red rat' });
    expect(legal(s, 'a5', 'b5')).toBe(true);
    expect(legal(s, 'c4', 'd4')).toBe(true); // từ nước lên đất
    expect(legal(s, 'a6', 'b6')).toBe(false);
  });

  it('T34 không vào hang mình', () => {
    const s = fixture({ ...base, d2: 'red cat', c9: 'blue cat' }, { turn: 'red' });
    expect(legal(s, 'd2', 'd1')).toBe(false);
    expect(legal({ ...s, turn: 'blue' }, 'c9', 'd9')).toBe(false);
  });
});

describe('ăn quân', () => {
  const spare = { g9: 'blue lion', g1: 'red lion' } as const;

  it('T10–T12 theo rank; cùng hạng ăn nhau', () => {
    expect(legal(fixture({ ...spare, a3: 'red dog', a4: 'blue wolf' }), 'a3', 'a4')).toBe(true);
    expect(legal(fixture({ ...spare, a3: 'red wolf', a4: 'blue dog' }), 'a3', 'a4')).toBe(false);
    expect(legal(fixture({ ...spare, a3: 'red tiger', a4: 'blue tiger' }), 'a3', 'a4')).toBe(true);
    expect(legal(fixture({ ...spare, a3: 'red tiger', a4: 'blue tiger' }, { turn: 'blue' }), 'a4', 'a3')).toBe(true);
  });

  it('T13, T14 Chuột ăn Voi, Voi không ăn Chuột', () => {
    expect(legal(fixture({ ...spare, a3: 'red rat', a4: 'blue elephant' }), 'a3', 'a4')).toBe(true);
    expect(legal(fixture({ ...spare, a3: 'red elephant', a4: 'blue rat' }), 'a3', 'a4')).toBe(false);
  });

  it('T18–T20 không ăn qua bờ sông; hai Chuột dưới nước ăn nhau', () => {
    expect(legal(fixture({ ...spare, b5: 'red rat', a5: 'blue elephant' }), 'b5', 'a5')).toBe(false);
    expect(legal(fixture({ ...spare, a5: 'red rat', b5: 'blue rat' }), 'a5', 'b5')).toBe(false);
    expect(legal(fixture({ ...spare, b5: 'red rat', a5: 'blue rat' }), 'b5', 'a5')).toBe(false);
    const water = fixture({ ...spare, b5: 'red rat', c5: 'blue rat' });
    expect(legal(water, 'b5', 'c5')).toBe(true);
    expect(canCapture(water, sq('b5'), sq('c5'))).toBe(true);
  });

  it('T30–T33 bẫy', () => {
    // T30 Mèo Đỏ ăn Voi Xanh đang đứng trên bẫy Đỏ c1.
    const t30 = fixture({ ...spare, b1: 'red cat', c1: 'blue elephant' });
    expect(legal(t30, 'b1', 'c1')).toBe(true);
    expect(getDefensiveRank(t30.board[8]![2]!, sq('c1'))).toBe(0);
    // T31 Voi Đỏ trên bẫy của mình không bị suy yếu.
    const t31 = fixture({ ...spare, b1: 'blue cat', c1: 'red elephant' }, { turn: 'blue' });
    expect(legal(t31, 'b1', 'c1')).toBe(false);
    expect(getDefensiveRank(t31.board[8]![2]!, sq('c1'))).toBe(8);
    // T32 Voi Đỏ ăn Chuột Xanh trên bẫy Đỏ (bẫy ưu tiên hơn ngoại lệ Voi–Chuột).
    expect(legal(fixture({ ...spare, b1: 'red elephant', c1: 'blue rat' }), 'b1', 'c1')).toBe(true);
    // T33 Voi Xanh rời bẫy và ăn Mèo Đỏ theo rank gốc.
    expect(legal(fixture({ ...spare, c1: 'blue elephant', b1: 'red cat' }, { turn: 'blue' }), 'c1', 'b1')).toBe(true);
  });
});

describe('nhảy sông', () => {
  const spare = { g9: 'blue lion', g1: 'red cat' } as const;

  it('T21–T23 Sư tử và Hổ nhảy ngang, dọc qua hồ trống', () => {
    const s = fixture({ ...spare, a5: 'red lion', b7: 'red tiger', d4: 'red tiger' });
    expect(getLegalMoves(s, sq('a5'))).toContainEqual({
      from: sq('a5'),
      to: sq('d5'),
      kind: 'jump',
      path: [sq('b5'), sq('c5'), sq('d5')],
    });
    expect(legal(s, 'b7', 'b3')).toBe(true);
    expect(legal(s, 'd4', 'a4')).toBe(true);
    expect(legal(s, 'd4', 'g4')).toBe(true);
    expect(getJumpDestination(s, sq('b7'), [0, 1])).toEqual(sq('b3'));
    expect(getJumpDestination(s, sq('a5'), [0, 1])).toBeNull();
    expect(getJumpDestination(s, sq('g1'), [0, -1])).toBeNull();
  });

  it('T24–T26 Chuột trên đường nhảy chặn, ngoài đường nhảy thì không', () => {
    expect(legal(fixture({ ...spare, a5: 'red lion', b5: 'red rat' }), 'a5', 'd5')).toBe(false);
    expect(legal(fixture({ ...spare, a5: 'red lion', c5: 'blue rat' }), 'a5', 'd5')).toBe(false);
    expect(legal(fixture({ ...spare, a5: 'red lion', b4: 'blue rat' }), 'a5', 'd5')).toBe(true);
  });

  it('T27 nhảy ăn Báo ở đích, T28 không nhảy vào Voi, T29 không nhảy qua hai hồ', () => {
    const s = fixture({ ...spare, a5: 'red lion', d5: 'blue leopard' });
    const outcome = applyMove(s, mv('a5', 'd5'));
    expect(outcome.ok && outcome.captured).toMatchObject({ side: 'blue', animal: 'leopard' });
    expect(outcome.ok && outcome.state.board[4]![3]).toMatchObject({ side: 'red', animal: 'lion' });
    expect(legal(fixture({ ...spare, a5: 'red tiger', d5: 'blue elephant' }), 'a5', 'd5')).toBe(false);
    expect(legal(fixture({ ...spare, a5: 'red tiger', d5: 'red cat' }), 'a5', 'd5')).toBe(false);
    expect(legal(fixture({ ...spare, a5: 'red tiger' }), 'a5', 'g5')).toBe(false);
    expect(legal(fixture({ ...spare, a5: 'red leopard' }), 'a5', 'd5')).toBe(false);
  });
});

describe('kết thúc trận', () => {
  it('T35 vào hang địch thắng ngay', () => {
    const s = play(fixture({ d8: 'red cat', a5: 'blue elephant' }), mv('d8', 'd9'));
    expect(s.result).toEqual({ winner: 'red', reason: 'den' });
  });

  it('T36 ăn quân cuối cùng thắng ngay', () => {
    const s = play(fixture({ a3: 'red dog', a4: 'blue wolf' }), mv('a3', 'a4'));
    expect(s.result).toEqual({ winner: 'red', reason: 'elimination' });
  });

  it('T37 đối phương còn quân nhưng hết nước đi', () => {
    const s = play(fixture({ a9: 'blue rat', b9: 'red cat', a7: 'red dog' }), mv('a7', 'a8'));
    expect(s.result).toEqual({ winner: 'red', reason: 'no_legal_moves' });
  });

  const shuffle = [mv('b2', 'b3'), mv('f8', 'f7'), mv('b3', 'b2'), mv('f7', 'f8')];

  it('T38 thế cờ + lượt đi xuất hiện lần thứ ba: hòa', () => {
    let s = play(initializeGame(), ...shuffle);
    expect(s.result).toBeNull();
    s = play(s, ...shuffle.slice(0, 3));
    expect(s.result).toBeNull();
    s = play(s, shuffle[3]!);
    expect(s.result).toEqual({ winner: null, reason: 'repetition' });
  });

  it('T39 cùng bàn nhưng khác lượt đi thì khác khóa thế cờ', () => {
    const s = initializeGame();
    expect(getPositionKey(s)).not.toBe(getPositionKey({ ...s, turn: 'blue' }));
    expect(getPositionKey(s)).toBe(getPositionKey({ ...s, ply: 7, noCapturePly: 5 }));
  });

  it('T40 100 lượt đơn không ăn quân: hòa', () => {
    let s = initializeGame({ id: 'jungle-vn-mvp-v1', repetitionLimit: null, noCapturePlyLimit: 100 });
    for (let i = 0; i < 99; i++) s = play(s, shuffle[i % 4]!);
    expect(s.result).toBeNull();
    s = play(s, shuffle[99 % 4]!);
    expect(s.result).toEqual({ winner: null, reason: 'no_capture_limit' });
    expect(s.ply).toBe(100);
  });

  it('T41 ăn quân khi noCapturePly = 99 thì bộ đếm về 0', () => {
    const start = fixture({ a3: 'red dog', a4: 'blue wolf', g9: 'blue lion' }, { noCapturePly: 99 });
    const s = play(start, mv('a3', 'a4'));
    expect(s.noCapturePly).toBe(0);
    expect(s.result).toBeNull();
  });

  it('T42 chiếm hang khi noCapturePly = 99: thắng, không hòa', () => {
    const s = play(fixture({ d8: 'red cat', a5: 'blue elephant' }, { noCapturePly: 99 }), mv('d8', 'd9'));
    expect(s.result).toEqual({ winner: 'red', reason: 'den' });
  });

  it('T43 nước sai hoặc ván đã kết thúc: state không đổi', () => {
    const s = initializeGame();
    const before = snapshotOf(s);
    expect(applyMove(s, mv('a3', 'b4'))).toEqual({ ok: false, error: 'ILLEGAL_MOVE' });
    expect(s).toEqual(before);
    const done = forfeit(s, 'red', 'resignation');
    expect(done.result).toEqual({ winner: 'blue', reason: 'resignation' });
    expect(applyMove(done, mv('a3', 'a4'))).toEqual({ ok: false, error: 'GAME_FINISHED' });
    expect(getAllLegalMoves(done)).toEqual([]);
    expect(() => agreeDraw(done)).toThrow(JungleError);
    expect(agreeDraw(s).result).toEqual({ winner: null, reason: 'agreement' });
  });

  it('T44 hoàn tác sau ăn quân: snapshot cũ còn nguyên quân, lượt, bộ đếm, lịch sử, kết quả', () => {
    const start = fixture({ a3: 'red dog', a4: 'blue wolf', g9: 'blue lion' }, { noCapturePly: 7 });
    const before = snapshotOf(start);
    const after = play(start, mv('a3', 'a4'));
    expect(after.board[5]![0]).toMatchObject({ animal: 'dog' });
    expect(start).toEqual(before);
    expect(start.board[5]![0]).toMatchObject({ animal: 'wolf' });
  });

  it('T45 tắt hai luật hòa tự động: không tự kết thúc', () => {
    let s = initializeGame({ id: 'jungle-vn-mvp-v1', repetitionLimit: null, noCapturePlyLimit: null });
    for (let i = 0; i < 240; i++) s = play(s, shuffle[i % 4]!);
    expect(s.result).toBeNull();
    expect(s.noCapturePly).toBe(240);
  });
});
