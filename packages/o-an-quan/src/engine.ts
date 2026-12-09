// Engine Ô ăn quan thuần dữ liệu, dùng chung cho client, bot và server.
// Đặc tả: o-an-quan/luat-game.md. Không phụ thuộc UI, đồng hồ hay random.
//
// Khác đặc tả một điểm: không có hòa TURN_CYCLE. Vòng lặp vô hạn trong một lượt không thể xảy ra:
// khi rải tiếp, quân trên tay luôn đi một chiều nên cứ tối đa 5 ô dân lại phải đi qua một ô quan và
// để lại ở đó một dân; dân trong ô quan không bao giờ được bốc lại để rải, còn mỗi lần ăn thì bớt quân
// trên bàn. Số dân hữu hạn nên lượt nào cũng dừng (test "mọi lượt đều kết thúc" kiểm chứng điều này).

import type {
  Direction,
  ErrorCode,
  GameEvent,
  GameResult,
  GameState,
  Move,
  MoveOutcome,
  Pair,
  Pit,
  Player,
  ResultReason,
  Rules,
} from './types';

export const PIT_COUNT = 12;
export const QUAN_PITS: readonly number[] = [0, 6];
/** Ô dân của từng người: P1 ở hàng dưới, P2 ở hàng trên. */
export const PLAYER_PITS: Pair<readonly number[]> = [
  [7, 8, 9, 10, 11],
  [1, 2, 3, 4, 5],
];
export const TOTAL_DAN = 50;
export const TOTAL_QUAN = 2;

export const DEFAULT_RULES: Rules = {
  quanValue: 10,
  protectYoungQuan: false,
  minDanForQuan: 5,
  allowEmptyQuanAsGap: true,
  repetitionLimit: 3,
  turnLimit: 500,
};

export class OanquanError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = 'OanquanError';
  }
}

export function other(player: Player): Player {
  return player === 0 ? 1 : 0;
}

export function nextPit(index: number, dir: Direction): number {
  return (index + dir + PIT_COUNT) % PIT_COUNT;
}

export function isQuanPit(index: number): boolean {
  return index === 0 || index === 6;
}

/** Ô rỗng = không dân và không quan. */
export function isEmpty(pit: Pit): boolean {
  return pit.dan === 0 && pit.quan === 0;
}

export function isOwnDanPit(player: Player, index: number): boolean {
  return PLAYER_PITS[player].includes(index);
}

/** Ô `index` có được dùng làm ô cách (rỗng) để ăn ô kế tiếp không. */
export function isGapAllowed(index: number, state: GameState): boolean {
  if (!isEmpty(state.pits[index]!)) return false;
  return isQuanPit(index) ? state.rules.allowEmptyQuanAsGap : true;
}

/** Ô `index` có quân và được phép ăn (xét luật quan non). */
export function canCapture(index: number, state: GameState): boolean {
  const pit = state.pits[index]!;
  if (isEmpty(pit)) return false;
  const { protectYoungQuan, minDanForQuan } = state.rules;
  return !(protectYoungQuan && pit.quan === 1 && pit.dan < minDanForQuan);
}

export function isValidRules(rules: Rules): boolean {
  const okLimit = (v: number | null) => v === null || (Number.isInteger(v) && v > 0);
  return (
    (rules.quanValue === 5 || rules.quanValue === 10) &&
    (rules.minDanForQuan === 3 || rules.minDanForQuan === 5) &&
    typeof rules.protectYoungQuan === 'boolean' &&
    typeof rules.allowEmptyQuanAsGap === 'boolean' &&
    okLimit(rules.repetitionLimit) &&
    okLimit(rules.turnLimit)
  );
}

/** Điểm ròng: dân + quan quy đổi, trừ nợ của mình, cộng nợ đối thủ phải trả. */
export function calculateScores(state: GameState): Pair<number> {
  const raw = (p: Player) => state.capturedDan[p] + state.capturedQuan[p] * state.rules.quanValue;
  return [raw(0) - state.debt[0] + state.debt[1], raw(1) - state.debt[1] + state.debt[0]];
}

/** Khóa thế cờ đầu lượt: mọi ô, kho, nợ và người tới lượt; không gồm số lượt hay thời gian. */
export function getPositionKey(state: GameState): string {
  const pits = state.pits.map((p) => (p.quan ? `${p.dan}q` : `${p.dan}`)).join(',');
  return `${pits}|${state.capturedDan}|${state.capturedQuan}|${state.debt}|${state.currentPlayer}`;
}

export function getLegalMoves(state: GameState): Move[] {
  if (state.phase !== 'AWAIT_MOVE') return [];
  const moves: Move[] = [];
  for (const pit of PLAYER_PITS[state.currentPlayer]) {
    if (state.pits[pit]!.dan > 0) moves.push({ pit, dir: 1 }, { pit, dir: -1 });
  }
  return moves;
}

/** Trả về mã lỗi, hoặc null nếu nước đi hợp lệ. */
export function validateMove(state: GameState, player: Player, move: Move): ErrorCode | null {
  if (state.phase === 'FINISHED') return 'GAME_FINISHED';
  if (player !== state.currentPlayer) return 'NOT_YOUR_TURN';
  if (!move || !Number.isInteger(move.pit) || move.pit < 0 || move.pit >= PIT_COUNT) return 'INVALID_MOVE';
  if (move.dir !== 1 && move.dir !== -1) return 'INVALID_MOVE';
  if (isQuanPit(move.pit) || !isOwnDanPit(player, move.pit)) return 'NOT_YOUR_PIT';
  if (state.pits[move.pit]!.dan === 0) return 'EMPTY_PIT';
  return null;
}

// ---------------------------------------------------------------- nội bộ
interface Ctx {
  s: GameState;
  /** null khi mô phỏng cho bot: không cần sự kiện. */
  events: GameEvent[] | null;
  /** false khi mô phỏng cho bot: bỏ qua đếm lặp thế cờ. */
  track: boolean;
}

function cloneState(state: GameState, copyRepetitions: boolean): GameState {
  return {
    ...state,
    pits: state.pits.map((p) => ({ dan: p.dan, quan: p.quan })),
    capturedDan: [state.capturedDan[0], state.capturedDan[1]],
    capturedQuan: [state.capturedQuan[0], state.capturedQuan[1]],
    debt: [state.debt[0], state.debt[1]],
    repetitions: copyRepetitions ? { ...state.repetitions } : state.repetitions,
  };
}

function bothQuanPitsEmpty(s: GameState): boolean {
  return QUAN_PITS.every((i) => isEmpty(s.pits[i]!));
}

function finish(ctx: Ctx, result: GameResult): void {
  ctx.s.phase = 'FINISHED';
  ctx.s.result = result;
  ctx.events?.push({ type: 'GAME_END', result });
}

/** Thu dân còn lại trên 5 ô của mỗi bên về kho bên đó rồi tính điểm. */
function finalizeByScore(ctx: Ctx, reason: ResultReason): void {
  const { s } = ctx;
  const collected: Pair<number> = [0, 0];
  for (const player of [0, 1] as const) {
    for (const index of PLAYER_PITS[player]) {
      collected[player] += s.pits[index]!.dan;
      s.pits[index]!.dan = 0;
    }
    s.capturedDan[player] += collected[player];
  }
  ctx.events?.push({ type: 'SETTLE', collected });
  const scores = calculateScores(s);
  const winner = scores[0] === scores[1] ? 'DRAW' : scores[0] > scores[1] ? 0 : 1;
  finish(ctx, { winner, reason, scores, settled: true });
}

/** Hòa kỹ thuật: không thu quân, điểm hiện tại chỉ để tham khảo. */
function technicalDraw(ctx: Ctx, reason: ResultReason): void {
  finish(ctx, { winner: 'DRAW', reason, scores: calculateScores(ctx.s), settled: false });
}

/** Đầu lượt: xét kết thúc, xuất quân / vay dân nếu 5 ô của người đi đều rỗng, rồi đếm lặp thế cờ. */
function prepare(ctx: Ctx): void {
  const { s } = ctx;
  if (bothQuanPitsEmpty(s)) return finalizeByScore(ctx, 'BOTH_QUAN_EMPTY');
  if (s.rules.turnLimit !== null && s.turnNumber >= s.rules.turnLimit) return technicalDraw(ctx, 'TURN_LIMIT');

  const player = s.currentPlayer;
  const opponent = other(player);
  if (PLAYER_PITS[player].every((i) => s.pits[i]!.dan === 0)) {
    const own = Math.min(5, s.capturedDan[player]);
    const borrowed = 5 - own;
    // Không đủ dân trong cả hai kho: không tạo thêm quân, không rải một phần.
    if (s.capturedDan[opponent] < borrowed) return finalizeByScore(ctx, 'REFILL_IMPOSSIBLE');
    s.capturedDan[player] -= own;
    s.capturedDan[opponent] -= borrowed;
    s.debt[player] += borrowed;
    for (const index of PLAYER_PITS[player]) s.pits[index]!.dan = 1;
    ctx.events?.push({ type: 'REFILL', player, own, borrowed });
    if (borrowed > 0) ctx.events?.push({ type: 'LOAN', from: opponent, to: player, amount: borrowed });
  }

  if (ctx.track) {
    const key = getPositionKey(s);
    const count = (s.repetitions[key] ?? 0) + 1;
    s.repetitions[key] = count;
    if (s.rules.repetitionLimit !== null && count >= s.rules.repetitionLimit) {
      return technicalDraw(ctx, 'THREEFOLD_REPEAT');
    }
  }
}

function capturePit(ctx: Ctx, index: number, player: Player): void {
  const pit = ctx.s.pits[index]!;
  ctx.events?.push({ type: 'CAPTURE', pit: index, player, dan: pit.dan, quan: pit.quan });
  ctx.s.capturedDan[player] += pit.dan;
  ctx.s.capturedQuan[player] += pit.quan;
  pit.dan = 0;
  pit.quan = 0;
}

/** Chạy trọn một lượt (rải, rải tiếp, ăn liên hoàn) trên state đã clone trong ctx. */
function runTurn(ctx: Ctx, move: Move): void {
  const { s } = ctx;
  const player = s.currentPlayer;
  const dir = move.dir;
  let cursor = move.pit;
  let sowing = true;
  let hand = s.pits[cursor]!.dan;
  s.pits[cursor]!.dan = 0;
  ctx.events?.push({ type: 'PICKUP', pit: cursor, count: hand });

  for (;;) {
    while (hand > 0) {
      cursor = nextPit(cursor, dir);
      s.pits[cursor]!.dan += 1;
      hand -= 1;
      ctx.events?.push({ type: 'DROP', pit: cursor });
    }
    const a = nextPit(cursor, dir);
    const b = nextPit(a, dir);
    // Ô kế là ô dân có quân: bốc lên rải tiếp cùng chiều (chỉ khi chưa bắt đầu ăn).
    if (sowing && !isQuanPit(a) && s.pits[a]!.dan > 0) {
      cursor = a;
      hand = s.pits[a]!.dan;
      s.pits[a]!.dan = 0;
      ctx.events?.push({ type: 'PICKUP', pit: a, count: hand });
      continue;
    }
    // Ô kế rỗng, ô sau đó có quân được phép ăn: ăn, rồi xét tiếp cặp kế (ăn liên hoàn).
    if (isGapAllowed(a, s) && canCapture(b, s)) {
      capturePit(ctx, b, player);
      cursor = b;
      sowing = false;
      if (bothQuanPitsEmpty(s)) {
        s.turnNumber += 1;
        return finalizeByScore(ctx, 'BOTH_QUAN_EMPTY');
      }
      continue;
    }
    break;
  }

  s.turnNumber += 1;
  s.currentPlayer = other(player);
  ctx.events?.push({ type: 'TURN_END', player });
  prepare(ctx);
}

// ---------------------------------------------------------------- API
/** Khởi tạo ván: 10 ô dân × 5 dân, 2 ô quan × 1 quan, và chuẩn bị lượt đầu. */
export function createGame(rules: Rules = DEFAULT_RULES, firstPlayer: Player = 0): GameState {
  if (!isValidRules(rules) || (firstPlayer !== 0 && firstPlayer !== 1)) throw new OanquanError('INVALID_RULES');
  const state: GameState = {
    pits: Array.from({ length: PIT_COUNT }, (_, i): Pit => (isQuanPit(i) ? { dan: 0, quan: 1 } : { dan: 5, quan: 0 })),
    capturedDan: [0, 0],
    capturedQuan: [0, 0],
    debt: [0, 0],
    currentPlayer: firstPlayer,
    firstPlayer,
    turnNumber: 0,
    rules: { ...rules },
    phase: 'AWAIT_MOVE',
    repetitions: {},
    result: null,
    version: 0,
  };
  prepare({ s: state, events: null, track: true });
  return state;
}

/**
 * Chuẩn bị lượt cho người đang đi trên một state bất kỳ (xét kết thúc, xuất quân, lặp thế).
 * applyMove đã tự gọi; hàm này dành cho việc dựng state từ dữ liệu ngoài và cho test.
 */
export function prepareTurn(state: GameState): { state: GameState; events: GameEvent[] } {
  const ctx: Ctx = { s: cloneState(state, true), events: [], track: true };
  if (ctx.s.phase !== 'FINISHED') prepare(ctx);
  return { state: ctx.s, events: ctx.events! };
}

/** Tính toàn bộ một lượt. Nước sai trả mã lỗi và không đụng tới state cũ. */
export function applyMove(state: GameState, move: Move, player: Player = state.currentPlayer): MoveOutcome {
  const error = validateMove(state, player, move);
  if (error) return { ok: false, error };
  const ctx: Ctx = { s: cloneState(state, true), events: [], track: true };
  ctx.s.version += 1;
  runTurn(ctx, move);
  return { ok: true, state: ctx.s, events: ctx.events! };
}

/** Bản nhẹ của applyMove cho bot: không sinh sự kiện, không đếm lặp thế cờ. Nước đi phải hợp lệ. */
export function simulateMove(state: GameState, move: Move): GameState {
  const ctx: Ctx = { s: cloneState(state, false), events: null, track: false };
  runTurn(ctx, move);
  return ctx.s;
}

/** `loser` thua vì đầu hàng, hết giờ hoặc bỏ trận; không thu quân để đổi kết quả. */
export function forfeit(state: GameState, loser: Player, reason: 'RESIGN' | 'TIMEOUT' | 'DISCONNECT'): MoveOutcome {
  if (state.phase === 'FINISHED') return { ok: false, error: 'GAME_FINISHED' };
  const ctx: Ctx = { s: cloneState(state, true), events: [], track: true };
  ctx.s.version += 1;
  finish(ctx, { winner: other(loser), reason, scores: calculateScores(ctx.s), settled: false });
  return { ok: true, state: ctx.s, events: ctx.events! };
}

/** Tái dựng ván từ danh sách nước đi; ném OanquanError nếu có nước không hợp lệ. */
export function replayGame(
  rules: Rules,
  firstPlayer: Player,
  moves: readonly Move[],
): { state: GameState; events: GameEvent[] } {
  let state = createGame(rules, firstPlayer);
  const events: GameEvent[] = [];
  for (const move of moves) {
    const outcome = applyMove(state, move);
    if (!outcome.ok) throw new OanquanError(outcome.error);
    state = outcome.state;
    events.push(...outcome.events);
  }
  return { state, events };
}

/** Kiểm tra bảo toàn quân và điểm; ném Error nếu state hỏng. */
export function assertInvariants(state: GameState): void {
  const fail = (message: string): never => {
    throw new Error(`Invariant: ${message}`);
  };
  if (state.pits.length !== PIT_COUNT) fail('phải có đúng 12 ô');
  const values = [...state.pits.map((p) => p.dan), ...state.capturedDan, ...state.capturedQuan, ...state.debt];
  if (values.some((v) => !Number.isInteger(v) || v < 0)) fail('số quân/nợ phải là số nguyên không âm');
  state.pits.forEach((pit, i) => {
    if (pit.quan !== 0 && (pit.quan !== 1 || !isQuanPit(i))) fail(`quan sai chỗ ở ô ${i}`);
  });
  const dan = state.pits.reduce((sum, p) => sum + p.dan, 0) + state.capturedDan[0] + state.capturedDan[1];
  if (dan !== TOTAL_DAN) fail(`tổng dân = ${dan}, phải là ${TOTAL_DAN}`);
  const quan = state.pits.reduce((sum, p) => sum + p.quan, 0) + state.capturedQuan[0] + state.capturedQuan[1];
  if (quan !== TOTAL_QUAN) fail(`tổng quan = ${quan}, phải là ${TOTAL_QUAN}`);
  const [a, b] = calculateScores(state);
  const onBoard = state.pits.reduce((sum, p) => sum + p.dan + p.quan * state.rules.quanValue, 0);
  if (a + b + onBoard !== TOTAL_DAN + TOTAL_QUAN * state.rules.quanValue) fail('tổng điểm không bảo toàn');
  if ((state.phase === 'FINISHED') !== (state.result !== null)) fail('phase và result không khớp');
}
