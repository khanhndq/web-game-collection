// Test tối thiểu theo xiangqi-chess/luat-game.md mục 11 (ID Txx giữ nguyên theo tài liệu).
// T30 (hai request cùng version) thuộc về server; T31 (đổi góc nhìn) thuộc về UI.

import { describe, expect, it } from 'vitest';
import {
  adjudicateRepetition,
  agreeDraw,
  areGeneralsFacing,
  COLS,
  countPiecesBetween,
  forfeit,
  generatePseudoLegalMoves,
  getLegalMoves,
  getPositionKey,
  hasCrossedRiver,
  INITIAL_FEN,
  initializeGame,
  isCheckmate,
  isElephantEyeBlocked,
  isHorseLegBlocked,
  isInCheck,
  isInsidePalace,
  isSquareAttacked,
  isStalemate,
  legalMovesOf,
  makeMove,
  other,
  parseFen,
  ROWS,
  serializeFen,
  undoMove,
  validateMove,
  XiangqiError,
} from '../src';
import type { Board, GameState, Piece, Side } from '../src';
import { mv, play, seededRng, setup, snapshotOf } from './helpers';

const legal = (s: GameState, fx: number, fy: number, tx: number, ty: number) => validateMove(s, mv(fx, fy, tx, ty)) === null;
const pieces = (s: GameState) => s.board.flat().filter((p): p is Piece => p !== null);
const KINGS = { '4,0': 'k', '4,9': 'K' };

function perft(board: Board, side: Side, depth: number): number {
  const moves = legalMovesOf(board, side);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const { from, to } of moves) {
    const piece = board[from.y]![from.x]!;
    const captured = board[to.y]![to.x] ?? null;
    board[from.y]![from.x] = null;
    board[to.y]![to.x] = piece;
    nodes += perft(board, other(side), depth - 1);
    board[from.y]![from.x] = piece;
    board[to.y]![to.x] = captured;
  }
  return nodes;
}

describe('khởi tạo', () => {
  it('T01 90 giao điểm, 32 quân, Đỏ đi trước', () => {
    const s = initializeGame();
    expect(s.board).toHaveLength(ROWS);
    expect(s.board.every((row) => row.length === COLS)).toBe(true);
    expect(pieces(s)).toHaveLength(32);
    expect(pieces(s).filter((p) => p.side === 'red')).toHaveLength(16);
    expect(new Set(pieces(s).map((p) => p.id)).size).toBe(32);
    expect(s.turn).toBe('red');
    expect(s.board[9]![4]).toMatchObject({ side: 'red', type: 'K' });
    expect(s.board[0]![4]).toMatchObject({ side: 'black', type: 'K' });
    expect(s.board[7]![1]).toMatchObject({ side: 'red', type: 'C' });
    expect(s.positionHistory).toEqual([getPositionKey(s)]);
    expect(serializeFen(s)).toBe(INITIAL_FEN);
  });

  it('T32 44 nước hợp lệ cho Đỏ ở khai cuộc; perft 44 / 1920 / 79666', () => {
    const s = initializeGame();
    expect(getLegalMoves(s)).toHaveLength(44);
    const board = s.board.map((row) => row.slice());
    expect(perft(board, 'red', 2)).toBe(1920);
    expect(perft(board, 'red', 3)).toBe(79666);
    expect(board).toEqual(s.board);
  });

  it('FEN: đọc cả dialect N/B, từ chối FEN sai', () => {
    const s = parseFen('rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR b - - 7 12');
    expect(s.turn).toBe('black');
    expect(s.noCapturePly).toBe(7);
    expect(s.board[0]![1]).toMatchObject({ side: 'black', type: 'H' });
    expect(s.board[9]![2]).toMatchObject({ side: 'red', type: 'E' });
    for (const bad of ['', '9/9/9/9/9/9/9/9/9/9 w', 'rheakaehr/9/9 w', '4k4/9/9/9/9/9/9/9/9/4K3 w', '4k4/9/9/9/9/9/9/9/9/4X4 w']) {
      expect(() => parseFen(bad)).toThrow(XiangqiError);
    }
  });
});

describe('luật di chuyển', () => {
  const start = initializeGame();

  it('T02, T03 Tướng đi một điểm trong cung, không đi chéo, không rời cung', () => {
    expect(legal(start, 4, 9, 4, 8)).toBe(true);
    expect(legal(start, 4, 9, 3, 8)).toBe(false);
    const s = setup({ '4,0': 'k', '3,7': 'K', '4,4': 'p' });
    expect(legal(s, 3, 7, 2, 7)).toBe(false);
    expect(legal(s, 3, 7, 3, 6)).toBe(false);
    expect(legal(s, 3, 7, 4, 7)).toBe(true);
    expect(isInsidePalace({ x: 3, y: 7 }, 'red')).toBe(true);
    expect(isInsidePalace({ x: 3, y: 7 }, 'black')).toBe(false);
  });

  it('T04 Sĩ đi chéo trong cung', () => {
    expect(legal(start, 3, 9, 4, 8)).toBe(true);
    expect(legal(start, 3, 9, 3, 8)).toBe(false);
    expect(legal(setup({ ...KINGS, '4,5': 'P', '5,7': 'A' }), 5, 7, 6, 6)).toBe(false);
  });

  it('T05–T07 Tượng: đi chéo hai điểm, mắt Tượng, không qua sông', () => {
    expect(legal(start, 2, 9, 4, 7)).toBe(true);
    const blocked = setup({ ...KINGS, '4,5': 'P', '2,9': 'E', '3,8': 'P' });
    expect(legal(blocked, 2, 9, 4, 7)).toBe(false);
    expect(isElephantEyeBlocked(blocked, { x: 2, y: 9 }, { x: 4, y: 7 })).toBe(true);
    expect(legal(blocked, 2, 9, 0, 7)).toBe(true);
    const river = setup({ ...KINGS, '4,6': 'P', '2,5': 'E' });
    expect(legal(river, 2, 5, 4, 3)).toBe(false);
    expect(legal(river, 2, 5, 0, 7)).toBe(true);
    expect(hasCrossedRiver({ x: 4, y: 3 }, 'red')).toBe(true);
    expect(hasCrossedRiver({ x: 4, y: 3 }, 'black')).toBe(false);
  });

  it('T08 Xe không đi xuyên quân, T21 không ăn quân mình', () => {
    expect(legal(start, 0, 9, 0, 8)).toBe(true);
    expect(legal(start, 0, 9, 0, 5)).toBe(false);
    expect(validateMove(start, mv(0, 9, 1, 9))).toBe('ILLEGAL_MOVE');
    expect(countPiecesBetween(start, { x: 0, y: 9 }, { x: 0, y: 0 })).toBe(2);
    const open = setup({ ...KINGS, '4,5': 'P', '0,9': 'R', '0,2': 'p' });
    expect(legal(open, 0, 9, 0, 2)).toBe(true);
    expect(legal(open, 0, 9, 0, 1)).toBe(false);
  });

  it('T09, T10 Mã và chân Mã', () => {
    expect(legal(start, 1, 9, 2, 7)).toBe(true);
    expect(legal(start, 1, 9, 3, 8)).toBe(false); // chân (2,9) có Tượng
    const blocked = setup({ ...KINGS, '4,5': 'P', '1,9': 'H', '1,8': 'p' });
    expect(legal(blocked, 1, 9, 2, 7)).toBe(false);
    expect(legal(blocked, 1, 9, 0, 7)).toBe(false);
    expect(legal(blocked, 1, 9, 3, 8)).toBe(true);
    expect(isHorseLegBlocked(blocked, { x: 1, y: 9 }, { x: 2, y: 7 })).toBe(true);
    expect(isHorseLegBlocked(blocked, { x: 1, y: 9 }, { x: 3, y: 8 })).toBe(false);
  });

  it('T11–T13 Pháo: ăn qua đúng một ngòi, không nhảy tới điểm trống', () => {
    const one = setup({ ...KINGS, '4,5': 'P', '1,7': 'C', '1,4': 'p', '1,2': 'r' });
    expect(legal(one, 1, 7, 1, 2)).toBe(true);
    expect(legal(one, 1, 7, 1, 4)).toBe(false); // không có ngòi
    expect(legal(one, 1, 7, 1, 3)).toBe(false); // nhảy qua ngòi tới điểm trống
    expect(legal(one, 1, 7, 1, 5)).toBe(true);
    const two = setup({ ...KINGS, '4,5': 'P', '1,7': 'C', '1,5': 'P', '1,4': 'p', '1,2': 'r' });
    expect(legal(two, 1, 7, 1, 2)).toBe(false);
    expect(legal(two, 1, 7, 1, 4)).toBe(true);
    expect(legal(start, 1, 7, 1, 0)).toBe(true); // khai cuộc: Pháo ăn Mã qua ngòi là Pháo đen
    expect(legal(start, 1, 7, 1, 2)).toBe(false);
  });

  it('T14–T17 Tốt', () => {
    const home = setup({ ...KINGS, '4,6': 'P', '0,5': 'P' });
    expect(legal(home, 0, 5, 1, 5)).toBe(false);
    expect(legal(home, 0, 5, 0, 4)).toBe(true);
    const across = setup({ ...KINGS, '4,6': 'P', '2,4': 'P', '3,4': 'p' });
    expect(legal(across, 2, 4, 1, 4)).toBe(true);
    expect(legal(across, 2, 4, 3, 4)).toBe(true); // ăn ngang
    expect(legal(across, 2, 4, 2, 3)).toBe(true);
    expect(legal(across, 2, 4, 2, 5)).toBe(false);
    expect(legal(across, 2, 4, 3, 3)).toBe(false);
    expect(legal(across, 2, 4, 2, 2)).toBe(false);
    const black = setup({ ...KINGS, '4,6': 'P', '6,5': 'p', '6,3': 'p' }, { turn: 'black' });
    expect(legal(black, 6, 5, 6, 6)).toBe(true);
    expect(legal(black, 6, 5, 5, 5)).toBe(true);
    expect(legal(black, 6, 3, 5, 3)).toBe(false);
    const last = play(setup({ ...KINGS, '4,6': 'P', '0,1': 'P' }), mv(0, 1, 0, 0), mv(4, 0, 4, 1));
    expect(last.board[0]![0]).toMatchObject({ type: 'P', side: 'red' });
    expect(getLegalMoves(last, { x: 0, y: 0 })).toEqual([mv(0, 0, 1, 0)]);
  });
});

describe('chiếu và lộ mặt Tướng', () => {
  it('T18 không được dời quân duy nhất chắn giữa hai Tướng', () => {
    const s = setup({ ...KINGS, '4,5': 'R' });
    expect(areGeneralsFacing(s)).toBe(false);
    expect(validateMove(s, mv(4, 5, 3, 5))).toBe('KING_IN_CHECK');
    expect(legal(s, 4, 5, 4, 4)).toBe(true);
    expect(areGeneralsFacing(setup({ '4,0': 'k', '4,9': 'K', '3,5': 'R' }))).toBe(true);
  });

  it('T19 đang bị chiếu thì nước đi phải hóa giải chiếu', () => {
    const s = setup({ '3,0': 'k', '4,9': 'K', '4,5': 'r', '0,7': 'R' });
    expect(isInCheck(s, 'red')).toBe(true);
    expect(isSquareAttacked(s, { x: 4, y: 9 }, 'black')).toBe(true);
    expect(validateMove(s, mv(0, 7, 0, 6))).toBe('KING_IN_CHECK');
    expect(legal(s, 0, 7, 4, 7)).toBe(true); // chắn đường Xe
    expect(legal(s, 4, 9, 5, 9)).toBe(true);
    expect(legal(s, 4, 9, 4, 8)).toBe(false); // vẫn trên đường Xe
    expect(legal(s, 4, 9, 3, 9)).toBe(false); // lộ mặt Tướng đen ở cột 3
    expect(getLegalMoves(s)).toHaveLength(2);
  });

  it('T20 hóa giải chiếu Pháo bằng bỏ ngòi hoặc thêm ngòi', () => {
    const s = setup({ '3,0': 'k', '4,9': 'K', '4,2': 'c', '4,8': 'A', '0,5': 'R' });
    expect(isInCheck(s, 'red')).toBe(true);
    expect(legal(s, 4, 8, 5, 7)).toBe(true); // bỏ ngòi
    expect(legal(s, 0, 5, 4, 5)).toBe(true); // thêm ngòi thứ hai
    expect(legal(s, 0, 5, 0, 4)).toBe(false);
  });

  it('chiếu bằng Mã bị cản chân thì không tính; Tốt chiếu theo hướng tiến', () => {
    expect(isInCheck(setup({ '4,0': 'k', '3,9': 'K', '3,2': 'H' }), 'black')).toBe(true);
    expect(isInCheck(setup({ '4,0': 'k', '3,9': 'K', '3,2': 'H', '3,1': 'p' }), 'black')).toBe(false);
    expect(isInCheck(setup({ '4,0': 'k', '3,9': 'K', '4,1': 'P' }), 'black')).toBe(true);
    expect(isInCheck(setup({ '4,1': 'k', '3,9': 'K', '4,0': 'P' }), 'black')).toBe(false); // Tốt không ăn lùi
    expect(isInCheck(setup({ '4,1': 'k', '3,9': 'K', '5,1': 'P' }), 'black')).toBe(true);
  });

  it('bộ sinh nước đi và bộ kiểm tra tấn công khớp nhau trên các thế cờ ngẫu nhiên', () => {
    const rng = seededRng(42);
    let s = initializeGame({ id: 'casual-v1', repetitionThreshold: null, noCapturePlyLimit: null });
    for (let ply = 0; ply < 300 && s.status === 'playing'; ply++) {
      for (const side of ['red', 'black'] as const) {
        const reached = new Set<string>();
        for (let y = 0; y < ROWS; y++) {
          for (let x = 0; x < COLS; x++) {
            if (s.board[y]![x]?.side !== side) continue;
            for (const m of generatePseudoLegalMoves(s, { x, y })) reached.add(`${m.to.x},${m.to.y}`);
          }
        }
        for (let y = 0; y < ROWS; y++) {
          for (let x = 0; x < COLS; x++) {
            if (s.board[y]![x]?.side !== other(side)) continue;
            expect(isSquareAttacked(s, { x, y }, side), `${serializeFen(s)} ${side} → ${x},${y}`).toBe(reached.has(`${x},${y}`));
          }
        }
      }
      const moves = getLegalMoves(s);
      s = play(s, moves[Math.floor(rng() * moves.length)]!);
    }
  });
});

describe('kết quả ván đấu', () => {
  it('T22 bị chiếu và hết nước: thua chiếu bí', () => {
    const before = setup({ '4,0': 'k', '3,9': 'K', '0,1': 'R', '8,5': 'R' });
    const s = play(before, mv(8, 5, 8, 0));
    expect(s.result).toEqual({ winner: 'red', reason: 'checkmate' });
    expect(s.status).toBe('finished');
    expect(isCheckmate(s)).toBe(true);
    expect(s.history.at(-1)!.givesCheck).toBe(true);
    expect(getLegalMoves(s)).toEqual([]);
    expect(makeMove(s, mv(4, 0, 4, 1))).toEqual({ ok: false, error: 'GAME_FINISHED' });
  });

  it('T23 không bị chiếu và hết nước: thua bí nước', () => {
    const s = play(setup({ '4,0': 'k', '4,9': 'K', '3,5': 'R', '4,2': 'P', '5,6': 'R' }), mv(5, 6, 5, 5));
    expect(isInCheck(s, 'black')).toBe(false);
    expect(isStalemate(s)).toBe(true);
    expect(s.result).toEqual({ winner: 'red', reason: 'stalemate' });
  });

  const shuffle = [mv(0, 9, 0, 8), mv(0, 0, 0, 1), mv(0, 8, 0, 9), mv(0, 1, 0, 0)];

  it('T24 lặp trung tính ba lần: hòa', () => {
    let s = play(initializeGame(), ...shuffle, ...shuffle.slice(0, 3));
    expect(s.result).toBeNull();
    s = play(s, shuffle[3]!);
    expect(s.result).toEqual({ winner: null, reason: 'repetition' });
  });

  it('T25 lặp ba lần do một bên chiếu liên tục: bên chiếu thua', () => {
    const loop = [mv(4, 5, 3, 5), mv(3, 0, 4, 0), mv(3, 5, 4, 5), mv(4, 0, 3, 0)];
    let s = play(setup({ '4,0': 'k', '5,9': 'K', '0,5': 'R' }), mv(0, 5, 4, 5), mv(4, 0, 3, 0));
    s = play(s, ...loop, ...loop.slice(0, 2));
    expect(s.result).toBeNull();
    s = play(s, loop[2]!);
    expect(s.result).toEqual({ winner: 'black', reason: 'perpetual_check' });
    expect(adjudicateRepetition(s)).toEqual(s.result);
    // Tắt luật lặp thì không phân xử.
    let free = setup({ '4,0': 'k', '5,9': 'K', '0,5': 'R' }, { rules: { repetitionThreshold: null } });
    free = play(free, mv(0, 5, 4, 5), mv(4, 0, 3, 0), ...loop, ...loop);
    expect(free.result).toBeNull();
  });

  it('T26 chiếu nhiều lần nhưng không tạo vòng lặp: không tự xử thua', () => {
    const s = play(
      setup({ '4,0': 'k', '5,9': 'K', '0,5': 'R' }),
      mv(0, 5, 4, 5),
      mv(4, 0, 3, 0),
      mv(4, 5, 3, 5),
      mv(3, 0, 4, 0),
      mv(3, 5, 3, 4),
      mv(4, 0, 4, 1),
      mv(3, 4, 4, 4),
      mv(4, 1, 3, 1),
      mv(4, 4, 3, 4),
    );
    expect(s.history.filter((r) => r.givesCheck)).toHaveLength(4);
    expect(s.result).toBeNull();
  });

  it('T27 100 ply không ăn quân: hòa', () => {
    let s = initializeGame({ id: 'casual-v1', repetitionThreshold: null, noCapturePlyLimit: 100 });
    for (let i = 0; i < 99; i++) s = play(s, shuffle[i % 4]!);
    expect(s.result).toBeNull();
    s = play(s, shuffle[99 % 4]!);
    expect(s.result).toEqual({ winner: null, reason: 'no_capture_limit' });
  });

  it('T28 ăn quân sau 99 ply không ăn: bộ đếm về 0', () => {
    const start = parseFen(INITIAL_FEN.replace(' 0 1', ' 99 50'));
    expect(start.noCapturePly).toBe(99);
    const s = play(start, mv(1, 7, 1, 0));
    expect(s.noCapturePly).toBe(0);
    expect(s.result).toBeNull();
    expect(s.history[0]!.captured).toMatchObject({ side: 'black', type: 'H' });
  });

  it('T29 hoàn tác nước ăn quân: khôi phục quân, lượt, khóa thế cờ, bộ đếm và lịch sử', () => {
    const start = play(initializeGame(), mv(0, 9, 0, 8), mv(0, 0, 0, 1));
    const before = snapshotOf(start);
    const after = play(start, mv(1, 7, 1, 0));
    const undone = undoMove(after);
    expect({ ...undone, version: start.version }).toEqual(before);
    expect(start).toEqual(before); // state cũ không bị sửa
    // Hoàn tác cả nước kết thúc ván.
    const mated = play(setup({ '4,0': 'k', '3,9': 'K', '0,1': 'R', '8,5': 'R' }), mv(8, 5, 8, 0));
    const reopened = undoMove(mated);
    expect(reopened.status).toBe('playing');
    expect(reopened.result).toBeNull();
    expect(reopened.turn).toBe('red');
    expect(undoMove(initializeGame())).toEqual(initializeGame());
  });

  it('nước sai không đổi state; đầu hàng và hòa thỏa thuận', () => {
    const s = initializeGame();
    const before = snapshotOf(s);
    expect(makeMove(s, mv(0, 9, 0, 5))).toEqual({ ok: false, error: 'ILLEGAL_MOVE' });
    expect(makeMove(s, mv(0, 0, 0, 1))).toEqual({ ok: false, error: 'NOT_YOUR_PIECE' });
    expect(makeMove(s, mv(0, 8, 0, 7))).toEqual({ ok: false, error: 'NO_PIECE' });
    expect(makeMove(s, mv(0, 9, 0, 10))).toEqual({ ok: false, error: 'INVALID_POSITION' });
    expect(s).toEqual(before);
    expect(forfeit(s, 'red', 'resignation').result).toEqual({ winner: 'black', reason: 'resignation' });
    expect(agreeDraw(s).result).toEqual({ winner: null, reason: 'agreement' });
    expect(() => forfeit(agreeDraw(s), 'red', 'timeout')).toThrow(XiangqiError);
  });
});
