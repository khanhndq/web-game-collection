import {
  claimDraw,
  forfeit,
  type GameState,
  getDrawClaim,
  getLegalMoves,
  initializeGame,
  isCheck,
  makeMove,
  type Move,
  type Piece,
  type PieceType,
  PROMOTIONS,
  type ResultReason,
  type Side,
  type Square,
} from '@vnplay/chess';
import { useState } from 'react';
import { cellGeometry } from '../board/geometry';
import { MatchScreen } from '../board/MatchScreen';
import { type BoardMark, type BoardPiece, PieceBoard } from '../board/PieceBoard';
import { describeStatus, type MatchRules, useMatch, useSelection } from '../board/useMatch';
import { type CellBoard, type Manifest, spriteUrl, useManifest } from '../lib/assets';
import { oneOf, usePersistentState } from '../lib/storage';
import { Dialog, Segmented } from '../ui/controls';
import { useBot } from './useBot';

const RULES: MatchRules<GameState, Move, Side> = {
  key: 'chess',
  sides: ['white', 'black'],
  create: () => initializeGame(),
  turn: (state) => state.turn,
  finished: (state) => state.result !== null,
  apply: (state, move) => {
    const outcome = makeMove(state, move);
    return outcome.ok ? outcome.state : null;
  },
};
const SIDE_NAMES: Record<Side, string> = { white: 'Trắng', black: 'Đen' };
const PIECE_NAMES: Record<PieceType, string> = { K: 'Vua', Q: 'Hậu', R: 'Xe', B: 'Tượng', N: 'Mã', P: 'Tốt' };
const PIECE_ORDER: PieceType[] = ['Q', 'R', 'B', 'N', 'P', 'K'];
const REASONS: Record<ResultReason, string> = {
  checkmate: 'chiếu hết',
  stalemate: 'hết nước đi nhưng không bị chiếu',
  dead_position: 'không bên nào đủ quân để chiếu hết',
  fivefold_repetition: 'thế cờ lặp lại 5 lần',
  seventy_five_moves: '75 nước mỗi bên không ăn quân, không đi Tốt',
  threefold_repetition: 'thế cờ lặp lại 3 lần',
  fifty_moves: '50 nước mỗi bên không ăn quân, không đi Tốt',
  agreement: 'hai bên đồng ý',
  resignation: '{loser} xin thua',
  timeout: '{loser} hết giờ',
};
const CLAIM_NAMES = { threefold_repetition: 'thế cờ lặp lại 3 lần', fifty_moves: 'luật 50 nước' };
const ON_OFF = ['on', 'off'] as const;
type OnOff = (typeof ON_OFF)[number];

export function ChessScreen({ onHome }: { onHome: () => void }) {
  const { manifest, error } = useManifest<CellBoard>('chess');
  if (error) return <p className="screen-message">Không tải được dữ liệu game: {error}</p>;
  if (!manifest) return <p className="screen-message">Đang tải…</p>;
  return <ChessGame manifest={manifest} onHome={onHome} />;
}

const pieceSprite = (side: Side, type: PieceType) => `pieces/${side}_${type.toLowerCase()}`;
const squareName = (x: number, y: number) => `${'abcdefgh'[x]}${8 - y}`;

function ChessGame({ manifest, onHome }: { manifest: Manifest<CellBoard>; onHome: () => void }) {
  const match = useMatch<GameState, Move, Side>(RULES, useBot());
  const { state, actor } = match;
  const [hints, setHints] = usePersistentState<OnOff>('vnplay.hints', 'on', oneOf(ON_OFF));
  const [autoQueen, setAutoQueen] = usePersistentState<OnOff>('chess.autoQueen', 'off', oneOf(ON_OFF));
  const [selected, select] = useSelection<GameState, Square>(state);
  /** Nước phong cấp đang chờ người chơi chọn quân. */
  const [promoting, setPromoting] = useSelection<GameState, Move>(state);
  const [claimOpen, setClaimOpen] = useState(false);
  // Đấu máy mà cầm Đen thì xoay bàn để quân mình ở phía dưới.
  const flip = match.mode === 'bot' && match.humanSide === 'black';
  const geometry = cellGeometry(manifest, flip);
  const sprite = (name: string) => spriteUrl(manifest, name);
  const at = (x: number, y: number): Piece | null => state.board[y * 8 + x] ?? null;

  const targets = selected ? getLegalMoves(state, selected) : [];
  const targetAt = (x: number, y: number) => targets.find((m) => m.to.x === x && m.to.y === y);
  const isOwn = (x: number, y: number) => actor !== null && at(x, y)?.side === actor;

  const onSquare = (x: number, y: number) => {
    const move = targetAt(x, y);
    if (selected && move) {
      const plain: Move = { from: move.from, to: move.to };
      if (!move.promotion) match.play(plain);
      else if (autoQueen === 'on') match.play({ ...plain, promotion: 'Q' });
      else setPromoting(plain);
      return;
    }
    select(isOwn(x, y) && !(selected && selected.x === x && selected.y === y) ? { x, y } : null);
  };

  const pieces: BoardPiece[] = [];
  const marks: BoardMark[] = [];
  const checked = isCheck(state);
  const last = state.history.at(-1);
  if (last) {
    for (const [key, square] of [['last-from', last.move.from], ['last-to', last.move.to]] as const) {
      marks.push({ key, x: square.x, y: square.y, layer: 'under', href: sprite('highlight/last_move'), className: 'mark-last', size: 1 });
    }
  }
  state.board.forEach((piece, index) => {
    if (!piece) return;
    const x = index & 7;
    const y = index >> 3;
    const name = pieceSprite(piece.side, piece.type);
    const info = manifest.sprites[name]!;
    pieces.push({ id: piece.id, x, y, href: sprite(name), aspect: info.w / info.h });
    if (piece.type === 'K' && piece.side === state.turn && checked) {
      marks.push({ key: 'check', x, y, layer: 'under', shape: 'rect', className: 'mark-check', size: 0.96 });
    }
  });
  if (selected) {
    marks.push({ key: 'selected', x: selected.x, y: selected.y, layer: 'under', href: sprite('highlight/selected'), size: 1.08 });
    if (hints === 'on') {
      const seen = new Set<string>();
      for (const move of targets) {
        const key = `to-${move.to.x},${move.to.y}`;
        if (seen.has(key)) continue; // bốn lựa chọn phong cấp chung một ô đích
        seen.add(key);
        marks.push({
          key,
          x: move.to.x,
          y: move.to.y,
          layer: 'over',
          href: sprite(move.capture ? 'highlight/capture_ring' : 'highlight/move_dot'),
          className: 'mark-target',
          size: move.capture ? 0.98 : 0.36,
        });
      }
    }
  }

  const describe = (x: number, y: number) => {
    const piece = at(x, y);
    const occupant = piece ? `${PIECE_NAMES[piece.type]} ${SIDE_NAMES[piece.side]}` : 'trống';
    const target = targetAt(x, y);
    return `${squareName(x, y)}: ${occupant}${target ? (target.capture ? ', ăn được' : ', đi được') : ''}`;
  };

  const result = state.result;
  // Xin thua hoặc hết giờ trước đối thủ không còn đủ quân chiếu hết thì chỉ hòa.
  const reason =
    result && (result.winner === null && (result.reason === 'resignation' || result.reason === 'timeout')
      ? 'đối phương không đủ quân để chiếu hết'
      : REASONS[result.reason]);
  const status = describeStatus({
    mode: match.mode,
    humanSide: match.humanSide,
    names: SIDE_NAMES,
    turn: state.turn,
    thinking: match.thinking,
    check: checked && !result,
    result: result && { winner: result.winner, reason: reason! },
  });
  const resigning = match.mode === 'bot' ? match.humanSide : state.turn;
  const shown = result?.winner ?? state.turn;
  const claim = actor !== null ? getDrawClaim(state) : null;
  const taken = (by: Side) =>
    state.history
      .filter((record) => record.mover === by && record.captured)
      .map((record) => record.captured!)
      .sort((a, b) => PIECE_ORDER.indexOf(a.type) - PIECE_ORDER.indexOf(b.type))
      .map((piece) => ({ key: piece.id, href: sprite(pieceSprite(piece.side, piece.type)) }));

  return (
    <>
      <MatchScreen
        className="chess"
        sounds="chess"
        title="Cờ Vua"
        manifest={manifest}
        match={match}
        onHome={onHome}
        secondButton="redo"
        boardRatio={geometry.width / geometry.height}
        status={status}
        check={checked && !result}
        statusIcon={result && !result.winner ? undefined : sprite(pieceSprite(shown, 'K'))}
        sideOptions={[
          { value: 'white', label: 'Trắng (đi trước)' },
          { value: 'black', label: 'Đen (đi sau)' },
        ]}
        actions={
          claim && (
            <button type="button" className="secondary" onClick={() => setClaimOpen(true)}>
              Xin hòa ({CLAIM_NAMES[claim]})
            </button>
          )
        }
        ruleLine={
          <>
            Nước thứ {state.fullmoveNumber} · {Math.floor(state.halfmoveClock / 2)}/50 nước không ăn quân, không đi Tốt
          </>
        }
        captures={[
          { label: 'Trắng đã ăn', items: taken('white') },
          { label: 'Đen đã ăn', items: taken('black') },
        ]}
        resignLabel={match.mode === 'bot' ? 'Xin thua' : `${SIDE_NAMES[resigning]} xin thua`}
        onResign={() => match.commit(forfeit(state, resigning, 'resignation'))}
        board={
          <PieceBoard
            className="chess-board"
            geometry={geometry}
            boardHref={sprite(manifest.board.sprite)}
            label="Bàn cờ vua 8×8"
            pieces={pieces}
            marks={marks}
            pieceScale={0.98}
            pieceAnchor="bottom"
            topPieceId={last ? at(last.move.to.x, last.move.to.y)?.id : null}
            layoutKey={`${match.game}-${flip}`}
            interactive={actor !== null}
            isActionable={(x, y) => isOwn(x, y) || targetAt(x, y) !== undefined}
            describe={describe}
            onSquare={onSquare}
          />
        }
        settings={
          <>
            <Segmented
              label="Gợi ý ô đi được khi chọn quân"
              value={hints}
              options={[
                { value: 'on', label: 'Hiện' },
                { value: 'off', label: 'Ẩn' },
              ]}
              onChange={setHints}
            />
            <Segmented
              label="Tốt tới hàng cuối"
              value={autoQueen}
              options={[
                { value: 'off', label: 'Hỏi chọn quân' },
                { value: 'on', label: 'Luôn phong Hậu' },
              ]}
              onChange={setAutoQueen}
            />
          </>
        }
        rules={
          <ul className="rules">
            <li>Trắng đi trước. Thắng khi chiếu hết: Vua đối phương bị chiếu và không còn nước nào thoát.</li>
            <li>
              <strong>Vua</strong> đi một ô mọi hướng. <strong>Hậu</strong> đi ngang, dọc, chéo tùy ý. <strong>Xe</strong> đi
              ngang dọc. <strong>Tượng</strong> đi chéo. <strong>Mã</strong> đi hình chữ L và nhảy qua được quân khác.
            </li>
            <li>
              <strong>Tốt</strong> tiến một ô (hai ô ở nước đầu tiên), ăn chéo về phía trước. Tới hàng cuối thì phong thành Hậu,
              Xe, Tượng hoặc Mã.
            </li>
            <li>
              <strong>Bắt tốt qua đường:</strong> khi Tốt đối phương vừa tiến hai ô và đứng ngang Tốt của bạn, bạn được ăn chéo
              vào ô nó vừa đi qua, chỉ ngay ở nước kế tiếp.
            </li>
            <li>
              <strong>Nhập thành:</strong> chọn Vua rồi bấm ô cách hai bước về phía Xe. Chỉ được khi Vua và Xe đó chưa đi, giữa
              chúng không có quân, Vua không đang bị chiếu và không đi qua hay tới ô bị tấn công.
            </li>
            <li>Không được đi nước để Vua mình bị chiếu.</li>
            <li>
              <strong>Hòa</strong> khi bên đến lượt hết nước đi mà không bị chiếu, khi không bên nào đủ quân để chiếu hết, khi
              thế cờ lặp lại 5 lần, hoặc sau 75 nước mỗi bên không ăn quân và không đi Tốt.
            </li>
            <li>
              Khi thế cờ lặp lại 3 lần, hoặc sau 50 nước mỗi bên không ăn quân và không đi Tốt, bên đến lượt có thể bấm{' '}
              <strong>Xin hòa</strong>. Máy không tự xin hòa.
            </li>
          </ul>
        }
      />

      {promoting && actor && (
        <Dialog title="Phong cấp Tốt thành" onClose={() => setPromoting(null)}>
          <div className="promotion-grid">
            {PROMOTIONS.map((type) => (
              <button key={type} type="button" onClick={() => match.play({ ...promoting, promotion: type })}>
                <img src={sprite(pieceSprite(actor, type))} alt="" />
                {PIECE_NAMES[type]}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {claimOpen && claim && (
        <Dialog title="Xin hòa?" onClose={() => setClaimOpen(false)}>
          <p className="confirm-text">Ván đấu sẽ kết thúc với kết quả hòa ({CLAIM_NAMES[claim]}).</p>
          <div className="panel-row">
            <button type="button" className="secondary" onClick={() => setClaimOpen(false)}>
              Chơi tiếp
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                match.commit(claimDraw(state));
                setClaimOpen(false);
              }}
            >
              Xin hòa
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
