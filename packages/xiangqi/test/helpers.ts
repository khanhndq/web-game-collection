import { DEFAULT_RULES, makeMove, parseFen } from '../src';
import type { GameState, Move, Ruleset } from '../src';

/** Dựng thế cờ từ FEN (phải có đủ hai Tướng). */
export function position(fen: string, rules: Partial<Ruleset> = {}): GameState {
  return parseFen(fen, { ...DEFAULT_RULES, ...rules });
}

export function mv(fx: number, fy: number, tx: number, ty: number): Move {
  return { from: { x: fx, y: fy }, to: { x: tx, y: ty } };
}

export function play(state: GameState, ...moves: Move[]): GameState {
  for (const move of moves) {
    const outcome = makeMove(state, move);
    if (!outcome.ok) throw new Error(`Nước đi bị từ chối: ${outcome.error} ${JSON.stringify(move)}`);
    state = outcome.state;
  }
  return state;
}

/** Bản sao sâu của state (state chỉ gồm dữ liệu JSON). */
export function snapshotOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function seededRng(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/**
 * Dựng thế cờ từ { '4,0': 'k', '4,9': 'K' }: khóa là "x,y", giá trị là chữ FEN (hoa = Đỏ, thường = Đen).
 */
export function setup(
  pieces: Record<string, string>,
  options: { turn?: 'red' | 'black'; noCapturePly?: number; rules?: Partial<Ruleset> } = {},
): GameState {
  const rows = Array.from({ length: 10 }, (_, y) => {
    let out = '';
    let empty = 0;
    for (let x = 0; x < 9; x++) {
      const piece = pieces[`${x},${y}`];
      if (!piece) {
        empty++;
        continue;
      }
      if (empty) out += empty;
      empty = 0;
      out += piece;
    }
    return empty ? out + empty : out;
  });
  const fen = `${rows.join('/')} ${options.turn === 'black' ? 'b' : 'w'} - - ${options.noCapturePly ?? 0} 1`;
  return position(fen, options.rules);
}
