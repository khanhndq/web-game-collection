import {
  applyMove,
  createGame,
  DEFAULT_RULES,
  type Difficulty,
  type Direction,
  type GameEvent,
  type GameState,
  type Player,
  type Rules,
} from '@vnplay/o-an-quan';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Manifest, spriteUrl, useManifest } from '../lib/assets';
import { play } from '../lib/audio';
import { oneOf, usePersistentState } from '../lib/storage';
import { AudioButtons, Dialog, IconButton, Segmented } from '../ui/controls';
import { directionFor, OanquanBoard } from './OanquanBoard';
import { useBot } from './useBot';
import {
  applyEvent,
  type BoardView,
  eventDuration,
  type PitBoard,
  type PitInfo,
  quanByAfter,
  type Snapshot,
  type Speed,
  viewOf,
  viewScores,
} from './view';

const MODES = ['bot', 'local'] as const;
type Mode = (typeof MODES)[number];
const LEVELS = ['easy', 'medium', 'hard'] as const;
const LEVEL_NAMES: Record<Difficulty, string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };
const FIRST = ['you', 'bot'] as const;
type First = (typeof FIRST)[number];
const SPEEDS = ['slow', 'normal', 'fast'] as const;
const QUAN_VALUES = ['10', '5'] as const;
const YOUNG_QUAN = ['off', '3', '5'] as const;
type YoungQuan = (typeof YOUNG_QUAN)[number];
const GAP = ['yes', 'no'] as const;

/** Đấu máy: người chơi luôn ngồi hàng dưới (P1). */
const HUMAN: Player = 0;
/** Nghỉ một nhịp trước khi máy bốc quân, để người chơi kịp nhìn bàn. */
const BOT_MIN_DELAY_MS = 600;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Playback {
  events: GameEvent[];
  /** Số sự kiện đã phát. */
  index: number;
  view: BoardView;
  mover: Player;
}

export function OanquanScreen({ onHome }: { onHome: () => void }) {
  const { manifest, error } = useManifest<PitBoard>('o-an-quan');
  if (error) return <p className="screen-message">Không tải được dữ liệu game: {error}</p>;
  if (!manifest) return <p className="screen-message">Đang tải…</p>;
  return <OanquanGame manifest={manifest} onHome={onHome} />;
}

function OanquanGame({ manifest, onHome }: { manifest: Manifest<PitBoard>; onHome: () => void }) {
  const [mode, setMode] = usePersistentState<Mode>('oaq.mode', 'bot', oneOf(MODES));
  const [difficulty, setDifficulty] = usePersistentState<Difficulty>('oaq.difficulty', 'medium', oneOf(LEVELS));
  const [first, setFirst] = usePersistentState<First>('oaq.first', 'you', oneOf(FIRST));
  const [speed, setSpeed] = usePersistentState<Speed>('oaq.speed', 'normal', oneOf(SPEEDS));
  const [quanValue, setQuanValue] = usePersistentState('oaq.quanValue', '10', oneOf(QUAN_VALUES));
  const [youngQuan, setYoungQuan] = usePersistentState<YoungQuan>('oaq.youngQuan', 'off', oneOf(YOUNG_QUAN));
  const [gap, setGap] = usePersistentState('oaq.emptyQuanGap', 'yes', oneOf(GAP));

  const rules = useMemo<Rules>(
    () => ({
      ...DEFAULT_RULES,
      quanValue: quanValue === '5' ? 5 : 10,
      protectYoungQuan: youngQuan !== 'off',
      minDanForQuan: youngQuan === '3' ? 3 : 5,
      allowEmptyQuanAsGap: gap === 'yes',
    }),
    [quanValue, youngQuan, gap],
  );
  const firstPlayer: Player = mode === 'bot' && first === 'bot' ? 1 : 0;

  /** Thế cờ chính thức (đã tính xong cả lượt); bàn đang vẽ có thể còn đang phát hoạt cảnh. */
  const [snap, setSnap] = useState<Snapshot>(() => ({ state: createGame(rules, firstPlayer), quanBy: [null, null] }));
  /** Các thế cờ trước mỗi lượt, để hoàn tác. */
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [thinking, setThinking] = useState(false);
  const [dialog, setDialog] = useState<'settings' | 'info' | null>(null);
  const askBot = useBot();

  const { state } = snap;
  const animating = playback !== null;
  const playing = state.phase === 'AWAIT_MOVE';
  const botTurn = mode === 'bot' && playing && state.currentPlayer !== HUMAN;
  const canPlay = playing && !animating && !botTurn ? state.currentPlayer : null;
  const view = playback ? playback.view : viewOf(snap);
  const scores = viewScores(view, rules.quanValue);

  const startGame = useCallback((nextRules: Rules, nextFirst: Player) => {
    setSnap({ state: createGame(nextRules, nextFirst), quanBy: [null, null] });
    setHistory([]);
    setPlayback(null);
    setSelected(null);
  }, []);
  const newGame = () => {
    play('start');
    startGame(rules, firstPlayer);
  };

  // Đổi luật hoặc người đi trước: bắt đầu ván mới với cấu hình mới.
  const [config, setConfig] = useState({ rules, firstPlayer });
  if (config.rules !== rules || config.firstPlayer !== firstPlayer) {
    setConfig({ rules, firstPlayer });
    startGame(rules, firstPlayer);
  }

  const commit = useCallback((from: Snapshot, pit: number, dir: Direction) => {
    const outcome = applyMove(from.state, { pit, dir });
    if (!outcome.ok) return;
    setHistory((past) => [...past, from]);
    setSnap({ state: outcome.state, quanBy: quanByAfter(from.quanBy, outcome.events) });
    setPlayback({ events: outcome.events, index: 0, view: viewOf(from), mover: from.state.currentPlayer });
    setSelected(null);
  }, []);

  // Phát lần lượt các sự kiện của lượt vừa đi.
  useEffect(() => {
    if (!playback) return;
    const { events, index } = playback;
    const wait = index === 0 ? 0 : eventDuration(events[index - 1]!, speed);
    const timer = setTimeout(() => {
      // Tiếng của sự kiện sắp hiện: bốc sỏi, thả từng viên, ăn quân.
      const event = events[index];
      if (event?.type === 'DROP') play('drop');
      else if (event?.type === 'CAPTURE') play('capture');
      else if (event?.type === 'PICKUP' || event?.type === 'REFILL') play('pickup');
      setPlayback((current) => {
        if (current !== playback) return current;
        if (index >= events.length) return null;
        const next = applyEvent(current.view, events[index]!, index + 1, rules.quanValue);
        return { ...current, index: index + 1, view: next };
      });
    }, wait);
    return () => clearTimeout(timer);
  }, [playback, speed, rules.quanValue]);

  // Lượt của máy
  useEffect(() => {
    if (!botTurn || animating) {
      setThinking(false);
      return;
    }
    let cancelled = false;
    setThinking(true);
    const started = performance.now();
    askBot(snap.state, difficulty)
      .then(async (move) => {
        await sleep(Math.max(0, BOT_MIN_DELAY_MS - (performance.now() - started)));
        if (!cancelled && move) commit(snap, move.pit, move.dir);
      })
      .catch((err: unknown) => console.error('Bot lỗi:', err))
      .finally(() => !cancelled && setThinking(false));
    return () => {
      cancelled = true;
    };
  }, [botTurn, animating, snap, difficulty, askBot, commit]);

  const sow = (pit: number, dir: Direction) => {
    if (canPlay !== null) commit(snap, pit, dir);
  };

  // Hoàn tác về lượt gần nhất của người chơi (đấu máy thì bỏ luôn lượt của máy).
  let undoIndex = history.length - 1;
  while (undoIndex >= 0 && mode === 'bot' && history[undoIndex]!.state.currentPlayer !== HUMAN) undoIndex--;
  const canUndo = undoIndex >= 0 && !animating && !thinking;
  const undo = () => {
    if (!canUndo) return;
    play('undo');
    setSnap(history[undoIndex]!);
    setHistory(history.slice(0, undoIndex));
    setSelected(null);
  };

  const names: [string, string] = mode === 'bot' ? ['Bạn', `Máy (${LEVEL_NAMES[difficulty]})`] : ['Người chơi 1', 'Người chơi 2'];
  const status = describeStatus(state, mode, names, { animating, thinking, mover: playback?.mover ?? null });

  // Tín hiệu thắng / thua / hòa, phát một lần khi hoạt cảnh của lượt cuối chạy xong.
  const ended = !animating && state.result !== null;
  const wasEnded = useRef(ended);
  useEffect(() => {
    if (ended && !wasEnded.current) play(status.tone === 'turn' ? 'draw' : status.tone, { delay: 0.2 });
    wasEnded.current = ended;
  });
  const banner =
    mode !== 'bot' || !playing || animating
      ? null
      : thinking
        ? 'ui/thinking'
        : state.currentPlayer === HUMAN
          ? 'ui/turn_you'
          : 'ui/turn_opponent';
  const button = (name: string) => spriteUrl(manifest, `buttons/${name}`);
  const pitLabel = (pit: PitInfo) => {
    const owner = pit.index >= 7 ? names[0] : names[1];
    const order = pit.index >= 7 ? 12 - pit.index : pit.index;
    return `Ô ${order} từ trái sang của ${owner}, ${view.pits[pit.index]!.dan} dân`;
  };
  const activePlayer = animating ? playback.mover : playing ? state.currentPlayer : null;

  const playerStrip = (player: Player) => (
    <div className={`oaq-player${activePlayer === player ? ' is-active' : ''}`}>
      <strong className="oaq-name">{names[player]}</strong>
      <span className="oaq-store" key={view.capturedDan[player]}>
        <img src={spriteUrl(manifest, 'ui/stone_pile')} alt="" />
        {view.capturedDan[player]} dân
      </span>
      <span className="oaq-quans">
        {([0, 1] as const).map(
          (which) =>
            view.quanBy[which] === player && (
              <img
                key={which}
                src={spriteUrl(manifest, which === 0 ? 'quan/lotus' : 'quan/cloud')}
                alt={which === 0 ? 'Quan hoa sen' : 'Quan mây'}
              />
            ),
        )}
      </span>
      {view.debt[player] > 0 && <span className="oaq-debt">Nợ {view.debt[player]}</span>}
      <span className="oaq-score">{scores[player]} điểm</span>
    </div>
  );

  return (
    <main className="game-screen oaq">
      <header className="game-bar">
        <IconButton src={button('home')} label="Về sảnh" onClick={onHome} />
        <h1>Ô Ăn Quan</h1>
        <div className="game-bar-actions">
          <IconButton src={button('undo')} label="Hoàn tác" onClick={undo} disabled={!canUndo} />
          <IconButton src={button('restart')} label="Ván mới" onClick={newGame} />
          <IconButton src={button('settings')} label="Cài đặt" onClick={() => setDialog('settings')} />
          <IconButton src={button('info')} label="Luật chơi" onClick={() => setDialog('info')} />
          <AudioButtons game="o-an-quan" button={button} />
        </div>
      </header>

      <div className="game-layout">
        <section className="oaq-table">
          {playerStrip(1)}
          <OanquanBoard
            manifest={manifest}
            view={view}
            canPlay={canPlay}
            selected={selected}
            onSelect={setSelected}
            onSow={sow}
            pitLabel={pitLabel}
          />
          {playerStrip(0)}

          <p className="oaq-rotate-hint">Xoay ngang điện thoại để bàn chơi lớn hơn.</p>
          <div className="oaq-move-bar">
            {animating ? (
              <button type="button" className="secondary" onClick={() => setPlayback(null)}>
                Tua nhanh ⏩
              </button>
            ) : selected !== null && canPlay !== null ? (
              <>
                <button type="button" className="primary" onClick={() => sow(selected, directionFor(selected, 'left'))}>
                  ◀ Rải sang trái
                </button>
                <button type="button" className="primary" onClick={() => sow(selected, directionFor(selected, 'right'))}>
                  Rải sang phải ▶
                </button>
              </>
            ) : (
              <p className="oaq-prompt">
                {canPlay === null
                  ? playing
                    ? 'Chờ máy đi…'
                    : 'Ván đã kết thúc.'
                  : `${mode === 'bot' ? 'Chọn' : `${names[canPlay]}: chọn`} một ô có sỏi ở hàng ${canPlay === 0 ? 'dưới' : 'trên'}, rồi chọn chiều rải.`}
              </p>
            )}
          </div>
        </section>

        <aside className="side-panel">
          {banner ? (
            <img className="oaq-banner" src={spriteUrl(manifest, banner)} alt={status.text} />
          ) : (
            <div className={`status status-${status.tone}`}>
              <span>{status.text}</span>
            </div>
          )}
          <p className="visually-hidden" role="status" aria-live="polite">
            {status.text}
          </p>
          {status.detail && <p className="hint">{status.detail}</p>}
          {!playing && !animating && (
            <button type="button" className="primary" onClick={newGame}>
              Chơi lại
            </button>
          )}

          <Segmented
            label="Chế độ"
            value={mode}
            options={[
              { value: 'bot', label: 'Đấu với máy' },
              { value: 'local', label: 'Hai người' },
            ]}
            onChange={setMode}
          />
          {mode === 'bot' && (
            <>
              <Segmented
                label="Độ khó"
                value={difficulty}
                options={LEVELS.map((value) => ({ value, label: LEVEL_NAMES[value] }))}
                onChange={setDifficulty}
              />
              <Segmented
                label="Đi trước"
                value={first}
                options={[
                  { value: 'you', label: 'Bạn' },
                  { value: 'bot', label: 'Máy' },
                ]}
                onChange={setFirst}
              />
            </>
          )}
          <p className="hint">Chơi online với người khác: sắp có.</p>
          <p className="rule-line">
            Quan = <strong>{rules.quanValue} điểm</strong>
            {rules.protectYoungQuan && ` · Quan non (${rules.minDanForQuan} dân)`} · Lượt thứ {state.turnNumber + (playing ? 1 : 0)}
          </p>
        </aside>
      </div>

      {dialog === 'settings' && (
        <Dialog title="Cài đặt" onClose={() => setDialog(null)}>
          <div className="settings-list">
            <Segmented
              label="Tốc độ rải quân"
              value={speed}
              options={[
                { value: 'slow', label: 'Chậm' },
                { value: 'normal', label: 'Vừa' },
                { value: 'fast', label: 'Nhanh' },
              ]}
              onChange={setSpeed}
            />
            <Segmented
              label="Giá trị một quan"
              value={quanValue}
              options={[
                { value: '10', label: '10 điểm' },
                { value: '5', label: '5 điểm' },
              ]}
              onChange={setQuanValue}
            />
            <Segmented
              label="Quan non (ô quan còn quan chỉ bị ăn khi đủ số dân đi kèm)"
              value={youngQuan}
              options={[
                { value: 'off', label: 'Tắt' },
                { value: '3', label: 'Từ 3 dân' },
                { value: '5', label: 'Từ 5 dân' },
              ]}
              onChange={setYoungQuan}
            />
            <Segmented
              label="Ô quan rỗng được dùng làm ô cách để ăn"
              value={gap}
              options={[
                { value: 'yes', label: 'Có' },
                { value: 'no', label: 'Không' },
              ]}
              onChange={setGap}
            />
            <p className="hint">Đổi một trong ba luật trên sẽ bắt đầu ván mới.</p>
          </div>
        </Dialog>
      )}

      {dialog === 'info' && (
        <Dialog title="Luật chơi" onClose={() => setDialog(null)}>
          <ul className="rules">
            <li>
              Bàn có 10 ô dân (mỗi ô 5 dân) và 2 ô quan ở hai đầu (mỗi ô 1 quan). Dân = 1 điểm, quan ={' '}
              {rules.quanValue} điểm.
            </li>
            <li>
              Đến lượt, bạn chọn một ô có dân bên phía mình, bốc hết và rải lần lượt mỗi ô một dân theo chiều trái
              hoặc phải, kể cả vào ô quan.
            </li>
            <li>
              Rải xong, nếu ô kế tiếp là ô dân có quân thì bốc lên rải tiếp. Nếu ô kế tiếp là ô quan có quân thì hết
              lượt.
            </li>
            <li>
              Nếu ô kế tiếp rỗng và ô sau đó có quân thì <strong>ăn</strong> toàn bộ ô đó. Cứ cách một ô rỗng lại có ô
              có quân thì ăn tiếp (ăn liên hoàn). Hai ô rỗng liền nhau thì hết lượt.
            </li>
            <li>
              <strong>Quan non:</strong>{' '}
              {rules.protectYoungQuan
                ? `đang bật — ô quan còn quan chỉ bị ăn khi có từ ${rules.minDanForQuan} dân đi kèm.`
                : 'đang tắt — ô quan bị ăn như mọi ô khác. Có thể bật trong Cài đặt.'}
            </li>
            <li>
              <strong>Vay dân:</strong> đầu lượt mà cả 5 ô bên mình đều rỗng thì lấy 5 dân đã ăn rải lại mỗi ô một
              dân. Thiếu thì vay của đối thủ, cuối ván trả lại bằng điểm. Hai bên cộng lại không đủ 5 dân thì ván kết
              thúc.
            </li>
            <li>
              <strong>Kết thúc:</strong> khi cả hai ô quan hết sạch quân. Dân còn lại bên nào về bên đó; ai nhiều điểm
              hơn thì thắng.
            </li>
            <li>
              <strong>Hòa kỹ thuật:</strong> một thế cờ lặp lại {rules.repetitionLimit} lần, hoặc ván kéo dài quá{' '}
              {rules.turnLimit} lượt.
            </li>
          </ul>
        </Dialog>
      )}
    </main>
  );
}

function describeStatus(
  state: GameState,
  mode: Mode,
  names: [string, string],
  now: { animating: boolean; thinking: boolean; mover: Player | null },
): { text: string; tone: 'turn' | 'win' | 'lose' | 'draw'; detail?: string } {
  if (now.animating && now.mover !== null) {
    return { text: mode === 'bot' && now.mover === HUMAN ? 'Đang rải quân…' : `${names[now.mover]} đang rải quân…`, tone: 'turn' };
  }
  const { result } = state;
  if (result) {
    const score = `${result.scores[0]}–${result.scores[1]}`;
    const detail = {
      BOTH_QUAN_EMPTY: 'Hai ô quan đã hết quân; dân còn lại bên nào về bên đó.',
      REFILL_IMPOSSIBLE: 'Hai bên không còn đủ 5 dân để rải lại.',
      THREEFOLD_REPEAT: 'Hòa kỹ thuật: thế cờ lặp lại nhiều lần. Điểm chỉ để tham khảo.',
      TURN_LIMIT: 'Hòa kỹ thuật: ván kéo dài quá giới hạn lượt. Điểm chỉ để tham khảo.',
      RESIGN: 'Đối thủ đầu hàng.',
      TIMEOUT: 'Hết giờ.',
      DISCONNECT: 'Mất kết nối.',
    }[result.reason];
    if (result.winner === 'DRAW') return { text: `Hòa ${score}`, tone: 'draw', detail };
    if (mode === 'bot') {
      return result.winner === HUMAN
        ? { text: `Bạn thắng ${score}!`, tone: 'win', detail }
        : { text: `Máy thắng ${score}`, tone: 'lose', detail };
    }
    return { text: `${names[result.winner]} thắng ${score}!`, tone: 'win', detail };
  }
  if (mode === 'local') return { text: `Lượt của ${names[state.currentPlayer]}`, tone: 'turn' };
  if (state.currentPlayer === HUMAN) return { text: 'Lượt của bạn', tone: 'turn' };
  return { text: now.thinking ? 'Máy đang tính…' : 'Lượt của máy', tone: 'turn' };
}
