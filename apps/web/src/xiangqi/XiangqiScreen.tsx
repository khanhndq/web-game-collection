import {
  forfeit,
  type GameState,
  getLegalMoves,
  initializeGame,
  isInCheck,
  makeMove,
  type Move,
  type Piece,
  type PieceType,
  type Point,
  type ResultReason,
  type Side,
} from '@vnplay/xiangqi';
import { pointGeometry } from '../board/geometry';
import { MatchScreen } from '../board/MatchScreen';
import { type BoardMark, type BoardPiece, PieceBoard } from '../board/PieceBoard';
import { describeStatus, type MatchRules, useMatch, useSelection } from '../board/useMatch';
import { type Manifest, type PointBoard, spriteUrl, useManifest } from '../lib/assets';
import { oneOf, usePersistentState } from '../lib/storage';
import { Segmented } from '../ui/controls';
import { useBot } from './useBot';

const RULES: MatchRules<GameState, Move, Side> = {
  key: 'xiangqi',
  sides: ['red', 'black'],
  create: () => initializeGame(),
  turn: (state) => state.turn,
  finished: (state) => state.result !== null,
  apply: (state, move) => {
    const outcome = makeMove(state, move);
    return outcome.ok ? outcome.state : null;
  },
};
const SIDE_NAMES: Record<Side, string> = { red: 'Đỏ', black: 'Đen' };
const PIECE_NAMES: Record<PieceType, string> = { K: 'Tướng', A: 'Sĩ', E: 'Tượng', R: 'Xe', H: 'Mã', C: 'Pháo', P: 'Tốt' };
const PIECE_ORDER: PieceType[] = ['R', 'C', 'H', 'E', 'A', 'P', 'K'];
const REASONS: Record<ResultReason, string> = {
  checkmate: 'chiếu bí',
  stalemate: '{loser} hết nước đi',
  resignation: '{loser} xin thua',
  timeout: '{loser} hết giờ',
  agreement: 'hai bên đồng ý',
  repetition: 'thế cờ lặp lại 3 lần',
  perpetual_check: '{loser} chiếu mãi không đổi nước',
  no_capture_limit: '50 nước mỗi bên không ăn quân',
};
const ON_OFF = ['on', 'off'] as const;

export function XiangqiScreen({ onHome }: { onHome: () => void }) {
  const { manifest, error } = useManifest<PointBoard>('xiangqi-chess');
  if (error) return <p className="screen-message">Không tải được dữ liệu game: {error}</p>;
  if (!manifest) return <p className="screen-message">Đang tải…</p>;
  return <XiangqiGame manifest={manifest} onHome={onHome} />;
}

const pieceSprite = (piece: Piece) => `pieces/${piece.side}_${piece.type.toLowerCase()}`;

function XiangqiGame({ manifest, onHome }: { manifest: Manifest<PointBoard>; onHome: () => void }) {
  const match = useMatch<GameState, Move, Side>(RULES, useBot());
  const { state, actor } = match;
  const [hints, setHints] = usePersistentState<(typeof ON_OFF)[number]>('vnplay.hints', 'on', oneOf(ON_OFF));
  const [selected, select] = useSelection<GameState, Point>(state);
  // Đấu máy mà cầm Đen thì xoay bàn để quân mình ở phía dưới.
  const flip = match.mode === 'bot' && match.humanSide === 'black';
  const geometry = pointGeometry(manifest, flip);
  const sprite = (name: string) => spriteUrl(manifest, name);

  const targets = selected ? getLegalMoves(state, selected) : [];
  const targetAt = (x: number, y: number) => targets.find((m) => m.to.x === x && m.to.y === y);
  const isOwn = (x: number, y: number) => actor !== null && state.board[y]![x]?.side === actor;

  const onSquare = (x: number, y: number) => {
    const move = targetAt(x, y);
    if (selected && move) {
      match.play(move);
      return;
    }
    select(isOwn(x, y) && !(selected && selected.x === x && selected.y === y) ? { x, y } : null);
  };

  const pieces: BoardPiece[] = [];
  const marks: BoardMark[] = [];
  const checked = !state.result && isInCheck(state, state.turn);
  state.board.forEach((row, y) =>
    row.forEach((piece, x) => {
      if (!piece) return;
      const info = manifest.sprites[pieceSprite(piece)]!;
      pieces.push({ id: piece.id, x, y, href: sprite(pieceSprite(piece)), aspect: info.w / info.h });
      const lostKing = state.result?.reason === 'checkmate' && state.result.winner !== piece.side;
      if (piece.type === 'K' && piece.side === state.turn && (checked || lostKing)) {
        marks.push({ key: 'check', x, y, layer: 'under', shape: 'circle', className: 'mark-check', size: 1.12 });
      }
    }),
  );
  const last = state.history.at(-1);
  if (last) {
    const { from, to } = last.move;
    marks.push({ key: 'last-from', x: from.x, y: from.y, layer: 'under', shape: 'circle', className: 'mark-last-from', size: 0.34 });
    marks.push({ key: 'last-to', x: to.x, y: to.y, layer: 'over', shape: 'circle', className: 'mark-last-to', size: 0.94 });
  }
  if (selected) {
    marks.push({ key: 'selected', x: selected.x, y: selected.y, layer: 'over', href: sprite('highlight/selected'), size: 1.04 });
    if (hints === 'on') {
      for (const move of targets) {
        const capture = state.board[move.to.y]![move.to.x] !== null;
        marks.push({
          key: `to-${move.to.x},${move.to.y}`,
          x: move.to.x,
          y: move.to.y,
          layer: 'over',
          href: sprite(capture ? 'highlight/capture' : 'highlight/move'),
          className: 'mark-target',
          size: capture ? 1 : 0.62,
        });
      }
    }
  }

  const describe = (x: number, y: number) => {
    const piece = state.board[y]![x];
    const occupant = piece ? `${PIECE_NAMES[piece.type]} ${SIDE_NAMES[piece.side]}` : 'trống';
    const target = targetAt(x, y);
    return `Cột ${x + 1}, hàng ${y + 1}: ${occupant}${target ? (piece ? ', ăn được' : ', đi được') : ''}`;
  };

  const status = describeStatus({
    mode: match.mode,
    humanSide: match.humanSide,
    names: SIDE_NAMES,
    turn: state.turn,
    thinking: match.thinking,
    check: checked,
    result: state.result && { winner: state.result.winner, reason: REASONS[state.result.reason] },
  });
  const resigning = match.mode === 'bot' ? match.humanSide : state.turn;
  const shown = state.result?.winner ?? state.turn;
  const taken = (by: Side) =>
    state.history
      .filter((record) => record.mover === by && record.captured)
      .map((record) => record.captured!)
      .sort((a, b) => PIECE_ORDER.indexOf(a.type) - PIECE_ORDER.indexOf(b.type))
      .map((piece) => ({ key: piece.id, href: sprite(pieceSprite(piece)) }));

  return (
    <MatchScreen
      className="xiangqi"
      sounds="xiangqi"
      title="Cờ Tướng"
      manifest={manifest}
      match={match}
      onHome={onHome}
      secondButton="restart"
      boardRatio={geometry.width / geometry.height}
      status={status}
      check={checked}
      statusIcon={state.result && !state.result.winner ? undefined : sprite(`ui/side_${shown}`)}
      sideOptions={[
        { value: 'red', label: 'Đỏ (đi trước)' },
        { value: 'black', label: 'Đen (đi sau)' },
      ]}
      ruleLine={
        <>
          Luật giải trí (chưa phân xử đuổi dai) · Nước thứ {match.ply} · {state.noCapturePly}/{state.rules.noCapturePlyLimit}{' '}
          nước không ăn quân
        </>
      }
      captures={[
        { label: 'Đỏ đã ăn', items: taken('red') },
        { label: 'Đen đã ăn', items: taken('black') },
      ]}
      resignLabel={match.mode === 'bot' ? 'Xin thua' : `${SIDE_NAMES[resigning]} xin thua`}
      onResign={() => match.commit(forfeit(state, resigning, 'resignation'))}
      board={
        <PieceBoard
          className="xiangqi-board"
          geometry={geometry}
          boardHref={sprite(manifest.board.sprite)}
          label="Bàn cờ tướng 9×10"
          pieces={pieces}
          marks={marks}
          pieceScale={0.9}
          topPieceId={last?.pieceId}
          layoutKey={`${match.game}-${flip}`}
          interactive={actor !== null}
          isActionable={(x, y) => isOwn(x, y) || targetAt(x, y) !== undefined}
          describe={describe}
          onSquare={onSquare}
        />
      }
      settings={
        <Segmented
          label="Gợi ý điểm đi được khi chọn quân"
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
          <li>Đỏ đi trước. Quân đặt trên giao điểm; thắng khi chiếu bí Tướng đối phương.</li>
          <li>
            <strong>Tướng</strong> đi một bước ngang hoặc dọc trong cung. <strong>Sĩ</strong> đi một bước chéo trong cung. Hai
            Tướng không được đối mặt nhau trên cùng một cột mà không có quân chắn giữa.
          </li>
          <li>
            <strong>Tượng</strong> đi chéo hai bước, không qua sông, bị cản khi có quân ở giữa. <strong>Mã</strong> đi hình chữ
            L, bị cản khi có quân đứng sát theo hướng đi thẳng.
          </li>
          <li>
            <strong>Xe</strong> đi ngang dọc tùy ý. <strong>Pháo</strong> đi như Xe nhưng khi ăn phải nhảy qua đúng một quân.
          </li>
          <li>
            <strong>Tốt</strong> tiến từng bước; qua sông rồi được đi ngang, không bao giờ lùi.
          </li>
          <li>Không được đi nước để Tướng mình bị chiếu. Hết nước đi hợp lệ là thua, kể cả khi không bị chiếu (bí nước).</li>
          <li>
            <strong>Luật giải trí của bản này:</strong> một thế cờ lặp lại 3 lần thì hòa; riêng bên nào chiếu liên tục trong suốt
            vòng lặp thì bên đó thua. Sau 50 nước mỗi bên không ăn quân thì hòa.
          </li>
          <li>
            Bản này <strong>chưa phân xử đuổi dai</strong> (đuổi mãi một quân) và chưa áp dụng đầy đủ luật thi đấu Việt Nam hay
            WXF, nên không dùng làm chuẩn cho thi đấu xếp hạng.
          </li>
        </ul>
      }
    />
  );
}
