import type { GameState, Player, Position } from '@vnplay/caro';
import type { KeyboardEvent } from 'react';
import { type CellBoard, type Manifest, spriteUrl } from '../lib/assets';
import { pieceSprite, type Skin, winLineSprite } from './skins';

interface Props {
  manifest: Manifest<CellBoard>;
  state: GameState;
  skin: Skin;
  /** Người chơi được phép đặt quân lúc này; null = khóa bàn (ván xong, hoặc máy đang đi). */
  canPlay: Player | null;
  onPlay: (pos: Position) => void;
}

const PIECE_SCALE = 0.9;

/**
 * Bàn caro vẽ bằng SVG theo đúng hệ tọa độ pixel của ảnh bàn (viewBox = kích thước ảnh),
 * nên vị trí ô lấy thẳng từ manifest và tự co giãn theo màn hình.
 */
export function CaroBoard({ manifest, state, skin, canPlay, onPlay }: Props) {
  const { colEdges, rowEdges } = manifest.board;
  const boardSprite = manifest.sprites[manifest.board.sprite]!;
  const size = state.rules.size;
  const cell = (row: number, col: number) => {
    const x = colEdges[col]!;
    const y = rowEdges[row]!;
    const w = colEdges[col + 1]! - x;
    const h = rowEdges[row + 1]! - y;
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  };
  const cellSize = (colEdges[size]! - colEdges[0]!) / size;

  const last = state.moves[state.moves.length - 1];
  const winning = new Set(state.winningLines.flat().map((p) => `${p.row},${p.col}`));
  const wonByLine = winning.size > 0;

  const onKey = (event: KeyboardEvent<SVGRectElement>, row: number, col: number) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onPlay({ row, col });
      return;
    }
    const step: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const delta = step[event.key];
    if (!delta) return;
    event.preventDefault();
    const r = Math.min(size - 1, Math.max(0, row + delta[0]));
    const c = Math.min(size - 1, Math.max(0, col + delta[1]));
    event.currentTarget.ownerSVGElement?.querySelector<SVGRectElement>(`[data-cell="${r},${c}"]`)?.focus();
  };

  return (
    <svg
      className={`caro-board${wonByLine ? ' is-won' : ''}`}
      viewBox={`0 0 ${boardSprite.w} ${boardSprite.h}`}
      role="group"
      aria-label={`Bàn cờ caro ${size}×${size}`}
    >
      <image href={spriteUrl(manifest, manifest.board.sprite)} width={boardSprite.w} height={boardSprite.h} />

      {last && (
        <rect
          className="last-move"
          x={cell(last.row, last.col).x + 2}
          y={cell(last.row, last.col).y + 2}
          width={cell(last.row, last.col).w - 4}
          height={cell(last.row, last.col).h - 4}
          rx={6}
        />
      )}

      {state.board.map((line, row) =>
        line.map((value, col) => {
          const box = cell(row, col);
          const side = Math.min(box.w, box.h) * PIECE_SCALE;
          const image = { x: box.cx - side / 2, y: box.cy - side / 2, width: side, height: side };
          const playable = value === null && canPlay !== null;
          const isLast = last?.row === row && last.col === col;
          return (
            <g key={`${row},${col}`} className={`cell${playable ? ' is-playable' : ''}`}>
              {value && (
                <image
                  className={`piece${isLast ? ' is-new' : ''}${winning.has(`${row},${col}`) ? ' is-winning' : ''}`}
                  href={spriteUrl(manifest, pieceSprite(skin, value))}
                  {...image}
                />
              )}
              {playable && <image className="ghost" href={spriteUrl(manifest, pieceSprite(skin, canPlay))} {...image} />}
              <rect
                className="hit"
                data-cell={`${row},${col}`}
                x={box.x}
                y={box.y}
                width={box.w}
                height={box.h}
                role="button"
                tabIndex={row === (last?.row ?? 7) && col === (last?.col ?? 7) ? 0 : -1}
                aria-label={`Hàng ${row + 1}, cột ${col + 1}: ${value ?? 'trống'}`}
                aria-disabled={!playable}
                onClick={() => playable && onPlay({ row, col })}
                onKeyDown={(event) => onKey(event, row, col)}
              />
            </g>
          );
        }),
      )}

      {state.result.kind === 'win' &&
        state.winningLines.map((cells, index) => {
          const a = cell(cells[0]!.row, cells[0]!.col);
          const b = cell(cells[cells.length - 1]!.row, cells[cells.length - 1]!.col);
          const line = winLineSprite(skin, state.result.kind === 'win' ? state.result.winner : 'X');
          const sprite = manifest.sprites[line.name]!;
          const length = Math.hypot(b.cx - a.cx, b.cy - a.cy);
          // `inset` = phần quầng sáng thừa ở mỗi đầu sprite, để hai đầu vạch nằm đúng tâm hai ô ngoài cùng.
          const width = (length + cellSize * line.overhang) / (1 - 2 * line.inset);
          const height = Math.min((width * sprite.h) / sprite.w, cellSize * 1.7);
          const angle = (Math.atan2(b.cy - a.cy, b.cx - a.cx) * 180) / Math.PI;
          return (
            <image
              key={index}
              className="win-line"
              href={spriteUrl(manifest, line.name)}
              x={-width / 2}
              y={-height / 2}
              width={width}
              height={height}
              preserveAspectRatio="none"
              transform={`translate(${(a.cx + b.cx) / 2} ${(a.cy + b.cy) / 2}) rotate(${angle})`}
            />
          );
        })}
    </svg>
  );
}
