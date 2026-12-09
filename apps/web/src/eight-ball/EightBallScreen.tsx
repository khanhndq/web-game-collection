import {
  ballsOf,
  clampElevation,
  clampPower,
  clampSpin,
  createGame,
  createSimulation,
  type Difficulty,
  forfeit,
  type Foul,
  type GameState,
  type Group,
  isOnEight,
  legalFirstTargets,
  MAX_ELEVATION,
  placeCueBall,
  type Player,
  resolveShot,
  type ShotCommand,
  type Simulation,
  type Spin,
  summaryOf,
  type Vec,
} from '@vnplay/eight-ball';
import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { asset } from '../lib/assets';
import { oneOf, usePersistentState } from '../lib/storage';
import { Dialog, IconButton, Segmented } from '../ui/controls';
import { PoolTable } from './PoolTable';
import { BALL_COLORS } from './render';
import { PowerPull } from './PowerPull';
import { CENTER_SPIN, describeSpin, SpinPad } from './SpinPad';
import { useBot } from './useBot';

const MODES = ['bot', 'local'] as const;
type Mode = (typeof MODES)[number];
const LEVELS = ['easy', 'medium', 'hard'] as const;
const LEVEL_NAMES: Record<Difficulty, string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };
const BREAKERS = ['me', 'bot'] as const;
type Breaker = (typeof BREAKERS)[number];
const ON_OFF = ['on', 'off'] as const;
/** Trong chế độ đấu máy, người chơi luôn là người số 0. */
const HUMAN: Player = 0;
const GROUP_NAMES: Record<Group, string> = { solids: 'bi trơn (1–7)', stripes: 'bi khoang (9–15)' };
const GROUP_IDS: Record<Group, number[]> = { solids: [1, 2, 3, 4, 5, 6, 7], stripes: [9, 10, 11, 12, 13, 14, 15] };
const FOUL_NAMES: Record<Foul, string> = {
  scratch: 'bi cái rơi lỗ',
  no_contact: 'không chạm bi nào',
  wrong_ball: 'chạm sai bi trước',
  no_rail: 'sau khi chạm không có bi nào rơi lỗ hay chạm băng',
};
const BOT_THINK_MS = 700;
const BOT_PLACE_MS = 500;
const BOT_AIM_MS = 750;
/** Thả cơ khi lực còn dưới mức này thì coi như hủy cú đánh. */
const MIN_SHOT_POWER = 0.03;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const button = (name: string) => asset(`eight-ball/buttons/${name}.svg`);

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** Hướng từ bi cái tới bi hợp lệ gần nhất, làm hướng ngắm ban đầu của mỗi lượt. */
function defaultAim(state: GameState): number {
  const cue = state.balls[0]!;
  let best: { angle: number; distance: number } | null = null;
  for (const id of legalFirstTargets(state)) {
    const ball = state.balls[id]!;
    const distance = Math.hypot(ball.x - cue.x, ball.y - cue.y);
    if (!best || distance < best.distance) best = { angle: Math.atan2(ball.y - cue.y, ball.x - cue.x), distance };
  }
  return best?.angle ?? 0;
}

function MiniBall({ id, gone }: { id: number; gone: boolean }) {
  return (
    <span
      className={`pool-mini${id > 8 ? ' is-striped' : ''}${gone ? ' is-gone' : ''}`}
      style={{ '--ball': BALL_COLORS[id] } as CSSProperties}
    >
      <span>{id}</span>
    </span>
  );
}

export function EightBallScreen({ onHome }: { onHome: () => void }) {
  const [mode, setMode] = usePersistentState<Mode>('pool.mode', 'bot', oneOf(MODES));
  const [difficulty, setDifficulty] = usePersistentState<Difficulty>('pool.difficulty', 'medium', oneOf(LEVELS));
  const [breaker, setBreaker] = usePersistentState<Breaker>('pool.breaker', 'me', oneOf(BREAKERS));
  const [guide, setGuide] = usePersistentState<(typeof ON_OFF)[number]>('pool.guide', 'on', oneOf(ON_OFF));
  const [soundOn, setSoundOn] = usePersistentState('vnplay.sound', true);
  const [musicOn, setMusicOn] = usePersistentState('vnplay.music', true);

  const [game, setGame] = useState<GameState>(() => createGame({ breaker: breaker === 'me' ? 0 : 1 }));
  const [gameKey, setGameKey] = useState(0);
  /** Cú đánh đang chạy hoạt ảnh, kèm thế cờ nó xuất phát. */
  const [shot, setShot] = useState<{ simulation: Simulation; from: GameState } | null>(null);
  /** Thế bi máy vừa dời bi cái tới, hiển thị trước khi máy đánh. */
  const [preview, setPreview] = useState<GameState | null>(null);
  const [botAiming, setBotAiming] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [aim, setAim] = useState(0);
  /** Lực đang kéo: 0 khi cơ nằm sát bi, tăng dần khi kéo cơ về sau; thả ra là đánh. */
  const [power, setPower] = useState(0);
  /** Lực của cú đánh gần nhất: mốc trên thanh lực, và là lực giả định của đường ngắm khi chưa kéo cơ. */
  const [lastPower, setLastPower] = useState(0.5);
  /** Điểm chạm đầu cơ cho cú sắp đánh; tự về giữa bi sau mỗi cú. */
  const [spin, setSpin] = useState<Spin>(CENTER_SPIN);
  /** Góc dựng cán cơ (độ) cho cú sắp đánh; kèm phê là đè bi (mát-xê). Cũng tự về 0 sau mỗi cú. */
  const [elevation, setElevation] = useState(0);
  const [dialog, setDialog] = useState<'settings' | 'info' | 'new' | 'resign' | null>(null);
  const askBot = useBot();
  const vertical = useMediaQuery('(max-width: 640px) and (orientation: portrait)');

  const finished = game.result !== null;
  const botTurn = mode === 'bot' && !finished && game.turn !== HUMAN;
  const humanCanAct = !finished && !botTurn && !shot;
  const shown = preview ?? game;

  const newGame = useCallback(
    (first: Breaker = breaker) => {
      setGame(createGame({ breaker: mode === 'bot' && first === 'bot' ? 1 : 0 }));
      setGameKey((key) => key + 1);
      setShot(null);
      setPreview(null);
      setBotAiming(false);
      setSpin(CENTER_SPIN);
      setElevation(0);
      setPower(0);
    },
    [breaker, mode],
  );

  const startShot = useCallback((from: GameState, command: ShotCommand) => {
    setShot({ simulation: createSimulation(from.balls, command), from });
  }, []);

  const onShotEnd = useCallback(
    (simulation: Simulation) => {
      if (!shot || shot.simulation !== simulation) return;
      setGame(resolveShot(shot.from, ballsOf(simulation), summaryOf(simulation)));
      setShot(null);
      setPreview(null);
      setBotAiming(false);
      setSpin(CENTER_SPIN);
      setElevation(0);
      setPower(0);
    },
    [shot],
  );

  // Mỗi lượt mới của người chơi: hướng cơ sẵn về bi hợp lệ gần nhất.
  useEffect(() => {
    if (!game.result && !(mode === 'bot' && game.turn !== HUMAN)) setAim(defaultAim(game));
    // Chỉ chạy khi sang cú đánh mới hoặc ván mới, không chạy lại khi người chơi dời bi cái.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.shotCount, gameKey, mode]);

  // Lượt của máy: nghĩ → (dời bi cái) → đưa cơ vào ngắm → đánh.
  useEffect(() => {
    if (!botTurn || shot) {
      setThinking(false);
      return;
    }
    let cancelled = false;
    setThinking(true);
    const started = performance.now();
    askBot(game, difficulty)
      .then(async (move) => {
        await sleep(Math.max(0, BOT_THINK_MS - (performance.now() - started)));
        if (cancelled || !move) return;
        let from = game;
        if (move.place) {
          const placed = placeCueBall(game, move.place);
          if (placed.ok) {
            from = placed.state;
            setPreview(from);
            await sleep(BOT_PLACE_MS);
            if (cancelled) return;
          }
        }
        setAim(move.shot.angle);
        setPower(clampPower(move.shot.power));
        setSpin(clampSpin(move.shot.spin));
        setElevation(clampElevation(move.shot.elevation));
        setBotAiming(true);
        await sleep(BOT_AIM_MS);
        if (cancelled) return;
        setThinking(false);
        startShot(from, move.shot);
      })
      .catch((err: unknown) => {
        console.error('Bot lỗi:', err);
        if (!cancelled) setThinking(false);
      });
    return () => {
      cancelled = true;
      setPreview(null);
      setBotAiming(false);
    };
  }, [botTurn, shot, game, difficulty, askBot, startShot]);

  /** Thả cơ: đánh với lực vừa kéo; lực gần 0 nghĩa là người chơi đã đẩy cơ về lại để hủy. */
  const release = (value: number) => {
    if (!humanCanAct) return;
    if (value < MIN_SHOT_POWER) {
      setPower(0);
      return;
    }
    setPower(value);
    setLastPower(value);
    startShot(game, { angle: aim, power: value, spin, elevation });
  };
  const place = (pos: Vec) => {
    if (!humanCanAct) return;
    const placed = placeCueBall(game, pos);
    if (placed.ok) setGame(placed.state);
  };

  const names: [string, string] = mode === 'bot' ? ['Bạn', 'Máy'] : ['Người 1', 'Người 2'];
  const status = describeStatus(game, names, mode, thinking, shot !== null);
  const chosen = spin.x === 0 && spin.y === 0 && elevation === 0 ? '' : ` Đang chọn: ${describeSpin(spin, elevation)}.`;
  const hint = describeHint(game, names, humanCanAct) + (humanCanAct ? chosen : '');
  const report = game.lastShot;
  const resigning: Player = mode === 'bot' ? HUMAN : game.turn;
  const inProgress = !finished && game.shotCount > 0;
  const requestNewGame = () => (inProgress ? setDialog('new') : newGame());
  const close = () => setDialog(null);

  return (
    <main className="game-screen pool">
      <header className="game-bar">
        <IconButton src={button('home')} label="Về sảnh" onClick={onHome} />
        <h1>Bi-a 8 Bi</h1>
        <div className="game-bar-actions">
          <IconButton src={button('restart')} label="Ván mới" onClick={requestNewGame} />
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
        <section className={`pool-wrap${vertical ? ' is-vertical' : ''}`}>
          <PoolTable
            balls={shown.balls}
            simulation={shot?.simulation ?? null}
            gameKey={gameKey}
            vertical={vertical}
            aim={aim}
            power={power}
            previewPower={power > 0 ? power : lastPower}
            spin={spin}
            elevation={elevation}
            showCue={!finished && (humanCanAct || botAiming)}
            showGuide={humanCanAct && guide === 'on'}
            legalTargets={legalFirstTargets(shown)}
            canAim={humanCanAct}
            placeZone={humanCanAct ? game.ballInHand : 'none'}
            label="Bàn bi-a. Kéo trên bàn để ngắm, kéo cây cơ về sau rồi thả để đánh. Bàn phím: mũi tên trái phải để chỉnh hướng, lên xuống để lấy lực, Enter để đánh, W A S D để chỉnh xoáy, Q E để hạ hoặc dựng cán cơ."
            onAim={setAim}
            onPlace={place}
            onPower={setPower}
            onRelease={release}
            onSpin={(dx, dy) =>
              setSpin((value) => {
                const next = clampSpin({ x: value.x + dx, y: value.y + dy });
                return { x: Math.round(next.x * 100) / 100, y: Math.round(next.y * 100) / 100 };
              })
            }
            onElevation={(delta) => setElevation((value) => clampElevation(value + delta))}
            onShotEnd={onShotEnd}
          />
          <div className="pool-controls">
            <div className="pool-tip">
              <SpinPad spin={spin} disabled={!humanCanAct} onChange={setSpin} />
              <span className="pool-caption">Điểm chạm</span>
            </div>
            <div className="pool-tune">
              <label className="pool-raise">
                <span>Dựng cơ {elevation}°</span>
                <input
                  type="range"
                  min={0}
                  max={MAX_ELEVATION}
                  step={5}
                  value={elevation}
                  disabled={!humanCanAct}
                  onChange={(event) => setElevation(clampElevation(Number(event.target.value)))}
                />
              </label>
              <div className="pool-nudge" role="group" aria-label="Xoay cơ từng chút và đặt lại xoáy">
                <button type="button" aria-label="Xoay cơ sang trái một chút" disabled={!humanCanAct} onClick={() => setAim(aim - 0.004)}>
                  ↺
                </button>
                <button type="button" aria-label="Xoay cơ sang phải một chút" disabled={!humanCanAct} onClick={() => setAim(aim + 0.004)}>
                  ↻
                </button>
                <button
                  type="button"
                  className="pool-reset"
                  title="Đưa điểm chạm về giữa bi và hạ cơ nằm ngang"
                  disabled={!humanCanAct || (spin.x === 0 && spin.y === 0 && elevation === 0)}
                  onClick={() => {
                    setSpin(CENTER_SPIN);
                    setElevation(0);
                  }}
                >
                  Đặt lại
                </button>
              </div>
            </div>
            <PowerPull power={power} mark={lastPower} disabled={!humanCanAct} onChange={setPower} onRelease={release} />
          </div>
          <p className="pool-hint" aria-live="polite">
            {hint}
          </p>
        </section>

        <aside className="side-panel">
          <div className={`status status-${status.tone}`} role="status" aria-live="polite">
            <span>{status.text}</span>
          </div>
          {report && !finished && (report.foul || report.assigned || report.respottedEight) && (
            <p className={`pool-report${report.foul ? ' is-foul' : ''}`}>
              {report.foul && `Lỗi của ${names[report.shooter]}: ${FOUL_NAMES[report.foul]}. `}
              {report.assigned && `${names[report.shooter]} nhận ${GROUP_NAMES[report.assigned]}. `}
              {report.respottedEight && 'Bi số 8 rơi trong cú phá nên được đặt lại lên bàn.'}
            </p>
          )}
          {finished && (
            <button type="button" className="primary" onClick={() => newGame()}>
              Chơi lại
            </button>
          )}

          <div className="pool-players">
            {([0, 1] as const).map((player) => {
              const group = game.groups[player];
              const onEight = isOnEight(game, player);
              return (
                <div key={player} className={`pool-player${!finished && game.turn === player ? ' is-active' : ''}`}>
                  <strong>{names[player]}</strong>
                  <span>{group ? (group === 'solids' ? 'Bi trơn' : 'Bi khoang') : 'Chưa chia nhóm'}</span>
                  <div className="pool-rack">
                    {group
                      ? [...GROUP_IDS[group], 8].map((id) => (
                          <MiniBall key={id} id={id} gone={game.balls[id]!.pocketed || (id === 8 && !onEight && !finished)} />
                        ))
                      : null}
                  </div>
                </div>
              );
            })}
          </div>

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
                label="Người phá bi (đổi là sang ván mới)"
                value={breaker}
                options={[
                  { value: 'me', label: 'Bạn' },
                  { value: 'bot', label: 'Máy' },
                ]}
                onChange={(value) => {
                  setBreaker(value);
                  newGame(value);
                }}
              />
            </>
          )}
          <p className="hint">Chơi online với người khác: sắp có.</p>
          {inProgress && (
            <div className="panel-row">
              <button type="button" className="secondary" onClick={requestNewGame}>
                Ván mới
              </button>
              <button type="button" className="secondary" onClick={() => setDialog('resign')}>
                {mode === 'bot' ? 'Xin thua' : `${names[resigning]} xin thua`}
              </button>
            </div>
          )}
          <p className="rule-line">Luật 8 bi giải trí, không gọi lỗ · Cú đánh thứ {game.shotCount + (finished ? 0 : 1)}</p>
        </aside>
      </div>

      {dialog === 'settings' && (
        <Dialog title="Cài đặt" onClose={close}>
          <div className="settings-list">
            <Segmented
              label="Đường ngắm (hướng bi sẽ đi sau khi chạm)"
              value={guide}
              options={[
                { value: 'on', label: 'Hiện' },
                { value: 'off', label: 'Ẩn' },
              ]}
              onChange={setGuide}
            />
          </div>
        </Dialog>
      )}
      {dialog === 'info' && (
        <Dialog title="Luật chơi" onClose={close}>
          <ul className="rules">
            <li>
              <strong>Mục tiêu:</strong> đưa hết 7 bi nhóm mình (bi trơn 1–7 hoặc bi khoang 9–15) vào lỗ, rồi đưa bi số 8 vào lỗ.
            </li>
            <li>
              <strong>Cách đánh:</strong> kéo trên bàn để ngắm. Lấy lực bằng cách giữ cây cơ (trên bàn hoặc ở thanh kéo cơ
              phía dưới) và kéo về sau: kéo càng xa lực càng mạnh, thanh lực và vòng màu quanh bi cái cho biết đang ở mức
              nào. Thả tay là đánh; đẩy cơ về lại sát bi rồi thả thì hủy. Vạch đen trên thanh lực là lực của cú trước. Hai
              nút ↺ ↻ (hoặc phím mũi tên trái phải, giữ Shift để chỉnh thật nhỏ) xoay cơ từng chút; trên bàn phím dùng mũi
              tên lên xuống để lấy lực và Enter để đánh.
            </li>
            <li>
              <strong>Xoáy:</strong> kéo chấm đỏ trên hình bi cái cạnh bàn để chọn điểm đầu cơ chạm vào bi (hoặc phím W A S
              D); bấm đúp để về giữa bi. Chạm trên tâm
              là cu-lê (bi cái đi tiếp), chạm dưới tâm là trô (bi cái lùi lại), chạm giữa bi ở cự ly gần thì bi cái đứng lại.
              Chạm lệch trái/phải là phê: bi cái bật băng lệch về phía đó. Trô và cu-lê yếu dần khi bi cái phải lăn xa, nên
              cần đánh đủ lực. Nét đứt trên bàn cho thấy bi cái sẽ đi về đâu ngay sau khi chạm; khi chưa kéo cơ, nó được
              tính theo lực của cú trước.
            </li>
            <li>
              <strong>Đè bi (mát-xê):</strong> kéo thanh "Dựng cơ" cạnh hình bi cái (hoặc phím Q E) rồi đặt chấm đỏ lệch
              trái/phải. Bi cái đi cong về phía chạm lệch nên vòng được qua bi chắn; đường ngắm trên bàn cong theo đúng
              đường bi sẽ đi. Dựng càng cao thì cong càng gắt nhưng bi đi càng chậm, nên cần thêm lực.
            </li>
            <li>
              <strong>Phá bi:</strong> kéo bi cái để đặt ở phần bàn sau vạch đầu bàn. Bi rơi trong cú phá chưa quyết định nhóm.
            </li>
            <li>
              <strong>Chia nhóm:</strong> sau cú phá bàn còn "mở"; bi đầu tiên rơi hợp lệ thuộc nhóm nào thì người đánh nhận nhóm
              đó. Khi bàn mở được chạm bi nào trước cũng được, trừ bi số 8.
            </li>
            <li>Đưa được bi nhóm mình vào lỗ mà không phạm lỗi thì được đánh tiếp.</li>
            <li>
              <strong>Lỗi:</strong> bi cái rơi lỗ; không chạm bi nào; chạm bi không phải của mình trước; hoặc sau khi chạm không
              có bi nào rơi lỗ hay chạm băng. Phạm lỗi thì đối thủ được kéo bi cái tới bất kỳ đâu trên bàn.
            </li>
            <li>
              <strong>Bi số 8:</strong> đưa vào lỗ khi đã hết bi nhóm mình là thắng. Làm rơi bi số 8 khi còn bi nhóm mình, hoặc
              làm rơi bi số 8 trong một cú phạm lỗi, là thua. Bi số 8 rơi trong cú phá thì được đặt lại.
            </li>
            <li>
              Bản này giản lược so với luật thi đấu: không phải gọi lỗ và không xét cú phá hợp lệ. Về kỹ thuật, phê chỉ có
              tác dụng khi bi cái chạm băng (không làm lệch đường bi mục tiêu), và chưa có nhảy bi.
            </li>
          </ul>
        </Dialog>
      )}
      {(dialog === 'new' || dialog === 'resign') && (
        <Dialog title={dialog === 'new' ? 'Bắt đầu ván mới?' : 'Xin thua?'} onClose={close}>
          <p className="confirm-text">
            {dialog === 'new' ? 'Ván đang chơi sẽ bị bỏ.' : 'Ván đấu sẽ kết thúc và đối phương thắng.'}
          </p>
          <div className="panel-row">
            <button type="button" className="secondary" onClick={close}>
              Chơi tiếp
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                if (dialog === 'new') newGame();
                else if (!game.result) {
                  setShot(null);
                  setGame(forfeit(shot?.from ?? game, resigning, 'resignation'));
                }
                close();
              }}
            >
              {dialog === 'new' ? 'Ván mới' : 'Xin thua'}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

function describeStatus(
  game: GameState,
  names: [string, string],
  mode: Mode,
  thinking: boolean,
  rolling: boolean,
): { text: string; tone: 'turn' | 'win' | 'lose' | 'draw' } {
  const { result } = game;
  if (result) {
    const winner = names[result.winner];
    const loser = names[result.winner === 0 ? 1 : 0].toLowerCase();
    const reason = {
      eight_legal: 'đưa bi số 8 vào lỗ',
      eight_early: `${loser} làm rơi bi số 8 quá sớm`,
      eight_foul: `${loser} phạm lỗi khi làm rơi bi số 8`,
      resignation: `${loser} xin thua`,
      timeout: `${loser} hết giờ`,
    }[result.reason];
    return { text: `${winner} thắng — ${reason}`, tone: mode === 'bot' && result.winner !== HUMAN ? 'lose' : 'win' };
  }
  if (rolling) return { text: 'Bi đang lăn…', tone: 'turn' };
  if (mode === 'bot' && game.turn !== HUMAN) return { text: thinking ? 'Máy đang ngắm…' : 'Lượt của máy', tone: 'turn' };
  return { text: mode === 'bot' ? 'Lượt của bạn' : `Lượt của ${names[game.turn]}`, tone: 'turn' };
}

function describeHint(game: GameState, names: [string, string], humanCanAct: boolean): string {
  if (game.result) return 'Ván đấu đã kết thúc.';
  if (!humanCanAct) return ' ';
  if (game.phase === 'break') return 'Phá bi: kéo bi cái để đặt sau vạch đầu bàn, kéo trên bàn để ngắm, rồi kéo cơ về sau và thả để đánh.';
  const target = isOnEight(game)
    ? 'Đánh bi số 8.'
    : game.groups[game.turn]
      ? `${names[game.turn]} đánh ${GROUP_NAMES[game.groups[game.turn]!]}.`
      : 'Bàn đang mở: chạm bi nào trước cũng được, trừ bi số 8.';
  return game.ballInHand === 'anywhere' ? `Được đặt bi cái: kéo bi cái tới chỗ muốn đánh. ${target}` : target;
}
