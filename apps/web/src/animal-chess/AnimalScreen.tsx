import {
  type Animal,
  applyMove,
  forfeit,
  type GameState,
  getDefensiveRank,
  getLegalMoves,
  getTerrain,
  initializeGame,
  type Move,
  type Pos,
  RANK,
  type ResultReason,
  type Side,
} from '@vnplay/animal-chess';
import { cellGeometry } from '../board/geometry';
import { MatchScreen } from '../board/MatchScreen';
import { type BoardMark, type BoardPiece, PieceBoard } from '../board/PieceBoard';
import { describeStatus, type MatchRules, useMatch, useSelection } from '../board/useMatch';
import { type CellBoard, type Manifest, spriteUrl, useManifest } from '../lib/assets';
import { oneOf, usePersistentState } from '../lib/storage';
import { Segmented } from '../ui/controls';
import { useBot } from './useBot';

const RULES: MatchRules<GameState, Move, Side> = {
  key: 'animal',
  sides: ['red', 'blue'],
  create: () => initializeGame(),
  turn: (state) => state.turn,
  finished: (state) => state.result !== null,
  apply: (state, move) => {
    const outcome = applyMove(state, move);
    return outcome.ok ? outcome.state : null;
  },
};
const SIDE_NAMES: Record<Side, string> = { red: 'Đỏ', blue: 'Xanh' };
const ANIMAL_NAMES: Record<Animal, string> = {
  elephant: 'Voi',
  lion: 'Sư tử',
  tiger: 'Hổ',
  leopard: 'Báo',
  dog: 'Chó',
  wolf: 'Sói',
  cat: 'Mèo',
  rat: 'Chuột',
};
const REASONS: Record<ResultReason, string> = {
  den: 'đã vào hang đối phương',
  elimination: '{loser} hết quân',
  no_legal_moves: '{loser} hết nước đi',
  resignation: '{loser} xin thua',
  timeout: '{loser} hết giờ',
  agreement: 'hai bên đồng ý',
  repetition: 'thế cờ lặp lại 3 lần',
  no_capture_limit: '50 nước mỗi bên không ăn quân',
};
const ON_OFF = ['on', 'off'] as const;
/** Đủ 16 quân lúc đầu ván, xếp từ mạnh tới yếu, để suy ra quân đã bị ăn. */
const ALL_PIECES = initializeGame()
  .board.flat()
  .filter((piece) => piece !== null)
  .sort((a, b) => RANK[b.animal] - RANK[a.animal]);

export function AnimalScreen({ onHome }: { onHome: () => void }) {
  const { manifest, error } = useManifest<CellBoard>('animal-chess');
  if (error) return <p className="screen-message">Không tải được dữ liệu game: {error}</p>;
  if (!manifest) return <p className="screen-message">Đang tải…</p>;
  return <AnimalGame manifest={manifest} onHome={onHome} />;
}

function squareName(pos: Pos): string {
  return `${'abcdefg'[pos.x]}${9 - pos.y}`;
}

function AnimalGame({ manifest, onHome }: { manifest: Manifest<CellBoard>; onHome: () => void }) {
  const match = useMatch<GameState, Move, Side>(RULES, useBot());
  const { state, actor } = match;
  const [hints, setHints] = usePersistentState<(typeof ON_OFF)[number]>('vnplay.hints', 'on', oneOf(ON_OFF));
  const [selected, select] = useSelection<GameState, Pos>(state);
  // Địa hình (hang, bẫy có màu) vẽ sẵn trong ảnh nên bàn không lật: Đỏ luôn ở dưới.
  const geometry = cellGeometry(manifest);
  const sprite = (name: string) => spriteUrl(manifest, name);

  const targets = selected ? getLegalMoves(state, selected) : [];
  const targetAt = (x: number, y: number) => targets.find((m) => m.to.x === x && m.to.y === y);
  const isOwn = (x: number, y: number) => actor !== null && state.board[y]![x]?.side === actor;

  const onSquare = (x: number, y: number) => {
    const move = targetAt(x, y);
    if (selected && move) {
      match.play({ from: move.from, to: move.to });
      return;
    }
    select(isOwn(x, y) && !(selected && selected.x === x && selected.y === y) ? { x, y } : null);
  };

  const pieces: BoardPiece[] = [];
  const marks: BoardMark[] = [];
  state.board.forEach((row, y) =>
    row.forEach((piece, x) => {
      if (!piece) return;
      const info = manifest.sprites[`pieces/${piece.side}_${piece.animal}`]!;
      pieces.push({ id: piece.id, x, y, href: sprite(`pieces/${piece.side}_${piece.animal}`), aspect: info.w / info.h });
      // Quân đứng trên bẫy của đối phương mất hết sức mạnh: đánh dấu để người chơi thấy có thể ăn.
      if (getDefensiveRank(piece, { x, y }) === 0) {
        marks.push({ key: `trap-${piece.id}`, x, y, layer: 'over', shape: 'circle', className: 'mark-trapped', size: 0.86 });
      }
    }),
  );
  const alive = new Set(pieces.map((piece) => piece.id));
  const lost = (side: Side) =>
    ALL_PIECES.filter((piece) => piece.side === side && !alive.has(piece.id)).map((piece) => ({
      key: piece.id,
      href: sprite(`pieces/${piece.side}_${piece.animal}`),
    }));
  const last = state.lastMove;
  if (last) {
    marks.push({ key: 'last-from', x: last.from.x, y: last.from.y, layer: 'under', shape: 'rect', className: 'mark-last', size: 0.92 });
    marks.push({ key: 'last-to', x: last.to.x, y: last.to.y, layer: 'under', shape: 'rect', className: 'mark-last', size: 0.92 });
  }
  if (selected) {
    marks.push({ key: 'selected', x: selected.x, y: selected.y, layer: 'over', href: sprite('highlight/select'), size: 1 });
    if (hints === 'on') {
      for (const move of targets) {
        const capture = move.captureId !== undefined;
        marks.push({
          key: `to-${move.to.x},${move.to.y}`,
          x: move.to.x,
          y: move.to.y,
          layer: 'under',
          href: sprite(capture ? 'highlight/capture' : 'highlight/move'),
          className: 'mark-target',
          size: 0.94,
        });
      }
    }
  }

  const describe = (x: number, y: number) => {
    const piece = state.board[y]![x];
    const terrain = getTerrain({ x, y });
    const ground =
      terrain.kind === 'water'
        ? ', ô nước'
        : terrain.kind === 'trap'
          ? `, bẫy của ${SIDE_NAMES[terrain.owner]}`
          : terrain.kind === 'den'
            ? `, hang của ${SIDE_NAMES[terrain.owner]}`
            : '';
    const occupant = piece ? `${ANIMAL_NAMES[piece.animal]} ${SIDE_NAMES[piece.side]} (${RANK[piece.animal]})` : 'trống';
    const target = targetAt(x, y);
    return `${squareName({ x, y })}: ${occupant}${ground}${target ? (target.captureId ? ', ăn được' : ', đi được') : ''}`;
  };

  const status = describeStatus({
    mode: match.mode,
    humanSide: match.humanSide,
    names: SIDE_NAMES,
    turn: state.turn,
    thinking: match.thinking,
    result: state.result && { winner: state.result.winner, reason: REASONS[state.result.reason] },
  });
  const resigning = match.mode === 'bot' ? match.humanSide : state.turn;
  const shown = state.result?.winner ?? state.turn;

  return (
    <MatchScreen
      className="animal"
      sounds="animal-chess"
      title="Cờ Thú"
      manifest={manifest}
      match={match}
      onHome={onHome}
      secondButton="restart"
      boardRatio={geometry.width / geometry.height}
      status={status}
      statusIcon={state.result && !state.result.winner ? undefined : sprite(`ui/flag_${shown}`)}
      sideOptions={[
        { value: 'red', label: 'Đỏ (đi trước)' },
        { value: 'blue', label: 'Xanh (đi sau)' },
      ]}
      ruleLine={
        <>
          Đỏ ở phía dưới, Xanh ở phía trên · Nước thứ {match.ply} · {state.noCapturePly}/{state.rules.noCapturePlyLimit} nước
          không ăn quân
        </>
      }
      captures={[
        { label: 'Đỏ đã ăn', items: lost('blue') },
        { label: 'Xanh đã ăn', items: lost('red') },
      ]}
      resignLabel={match.mode === 'bot' ? 'Xin thua' : `${SIDE_NAMES[resigning]} xin thua`}
      onResign={() => match.commit(forfeit(state, resigning, 'resignation'))}
      board={
        <PieceBoard
          className="animal-board"
          geometry={geometry}
          boardHref={sprite(manifest.board.sprite)}
          label="Bàn cờ thú 7×9"
          pieces={pieces}
          marks={marks}
          pieceScale={0.9}
          topPieceId={last ? state.board[last.to.y]![last.to.x]?.id : null}
          layoutKey={`${match.game}`}
          interactive={actor !== null}
          isActionable={(x, y) => isOwn(x, y) || targetAt(x, y) !== undefined}
          describe={describe}
          onSquare={onSquare}
        />
      }
      settings={
        <Segmented
          label="Gợi ý ô đi được khi chọn quân"
          value={hints}
          options={[
            { value: 'on', label: 'Hiện' },
            { value: 'off', label: 'Ẩn' },
          ]}
          onChange={setHints}
        />
      }
      rules={
        <ul className="rules">
          <li>Mỗi bên có 8 quân. Đỏ đi trước; mỗi lượt đi một quân sang ô kề theo hàng ngang hoặc dọc.</li>
          <li>
            <strong>Thắng</strong> khi đưa một quân bất kỳ vào hang đối phương, khi đối phương hết quân hoặc không còn nước đi.
            Không được vào hang của chính mình.
          </li>
          <li>
            <strong>Ăn quân:</strong> một quân ăn được quân đối phương có số bằng hoặc nhỏ hơn nó: Voi 8, Sư tử 7, Hổ 6, Báo 5,
            Chó 4, Sói 3, Mèo 2, Chuột 1. Ngoại lệ: Chuột ăn được Voi, còn Voi không ăn được Chuột (trừ khi Chuột đang nằm
            trên bẫy của phe Voi).
          </li>
          <li>
            <strong>Bẫy:</strong> quân đứng trên bẫy của đối phương (viền đứt nét trên bàn) bị quân nào của đối phương cũng ăn
            được.
          </li>
          <li>
            <strong>Sông:</strong> chỉ Chuột xuống được nước. Chuột dưới nước không ăn được quân trên bờ và ngược lại.
          </li>
          <li>
            <strong>Nhảy sông:</strong> Sư tử và Hổ nhảy thẳng qua sông theo hàng ngang hoặc dọc, và ăn được quân ở bờ bên kia
            nếu đủ sức. Không nhảy được khi có Chuột (của bất kỳ bên nào) nằm trên đường nhảy.
          </li>
          <li>Hòa khi cùng một thế cờ lặp lại 3 lần, hoặc sau 50 nước mỗi bên không ăn quân.</li>
        </ul>
      }
    />
  );
}
