import {
  createGame,
  DEFAULT_RULES,
  type Difficulty,
  type GameState,
  makeMove,
  type Move,
  type Player,
  type Position,
  type RuleId,
  undoMove,
} from '@vnplay/caro';
import { useCallback, useEffect, useState } from 'react';
import { type CellBoard, type Manifest, spriteUrl, useManifest } from '../lib/assets';
import { oneOf, usePersistentState } from '../lib/storage';
import { Dialog, IconButton, Segmented } from '../ui/controls';
import { CaroBoard } from './CaroBoard';
import { pieceSprite, type Skin, SKIN_NAMES, SKINS } from './skins';
import { useBot } from './useBot';

const MODES = ['bot', 'local'] as const;
type Mode = (typeof MODES)[number];
const LEVELS = ['easy', 'medium', 'hard'] as const;
const LEVEL_NAMES: Record<Difficulty, string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };
const SIDES = ['X', 'O'] as const;
const RULE_IDS = ['CARO_EXACT5', 'CARO_AT_LEAST5', 'CARO_OVERLINE_WINS', 'GOMOKU_FREESTYLE', 'GOMOKU_EXACT5'] as const;
const RULE_INFO: Record<RuleId, { name: string; summary: string }> = {
  CARO_EXACT5: {
    name: 'Caro Việt Nam (mặc định)',
    summary: 'Thắng khi có đúng 5 quân liên tiếp và không bị chặn cả hai đầu. Mép bàn tính là một đầu chặn. Chuỗi 6 quân trở lên không thắng.',
  },
  CARO_AT_LEAST5: {
    name: 'Caro từ 5 quân',
    summary: 'Thắng khi có từ 5 quân liên tiếp trở lên và không bị chặn cả hai đầu.',
  },
  CARO_OVERLINE_WINS: {
    name: 'Caro, 6 quân luôn thắng',
    summary: 'Đúng 5 quân thì không được bị chặn hai đầu; chuỗi 6 quân trở lên luôn thắng.',
  },
  GOMOKU_FREESTYLE: {
    name: 'Gomoku tự do',
    summary: 'Thắng khi có từ 5 quân liên tiếp trở lên, không xét chặn hai đầu.',
  },
  GOMOKU_EXACT5: {
    name: 'Gomoku đúng 5',
    summary: 'Thắng khi có đúng 5 quân liên tiếp, không xét chặn hai đầu.',
  },
};
/** Thời gian tối thiểu trước khi máy đặt quân, để người chơi kịp thấy nước của mình. */
const BOT_MIN_DELAY_MS = 450;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function CaroScreen({ onHome }: { onHome: () => void }) {
  const { manifest, error } = useManifest<CellBoard>('caro');
  if (error) return <p className="screen-message">Không tải được dữ liệu game: {error}</p>;
  if (!manifest) return <p className="screen-message">Đang tải…</p>;
  return <CaroGame manifest={manifest} onHome={onHome} />;
}

function CaroGame({ manifest, onHome }: { manifest: Manifest<CellBoard>; onHome: () => void }) {
  const [mode, setMode] = usePersistentState<Mode>('caro.mode', 'bot', oneOf(MODES));
  const [difficulty, setDifficulty] = usePersistentState<Difficulty>('caro.difficulty', 'medium', oneOf(LEVELS));
  const [humanSide, setHumanSide] = usePersistentState<Player>('caro.side', 'X', oneOf(SIDES));
  const [skin, setSkin] = usePersistentState<Skin>('caro.skin', 'candy', oneOf(SKINS));
  const [ruleId, setRuleId] = usePersistentState<RuleId>('caro.rule', DEFAULT_RULES.id, oneOf(RULE_IDS));
  const [soundOn, setSoundOn] = usePersistentState('vnplay.sound', true);
  const [musicOn, setMusicOn] = usePersistentState('vnplay.music', true);

  const [state, setState] = useState<GameState>(() => createGame({ ...DEFAULT_RULES, id: ruleId }));
  /** Các nước đã hoàn tác, redo[0] là nước sẽ đi lại trước tiên. */
  const [redo, setRedo] = useState<Move[]>([]);
  const [thinking, setThinking] = useState(false);
  const [dialog, setDialog] = useState<'settings' | 'info' | null>(null);
  const askBot = useBot();

  const playing = state.result.kind === 'playing';
  const botTurn = mode === 'bot' && playing && state.currentPlayer !== humanSide;

  const newGame = useCallback((rule: RuleId = ruleId) => {
    setState(createGame({ ...DEFAULT_RULES, id: rule }));
    setRedo([]);
  }, [ruleId]);

  // Lượt của máy
  useEffect(() => {
    if (!botTurn) {
      setThinking(false);
      return;
    }
    let cancelled = false;
    setThinking(true);
    const started = performance.now();
    askBot(state, difficulty)
      .then(async (move) => {
        await sleep(Math.max(0, BOT_MIN_DELAY_MS - (performance.now() - started)));
        if (cancelled || !move) return;
        setState((current) => {
          if (current.version !== state.version) return current; // bàn đã đổi (hoàn tác / ván mới)
          const outcome = makeMove(current, current.currentPlayer, move);
          return outcome.ok ? outcome.state : current;
        });
      })
      .catch((err: unknown) => console.error('Bot lỗi:', err))
      .finally(() => !cancelled && setThinking(false));
    return () => {
      cancelled = true;
    };
  }, [botTurn, state, difficulty, askBot]);

  const play = (pos: Position) => {
    if (!playing || botTurn) return;
    const outcome = makeMove(state, state.currentPlayer, pos);
    if (!outcome.ok) return;
    setState(outcome.state);
    setRedo([]);
  };

  // Đấu máy: hoàn tác về đúng lượt của người chơi (bỏ cả nước của máy nếu máy vừa đi).
  const lastMove = state.moves[state.moves.length - 1];
  const undoPlies = mode === 'bot' && lastMove && lastMove.player !== humanSide ? 2 : 1;
  const canUndo = state.moves.length >= undoPlies;
  const undo = () => {
    if (!canUndo) return;
    setRedo([...state.moves.slice(-undoPlies), ...redo]);
    setState(undoMove(state, undoPlies));
  };
  const redoMove = () => {
    let next = state;
    let used = 0;
    // Đi lại cho tới khi đến lượt người chơi (đấu máy) hoặc đúng một nước (hai người).
    while (used < redo.length && next.result.kind === 'playing') {
      const move = redo[used]!;
      const outcome = makeMove(next, move.player, move);
      if (!outcome.ok) break;
      next = outcome.state;
      used++;
      if (mode === 'local' || next.currentPlayer === humanSide) break;
    }
    if (used === 0) return;
    setState(next);
    setRedo(redo.slice(used));
  };

  const status = describeStatus(state, mode, humanSide, thinking);
  const canPlay = playing && !botTurn ? state.currentPlayer : null;
  const button = (name: string) => spriteUrl(manifest, `buttons/${name}`);

  return (
    <main className="game-screen caro">
      <header className="game-bar">
        <IconButton src={button('home')} label="Về sảnh" onClick={onHome} />
        <h1>Cờ Caro</h1>
        <div className="game-bar-actions">
          <IconButton src={button('undo')} label="Hoàn tác" onClick={undo} disabled={!canUndo} />
          <IconButton src={button('redo')} label="Đi lại" onClick={redoMove} disabled={redo.length === 0} />
          <IconButton src={button('settings')} label="Cài đặt" onClick={() => setDialog('settings')} />
          <IconButton src={button('info')} label="Luật chơi" onClick={() => setDialog('info')} />
          <IconButton
            src={button('sound')}
            label={`Âm thanh: ${soundOn ? 'bật' : 'tắt'} (chưa có file âm thanh)`}
            pressed={soundOn}
            onClick={() => setSoundOn(!soundOn)}
          />
          <IconButton
            src={button('music')}
            label={`Nhạc nền: ${musicOn ? 'bật' : 'tắt'} (chưa có file nhạc)`}
            pressed={musicOn}
            onClick={() => setMusicOn(!musicOn)}
          />
        </div>
      </header>

      <div className="game-layout">
        <section className="board-wrap">
          <CaroBoard manifest={manifest} state={state} skin={skin} canPlay={canPlay} onPlay={play} />
        </section>

        <aside className="side-panel">
          <div className={`status status-${status.tone}`} role="status" aria-live="polite">
            {status.piece && <img src={spriteUrl(manifest, pieceSprite(skin, status.piece))} alt="" />}
            <span>{status.text}</span>
          </div>
          {!playing && (
            <button type="button" className="primary" onClick={() => newGame()}>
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
                label="Bạn cầm quân"
                value={humanSide}
                options={[
                  { value: 'X', label: 'X (đi trước)' },
                  { value: 'O', label: 'O (đi sau)' },
                ]}
                onChange={(side) => {
                  setHumanSide(side);
                  newGame();
                }}
              />
            </>
          )}
          <p className="hint">Chơi online với người khác: sắp có.</p>
          {playing && state.moves.length > 0 && (
            <button type="button" className="secondary" onClick={() => newGame()}>
              Ván mới
            </button>
          )}
          <p className="rule-line">
            Luật: <strong>{RULE_INFO[ruleId].name}</strong> · Nước thứ {state.moves.length}
          </p>
        </aside>
      </div>

      {dialog === 'settings' && (
        <Dialog title="Cài đặt" onClose={() => setDialog(null)}>
          <h3>Bộ quân</h3>
          <div className="skin-grid">
            {SKINS.map((id) => (
              <button
                key={id}
                type="button"
                className={`skin${id === skin ? ' is-selected' : ''}`}
                aria-pressed={id === skin}
                onClick={() => setSkin(id)}
              >
                <span className="skin-pieces">
                  <img src={spriteUrl(manifest, pieceSprite(id, 'X'))} alt="" />
                  <img src={spriteUrl(manifest, pieceSprite(id, 'O'))} alt="" />
                </span>
                {SKIN_NAMES[id]}
              </button>
            ))}
          </div>
          <h3>Luật thắng</h3>
          <label className="field">
            <select
              value={ruleId}
              onChange={(event) => {
                const next = event.target.value as RuleId;
                setRuleId(next);
                newGame(next);
              }}
            >
              {RULE_IDS.map((id) => (
                <option key={id} value={id}>
                  {RULE_INFO[id].name}
                </option>
              ))}
            </select>
            <span>{RULE_INFO[ruleId].summary} Đổi luật sẽ bắt đầu ván mới.</span>
          </label>
        </Dialog>
      )}

      {dialog === 'info' && (
        <Dialog title="Luật chơi" onClose={() => setDialog(null)}>
          <ul className="rules">
            <li>Bàn 15×15 ô. Hai bên lần lượt đặt một quân vào ô trống, X đi trước.</li>
            <li>Quân đã đặt không di chuyển và không bị ăn.</li>
            <li>
              <strong>{RULE_INFO[ruleId].name}:</strong> {RULE_INFO[ruleId].summary}
            </li>
            <li>Chuỗi được tính theo hàng ngang, hàng dọc và hai đường chéo.</li>
            <li>Bàn đầy mà không ai thắng thì hòa.</li>
          </ul>
        </Dialog>
      )}
    </main>
  );
}

function describeStatus(
  state: GameState,
  mode: Mode,
  humanSide: Player,
  thinking: boolean,
): { text: string; tone: 'turn' | 'win' | 'lose' | 'draw'; piece?: Player } {
  const { result } = state;
  if (result.kind === 'draw') return { text: 'Hòa — bàn đã đầy', tone: 'draw' };
  if (result.kind === 'win') {
    if (mode === 'bot') {
      return result.winner === humanSide
        ? { text: 'Bạn thắng!', tone: 'win', piece: result.winner }
        : { text: 'Máy thắng', tone: 'lose', piece: result.winner };
    }
    return { text: `${result.winner} thắng!`, tone: 'win', piece: result.winner };
  }
  const piece = state.currentPlayer;
  if (mode === 'local') return { text: `Lượt của ${piece}`, tone: 'turn', piece };
  if (piece === humanSide) return { text: 'Lượt của bạn', tone: 'turn', piece };
  return { text: thinking ? 'Máy đang nghĩ…' : 'Lượt của máy', tone: 'turn', piece };
}
