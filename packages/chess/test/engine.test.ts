// Kiểm chứng engine cờ vua theo chess/luat-game.md. File luật không có bảng test,
// nên bộ sinh nước đi được so với các số perft chuẩn, còn lại là test theo từng mục của luật.

import { describe, expect, it } from 'vitest';
import {
  agreeDraw,
  applyToPosition,
  canPossiblyMate,
  checkRepetition,
  ChessError,
  claimDraw,
  forfeit,
  getDrawClaim,
  getLegalMoves,
  getPositionKey,
  INITIAL_FEN,
  initializeGame,
  isCheck,
  isCheckmate,
  isDeadPosition,
  isSquareAttacked,
  isStalemate,
  legalMoves,
  makeMove,
  parseFen,
  pieceAt,
  serializeFen,
  undoMove,
  validateMove,
} from '../src';
import type { GameState, Position } from '../src';
import { mv, play, seededRng, snapshotOf, sq } from './helpers';

function perft(position: Position, depth: number): number {
  const moves = legalMoves(position);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const move of moves) nodes += perft(applyToPosition(position, move), depth - 1);
  return nodes;
}

const legal = (s: GameState, text: string) => validateMove(s, mv(text)) === null;
const targets = (s: GameState, from: string) =>
  getLegalMoves(s, sq(from))
    .map((m) => `${'abcdefgh'[m.to.x]}${8 - m.to.y}`)
    .sort();

describe('perft', () => {
  const cases: [string, string, number[]][] = [
    ['vị trí ban đầu', INITIAL_FEN, [20, 400, 8902, 197281]],
    ['Kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['tàn cuộc, ghim và bắt tốt qua đường', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['phong cấp và nhập thành', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['vị trí 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
    ['vị trí 6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
  ];
  for (const [name, fen, expected] of cases) {
    it(`${name}: ${expected.join(' / ')}`, () => {
      const state = parseFen(fen);
      expected.forEach((nodes, i) => expect(perft(state, i + 1)).toBe(nodes));
    });
  }
});

describe('khởi tạo và FEN', () => {
  it('32 quân, Trắng đi trước, a1 là ô tối có Xe trắng', () => {
    const s = initializeGame();
    expect(s.board).toHaveLength(64);
    expect(s.board.filter(Boolean)).toHaveLength(32);
    expect(new Set(s.board.filter(Boolean).map((p) => p!.id)).size).toBe(32);
    expect(s.turn).toBe('white');
    expect(pieceAt(s, sq('a1'))).toMatchObject({ side: 'white', type: 'R' });
    expect(pieceAt(s, sq('d8'))).toMatchObject({ side: 'black', type: 'Q' });
    expect(pieceAt(s, sq('e1'))).toMatchObject({ side: 'white', type: 'K' });
    expect(serializeFen(s)).toBe(INITIAL_FEN);
    expect(serializeFen(play(s, 'e2e4'))).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
    expect(serializeFen(play(s, 'e2e4', 'c7c5', 'g1f3'))).toBe('rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2');
  });

  it('từ chối FEN sai', () => {
    for (const bad of ['', '8/8/8/8/8/8/8/8 w - - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1', 'k7/8/8/8/8/8/8/K6 w - - 0 1', 'k7/8/8/8/8/8/8/K7 w - e4 0 1']) {
      expect(() => parseFen(bad)).toThrow(ChessError);
    }
  });
});

describe('nước đi cơ bản', () => {
  it('Tốt: tiến một, tiến hai từ hàng xuất phát, ăn chéo, không ăn thẳng', () => {
    const s = initializeGame();
    expect(targets(s, 'e2')).toEqual(['e3', 'e4']);
    const blocked = play(s, 'e2e4', 'e7e5');
    expect(targets(blocked, 'e4')).toEqual([]);
    const capture = play(s, 'e2e4', 'd7d5');
    expect(targets(capture, 'e4')).toEqual(['d5', 'e5']);
    expect(legal(play(s, 'a2a3', 'a7a6'), 'a3a5')).toBe(false);
  });

  it('Mã nhảy qua quân; Xe, Tượng, Hậu không nhảy qua quân', () => {
    const s = initializeGame();
    expect(targets(s, 'g1')).toEqual(['f3', 'h3']);
    expect(targets(s, 'a1')).toEqual([]);
    expect(targets(s, 'c1')).toEqual([]);
    expect(targets(s, 'd1')).toEqual([]);
    expect(targets(parseFen('k7/8/8/8/3Q4/8/8/7K w - - 0 1'), 'd4')).toHaveLength(27);
  });

  it('không đi nước để Vua mình bị chiếu; quân bị ghim không được rời đường ghim', () => {
    const pinned = parseFen('4r2k/8/8/8/8/8/4B3/4K3 w - - 0 1');
    expect(targets(pinned, 'e2')).toEqual([]);
    expect(validateMove(pinned, mv('e2d3'))).toBe('ILLEGAL_MOVE');
    const kings = parseFen('8/8/8/3k4/8/3K4/P7/8 w - - 0 1');
    expect(targets(kings, 'd3')).toEqual(['c2', 'c3', 'd2', 'e2', 'e3']); // hai Vua không đứng cạnh nhau
  });

  it('đang bị chiếu thì phải hóa giải', () => {
    const s = parseFen('4k3/8/8/8/8/8/4r3/R3K3 w - - 0 1');
    expect(isCheck(s)).toBe(true);
    expect(isSquareAttacked(s, sq('e1'), 'black')).toBe(true);
    expect(getLegalMoves(s).map((m) => m.piece)).toEqual(['K', 'K', 'K']); // ăn Xe, hoặc né sang d1, f1
    expect(legal(s, 'a1a2')).toBe(false);
  });

  it('mã lỗi', () => {
    const s = initializeGame();
    const before = snapshotOf(s);
    expect(makeMove(s, mv('e2e5'))).toEqual({ ok: false, error: 'ILLEGAL_MOVE' });
    expect(makeMove(s, mv('e7e5'))).toEqual({ ok: false, error: 'NOT_YOUR_PIECE' });
    expect(makeMove(s, mv('e4e5'))).toEqual({ ok: false, error: 'NO_PIECE' });
    expect(makeMove(s, { from: sq('e2'), to: { x: 4, y: 8 } })).toEqual({ ok: false, error: 'INVALID_SQUARE' });
    expect(s).toEqual(before);
  });
});

describe('nước đi đặc biệt', () => {
  const castleFen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';

  it('nhập thành hai cánh, Xe sang bên kia Vua', () => {
    const s = parseFen(castleFen);
    expect(targets(s, 'e1')).toEqual(['c1', 'd1', 'f1', 'g1']);
    const short = play(s, 'e1g1');
    expect(pieceAt(short, sq('g1'))).toMatchObject({ type: 'K' });
    expect(pieceAt(short, sq('f1'))).toMatchObject({ type: 'R' });
    expect(pieceAt(short, sq('h1'))).toBeNull();
    expect(short.castling).toEqual({ K: false, Q: false, k: true, q: true });
    const long = play(short, 'e8c8');
    expect(pieceAt(long, sq('c8'))).toMatchObject({ type: 'K' });
    expect(pieceAt(long, sq('d8'))).toMatchObject({ type: 'R' });
    expect(long.history.at(-1)!.move.kind).toBe('castle_queen');
  });

  it('mất quyền khi Vua hoặc Xe đã đi, kể cả khi quay về chỗ cũ', () => {
    const s = play(parseFen(castleFen), 'h1g1', 'a8b8', 'g1h1', 'b8a8');
    expect(s.castling).toEqual({ K: false, Q: true, k: true, q: false });
    expect(targets(s, 'e1')).toEqual(['c1', 'd1', 'f1']);
    const kingMoved = play(parseFen(castleFen), 'e1f1', 'h7h6', 'f1e1', 'h6h5');
    expect(targets(kingMoved, 'e1')).toEqual(['d1', 'f1']);
  });

  it('không nhập thành khi đang bị chiếu, đi qua ô bị tấn công, hoặc có quân chắn; Xe bị tấn công thì vẫn được', () => {
    expect(targets(parseFen('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1'), 'e1')).not.toContain('g1'); // đang bị chiếu
    expect(targets(parseFen('4k3/8/8/8/8/5r2/8/R3K2R w KQ - 0 1'), 'e1')).toEqual(['c1', 'd1', 'd2', 'e2']); // f1 bị tấn công
    expect(targets(parseFen('4k3/8/8/8/8/8/8/RN2K2R w KQ - 0 1'), 'e1')).not.toContain('c1'); // b1 có quân
    const rookAttacked = parseFen('4k3/8/8/8/8/8/7r/R3K2R w KQ - 0 1'); // h1 bị tấn công, g1 và f1 thì không
    expect(targets(rookAttacked, 'e1')).toContain('c1');
    const bAttacked = parseFen('1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1'); // b1 bị tấn công: vẫn nhập thành cánh Hậu được
    expect(targets(bAttacked, 'e1')).toContain('c1');
    const rookTaken = play(parseFen('4k3/8/8/8/8/8/6n1/R3K2R b KQ - 0 1'), 'g2e3', 'a1a2', 'e3g2');
    expect(rookTaken.castling.K).toBe(true);
    expect(play(parseFen('4k3/8/8/8/8/6n1/8/R3K2R b KQ - 0 1'), 'g3h1').castling).toEqual({ K: false, Q: true, k: false, q: false });
  });

  it('bắt tốt qua đường: chỉ ngay sau nước tiến hai ô, loại Tốt bị bắt', () => {
    const s = play(initializeGame(), 'e2e4', 'a7a6', 'e4e5', 'd7d5');
    expect(s.enPassant).toEqual(sq('d6'));
    expect(targets(s, 'e5')).toEqual(['d6', 'e6']);
    const taken = play(s, 'e5d6');
    expect(pieceAt(taken, sq('d5'))).toBeNull();
    expect(pieceAt(taken, sq('d6'))).toMatchObject({ side: 'white', type: 'P' });
    expect(taken.history.at(-1)).toMatchObject({ move: { kind: 'en_passant', capture: true }, captured: { side: 'black', type: 'P' } });
    const late = play(s, 'h2h3', 'h7h6');
    expect(targets(late, 'e5')).toEqual(['e6']);
  });

  it('bắt tốt qua đường không được để lộ Vua', () => {
    // Vua trắng a5, Tốt trắng b5, Tốt đen vừa đi c7c5, Xe đen h5: bắt qua đường sẽ mở hàng 5.
    const s = play(parseFen('8/2p5/8/KP5r/8/8/8/7k b - - 0 1'), 'c7c5');
    expect(s.enPassant).toEqual(sq('c6'));
    expect(targets(s, 'b5')).toEqual(['b6']);
  });

  it('phong cấp: bắt buộc chọn quân, có hiệu lực ngay', () => {
    const s = parseFen('3n3k/4P3/8/8/8/8/8/K7 w - - 0 1');
    expect(validateMove(s, mv('e7e8'))).toBe('PROMOTION_REQUIRED');
    expect(validateMove(s, { ...mv('e7e8'), promotion: 'K' as 'Q' })).toBe('PROMOTION_REQUIRED');
    expect(getLegalMoves(s, sq('e7'))).toHaveLength(8); // 2 đích × 4 loại quân
    const queen = play(s, 'e7e8q');
    expect(pieceAt(queen, sq('e8'))).toMatchObject({ side: 'white', type: 'Q' });
    expect(queen.history.at(-1)!.givesCheck).toBe(true); // Hậu mới chiếu Vua h8 ngay trong nước phong cấp
    const knight = play(s, 'e7d8n');
    expect(pieceAt(knight, sq('d8'))).toMatchObject({ side: 'white', type: 'N' });
    expect(knight.history.at(-1)!.captured).toMatchObject({ type: 'N', side: 'black' });
    expect(play(parseFen('7k/4P3/8/8/8/8/8/K7 w - - 0 1'), 'e7e8r').history.at(-1)!.givesCheck).toBe(true);
    expect(validateMove(initializeGame(), { ...mv('e2e4'), promotion: 'Q' })).toBe('ILLEGAL_MOVE');
  });
});

describe('kết thúc ván', () => {
  it('chiếu hết (fool’s mate) và không cho đi tiếp', () => {
    const s = play(initializeGame(), 'f2f3', 'e7e5', 'g2g4', 'd8h4');
    expect(isCheckmate(s)).toBe(true);
    expect(s.result).toEqual({ winner: 'black', reason: 'checkmate' });
    expect(makeMove(s, mv('a2a3'))).toEqual({ ok: false, error: 'GAME_FINISHED' });
    expect(getLegalMoves(s)).toEqual([]);
  });

  it('hết nước đi mà không bị chiếu: hòa', () => {
    const s = play(parseFen('7k/5Q2/8/8/8/8/8/K7 w - - 0 1'), 'f7g6');
    expect(isStalemate(s)).toBe(true);
    expect(s.result).toEqual({ winner: null, reason: 'stalemate' });
  });

  it('thế cờ chết do thiếu quân', () => {
    const dead = (fen: string) => isDeadPosition(parseFen(fen));
    expect(dead('k7/8/8/8/8/8/8/K7 w - - 0 1')).toBe(true);
    expect(dead('k7/8/8/8/8/8/8/KB6 w - - 0 1')).toBe(true);
    expect(dead('k7/8/8/8/8/8/8/KN6 w - - 0 1')).toBe(true);
    expect(dead('kb6/8/8/8/8/8/8/K1B5 w - - 0 1')).toBe(true); // b8 và c1 đều là ô tối
    expect(dead('kb6/8/8/8/8/8/8/KB6 w - - 0 1')).toBe(false); // hai Tượng khác màu ô
    expect(dead('kn6/8/8/8/8/8/8/KN6 w - - 0 1')).toBe(false);
    expect(dead('k7/8/8/8/8/8/P7/K7 w - - 0 1')).toBe(false);
    expect(play(parseFen('k7/8/8/8/8/8/1p6/K7 w - - 0 1'), 'a1b2').result).toEqual({ winner: null, reason: 'dead_position' });
  });

  const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];

  it('lặp 3 lần: có quyền xin hòa; lặp 5 lần: hòa tự động', () => {
    let s = play(initializeGame(), ...shuffle);
    expect(checkRepetition(s)).toBe(2);
    expect(getDrawClaim(s)).toBeNull();
    expect(() => claimDraw(s)).toThrow(ChessError);
    s = play(s, ...shuffle);
    expect(s.result).toBeNull();
    expect(getDrawClaim(s)).toBe('threefold_repetition');
    expect(claimDraw(s).result).toEqual({ winner: null, reason: 'threefold_repetition' });
    s = play(s, ...shuffle, ...shuffle.slice(0, 3));
    expect(s.result).toBeNull();
    s = play(s, shuffle[3]!);
    expect(s.result).toEqual({ winner: null, reason: 'fivefold_repetition' });
  });

  it('khóa thế cờ: phân biệt lượt đi, quyền nhập thành và khả năng bắt tốt qua đường', () => {
    const s = initializeGame();
    expect(getPositionKey(s)).not.toBe(getPositionKey({ ...s, turn: 'black' }));
    expect(getPositionKey(s)).not.toBe(getPositionKey({ ...s, castling: { ...s.castling, K: false } }));
    // e2e4 không có Tốt đen nào bắt được: ô e3 không tính vào khóa.
    expect(getPositionKey(play(s, 'e2e4'))).toBe(getPositionKey({ ...play(s, 'e2e4'), enPassant: null }));
    const capturable = play(s, 'e2e4', 'a7a6', 'e4e5', 'd7d5');
    expect(getPositionKey(capturable)).not.toBe(getPositionKey({ ...capturable, enPassant: null }));
  });

  it('50 nước: có quyền xin hòa; 75 nước: hòa tự động; đi Tốt hoặc ăn quân thì đếm lại', () => {
    const at = (clock: number) => parseFen(`4k3/8/8/8/8/8/R7/4K3 w - - ${clock} 60`);
    expect(getDrawClaim(at(99))).toBeNull();
    expect(getDrawClaim(play(at(99), 'a2a3'))).toBe('fifty_moves');
    expect(play(at(148), 'a2a3').result).toBeNull();
    expect(play(at(149), 'a2a3').result).toEqual({ winner: null, reason: 'seventy_five_moves' });
    expect(play(parseFen('4k3/8/8/8/8/8/P7/4K3 w - - 80 60'), 'a2a3').halfmoveClock).toBe(0);
    expect(play(parseFen('4k3/8/8/8/8/8/R6p/4K3 w - - 80 60'), 'a2h2').halfmoveClock).toBe(0);
    expect(play(at(10), 'a2a3', 'e8d8').fullmoveNumber).toBe(61);
  });

  it('chiếu hết được ưu tiên hơn luật 75 nước', () => {
    const s = play(parseFen('7k/8/5KQ1/8/8/8/8/8 w - - 149 90'), 'g6g7');
    expect(s.result).toEqual({ winner: 'white', reason: 'checkmate' });
  });

  it('đầu hàng, hết giờ, hòa thỏa thuận', () => {
    const s = initializeGame();
    expect(forfeit(s, 'white', 'resignation').result).toEqual({ winner: 'black', reason: 'resignation' });
    expect(agreeDraw(s).result).toEqual({ winner: null, reason: 'agreement' });
    // Hết giờ nhưng đối phương chỉ còn Vua: hòa.
    const bare = parseFen('k7/8/8/8/8/8/8/KQ6 w - - 0 1');
    expect(canPossiblyMate(bare, 'black')).toBe(false);
    expect(forfeit(bare, 'white', 'timeout').result).toEqual({ winner: null, reason: 'timeout' });
    expect(forfeit(bare, 'black', 'timeout').result).toEqual({ winner: 'white', reason: 'timeout' });
    expect(() => agreeDraw(agreeDraw(s))).toThrow(ChessError);
  });
});

describe('hoàn tác', () => {
  it('khôi phục đúng mọi thứ qua các ván ngẫu nhiên (nhập thành, phong cấp, bắt tốt qua đường)', () => {
    const kinds = new Set<string>();
    for (const fen of [INITIAL_FEN, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1']) {
      for (let seed = 1; seed <= 6; seed++) {
        const rng = seededRng(seed);
        let s = parseFen(fen);
        for (let ply = 0; ply < 120 && !s.result; ply++) {
          const moves = getLegalMoves(s);
          const move = moves[Math.floor(rng() * moves.length)]!;
          const before = snapshotOf(s);
          const outcome = makeMove(s, move);
          if (!outcome.ok) throw new Error(outcome.error);
          kinds.add(move.promotion ? 'promotion' : move.kind);
          expect(s).toEqual(before); // state cũ không bị sửa
          expect({ ...undoMove(outcome.state), version: s.version }).toEqual(before);
          s = outcome.state;
        }
      }
    }
    for (const kind of ['castle_king', 'double', 'normal', 'promotion']) expect(kinds).toContain(kind);
    expect(undoMove(initializeGame())).toEqual(initializeGame());
  });

  it('hoàn tác bắt tốt qua đường, nhập thành cánh Hậu và nước chiếu hết', () => {
    const cases: [GameState, string][] = [
      [play(initializeGame(), 'e2e4', 'a7a6', 'e4e5', 'd7d5'), 'e5d6'],
      [parseFen('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 3 9'), 'e1c1'],
      [play(initializeGame(), 'f2f3', 'e7e5', 'g2g4'), 'd8h4'],
    ];
    for (const [before, move] of cases) {
      const snapshot = snapshotOf(before);
      const after = play(before, move);
      expect({ ...undoMove(after), version: before.version }).toEqual(snapshot);
    }
  });
});
