import { useCallback, useEffect, useState } from 'react';
import { play } from '../lib/audio';
import { oneOf, usePersistentState } from '../lib/storage';

export const MODES = ['bot', 'local'] as const;
export type Mode = (typeof MODES)[number];
export const LEVELS = ['easy', 'medium', 'hard'] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_NAMES: Record<Level, string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };

/** Phần luật mà khung ván đấu cần biết. Khai báo ở cấp module để tham chiếu không đổi giữa các lần render. */
export interface MatchRules<S, M, Side extends string> {
  /** Tiền tố khóa localStorage, ví dụ 'chess'. */
  key: string;
  /** Hai bên, bên đi trước đứng đầu. */
  sides: readonly [Side, Side];
  create: () => S;
  turn: (state: S) => Side;
  finished: (state: S) => boolean;
  /** State sau nước đi, hoặc null nếu nước đi không hợp lệ. */
  apply: (state: S, move: M) => S | null;
}

/** Thời gian tối thiểu trước khi máy đi, để người chơi kịp thấy nước của mình. */
const BOT_MIN_DELAY_MS = 500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Trạng thái một ván đấu ngoại tuyến: dòng thời gian các thế cờ (hoàn tác / đi lại),
 * chế độ chơi, và lượt của máy.
 */
export function useMatch<S, M, Side extends string>(
  rules: MatchRules<S, M, Side>,
  askBot: (state: S, level: Level) => Promise<M | null>,
) {
  const [mode, setMode] = usePersistentState<Mode>(`${rules.key}.mode`, 'bot', oneOf(MODES));
  const [level, setLevel] = usePersistentState<Level>(`${rules.key}.difficulty`, 'medium', oneOf(LEVELS));
  const [humanSide, setHumanSideRaw] = usePersistentState<Side>(`${rules.key}.side`, rules.sides[0], oneOf(rules.sides));
  const [timeline, setTimeline] = useState(() => ({ states: [rules.create()], index: 0, game: 0 }));
  const [thinking, setThinking] = useState(false);

  const { states, index } = timeline;
  const state = states[index]!;
  const finished = rules.finished(state);
  const botTurn = mode === 'bot' && !finished && rules.turn(state) !== humanSide;

  /** Nối `next` vào sau thế cờ hiện tại (bỏ các nước đã hoàn tác). Có `from` thì chỉ nối khi bàn chưa đổi. */
  const push = useCallback((next: S, from?: S) => {
    setTimeline((current) => {
      if (from !== undefined && current.states[current.index] !== from) return current;
      return { ...current, states: [...current.states.slice(0, current.index + 1), next], index: current.index + 1 };
    });
  }, []);

  const newGame = useCallback(() => {
    setTimeline((current) => ({ states: [rules.create()], index: 0, game: current.game + 1 }));
  }, [rules]);

  useEffect(() => {
    if (!botTurn) {
      setThinking(false);
      return;
    }
    let cancelled = false;
    setThinking(true);
    const started = performance.now();
    askBot(state, level)
      .then(async (move) => {
        await sleep(Math.max(0, BOT_MIN_DELAY_MS - (performance.now() - started)));
        if (cancelled || !move) return;
        const next = rules.apply(state, move);
        if (next) push(next, state);
      })
      .catch((err: unknown) => console.error('Bot lỗi:', err))
      .finally(() => !cancelled && setThinking(false));
    return () => {
      cancelled = true;
    };
  }, [botTurn, state, level, askBot, rules, push]);

  // Đấu máy: hoàn tác / đi lại luôn dừng ở lượt của người chơi.
  const stopsAt = (s: S) => mode === 'local' || rules.turn(s) === humanSide;
  let undoTo = -1;
  for (let i = index - 1; i >= 0 && undoTo < 0; i--) if (stopsAt(states[i]!)) undoTo = i;
  let redoTo = -1;
  for (let i = index + 1; i < states.length && redoTo < 0; i++) {
    if (stopsAt(states[i]!) || i === states.length - 1) redoTo = i;
  }
  const goTo = (target: number) => target >= 0 && setTimeline((current) => ({ ...current, index: target }));

  return {
    state,
    /** Số nước đã đi tính tới thế cờ đang xem. */
    ply: index,
    /** Đổi sau mỗi ván mới, dùng làm layoutKey của bàn. */
    game: timeline.game,
    mode,
    setMode,
    level,
    setLevel,
    humanSide,
    setHumanSide: (side: Side) => {
      setHumanSideRaw(side);
      newGame();
    },
    finished,
    thinking,
    /** Bên được phép đi bằng tay lúc này; null = khóa bàn. */
    actor: finished || botTurn ? null : rules.turn(state),
    play: (move: M): boolean => {
      if (finished || botTurn) return false;
      const next = rules.apply(state, move);
      if (next) push(next, state);
      return next !== null;
    },
    /** Ghi một thay đổi không phải nước đi (xin thua, xin hòa). */
    commit: (next: S) => push(next, state),
    canUndo: undoTo >= 0,
    undo: () => goTo(undoTo),
    canRedo: redoTo >= 0,
    redo: () => goTo(redoTo),
    newGame,
  };
}

export type Match<S, M, Side extends string> = ReturnType<typeof useMatch<S, M, Side>>;

export interface Status {
  text: string;
  tone: 'turn' | 'win' | 'lose' | 'draw';
}

export function describeStatus<Side extends string>(info: {
  mode: Mode;
  humanSide: Side;
  names: Record<Side, string>;
  turn: Side;
  thinking: boolean;
  /** Bên đến lượt đang bị chiếu. */
  check?: boolean;
  /** null khi ván đang diễn ra. Trong `reason`, "{loser}" được thay bằng tên bên thua. */
  result: { winner: Side | null; reason: string } | null;
}): Status {
  const { mode, humanSide, names, result } = info;
  if (result) {
    const { winner } = result;
    if (winner === null) return { text: `Hòa — ${result.reason}`, tone: 'draw' };
    const loser = (Object.keys(names) as Side[]).find((side) => side !== winner)!;
    const reason = (loserName: string) => result.reason.replace('{loser}', loserName);
    if (mode === 'local') return { text: `${names[winner]} thắng — ${reason(names[loser])}`, tone: 'win' };
    return winner === humanSide
      ? { text: `Bạn thắng — ${reason('máy')}`, tone: 'win' }
      : { text: `Máy thắng — ${reason('bạn')}`, tone: 'lose' };
  }
  const check = info.check ? ' · Chiếu!' : '';
  if (mode === 'local') return { text: `Lượt của ${names[info.turn]}${check}`, tone: 'turn' };
  if (info.turn === humanSide) return { text: `Lượt của bạn${check}`, tone: 'turn' };
  return { text: `${info.thinking ? 'Máy đang nghĩ…' : 'Lượt của máy'}${check}`, tone: 'turn' };
}

/** Ô đang chọn, tự bỏ chọn khi thế cờ đổi. */
export function useSelection<S, P>(state: S) {
  const [selection, setSelection] = useState<{ state: S; at: P } | null>(null);
  const selected = selection && selection.state === state ? selection.at : null;
  // Xóa hẳn lựa chọn cũ, để hoàn tác quay về đúng thế cờ đó không làm nó hiện lại.
  useEffect(() => setSelection(null), [state]);
  const select = useCallback(
    (at: P | null) => {
      if (at !== null) play('select');
      setSelection(at === null ? null : { state, at });
    },
    [state],
  );
  return [selected, select] as const;
}
