import { type KeyboardEvent, useLayoutEffect, useRef, useState } from 'react';
import type { BoardGeometry } from './geometry';

export interface BoardPiece {
  /** Định danh ổn định của quân, để quân trượt từ ô cũ sang ô mới. */
  id: string;
  x: number;
  y: number;
  href: string;
  /** Tỉ lệ rộng / cao của ảnh quân. */
  aspect: number;
}

export interface BoardMark {
  key: string;
  x: number;
  y: number;
  /** Vẽ dưới hay trên quân cờ. */
  layer: 'under' | 'over';
  /** Ảnh đánh dấu; không có thì vẽ hình theo `shape` và tô bằng CSS qua `className`. */
  href?: string;
  shape?: 'rect' | 'circle';
  className?: string;
  /** Kích thước so với ô (1 = vừa ô). */
  size: number;
}

interface Props {
  className: string;
  geometry: BoardGeometry;
  boardHref: string;
  label: string;
  pieces: BoardPiece[];
  marks: BoardMark[];
  /** Chiều cao quân so với chiều cao ô. */
  pieceScale: number;
  /** 'bottom': chân quân đặt sát đáy ô (quân cờ vua dạng đứng). */
  pieceAnchor?: 'center' | 'bottom';
  /** Quân vừa đi, vẽ trên cùng để không bị quân khác che khi trượt. */
  topPieceId?: string | null;
  /** Đổi giá trị này (lật bàn, ván mới) thì quân nhảy thẳng về chỗ, không trượt. */
  layoutKey: string;
  /** false = khóa bàn (ván xong hoặc máy đang đi). */
  interactive: boolean;
  /** Ô bấm được (quân của mình hoặc đích hợp lệ), để đổi con trỏ chuột. */
  isActionable: (x: number, y: number) => boolean;
  describe: (x: number, y: number) => string;
  onSquare: (x: number, y: number) => void;
}

const SLIDE_MS = 200;

/**
 * Bàn cờ quân vẽ bằng SVG theo hệ tọa độ pixel của ảnh bàn (viewBox = kích thước ảnh),
 * dùng chung cho cờ thú, cờ tướng và cờ vua.
 */
export function PieceBoard(props: Props) {
  const { geometry, pieces, marks, pieceScale, pieceAnchor = 'center', layoutKey } = props;
  const { cols, rows, flip } = geometry;
  const nodes = useRef(new Map<string, SVGImageElement>());
  const previous = useRef<{ layoutKey: string; at: Map<string, { x: number; y: number }> }>({ layoutKey, at: new Map() });
  const [cursor, setCursor] = useState({ x: 0, y: flip ? 0 : rows - 1 });

  const placed = pieces
    .map((piece) => {
      const box = geometry.box(piece.x, piece.y);
      const h = box.h * pieceScale;
      const w = h * piece.aspect;
      const top = pieceAnchor === 'bottom' ? box.cy + box.h / 2 - box.h * 0.04 - h : box.cy - h / 2;
      return { ...piece, w, h, left: box.cx - w / 2, top };
    })
    .sort((a, b) => Number(a.id === props.topPieceId) - Number(b.id === props.topPieceId) || (a.id < b.id ? -1 : 1));

  // Trượt quân từ vị trí cũ tới vị trí mới (FLIP), sau khi DOM đã ở vị trí mới.
  useLayoutEffect(() => {
    const before = previous.current;
    const animate =
      before.layoutKey === layoutKey && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = new Map<string, { x: number; y: number }>();
    for (const piece of placed) {
      at.set(piece.id, { x: piece.left, y: piece.top });
      const old = before.at.get(piece.id);
      const node = nodes.current.get(piece.id);
      if (!animate || !old || !node || (old.x === piece.left && old.y === piece.top)) continue;
      node.animate(
        [{ transform: `translate(${old.x - piece.left}px, ${old.y - piece.top}px)` }, { transform: 'translate(0, 0)' }],
        { duration: SLIDE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
      );
    }
    previous.current = { layoutKey, at };
  });

  const drawMark = (mark: BoardMark) => {
    const box = geometry.box(mark.x, mark.y);
    const w = box.w * mark.size;
    const h = box.h * mark.size;
    if (mark.href) {
      return (
        <image key={mark.key} className={mark.className} href={mark.href} x={box.cx - w / 2} y={box.cy - h / 2} width={w} height={h} />
      );
    }
    if (mark.shape === 'circle') {
      return <circle key={mark.key} className={mark.className} cx={box.cx} cy={box.cy} r={Math.min(w, h) / 2} />;
    }
    return (
      <rect key={mark.key} className={mark.className} x={box.cx - w / 2} y={box.cy - h / 2} width={w} height={h} rx={w * 0.08} />
    );
  };

  const onKey = (event: KeyboardEvent<SVGRectElement>, x: number, y: number) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (props.interactive) props.onSquare(x, y);
      return;
    }
    const step: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    const delta = step[event.key];
    if (!delta) return;
    event.preventDefault();
    // Phím mũi tên đi theo hướng trên màn hình, nên đảo dấu khi bàn đang lật.
    const sign = flip ? -1 : 1;
    const nx = Math.min(cols - 1, Math.max(0, x + delta[0] * sign));
    const ny = Math.min(rows - 1, Math.max(0, y + delta[1] * sign));
    event.currentTarget.ownerSVGElement?.querySelector<SVGRectElement>(`[data-cell="${nx},${ny}"]`)?.focus();
  };

  const squares: { x: number; y: number }[] = [];
  // Thứ tự DOM theo màn hình (trên xuống, trái sang phải) để trình đọc màn hình duyệt đúng chiều.
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      squares.push({ x: flip ? cols - 1 - col : col, y: flip ? rows - 1 - row : row });
    }
  }

  return (
    <svg
      className={`piece-board ${props.className}${props.interactive ? '' : ' is-locked'}`}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      role="group"
      aria-label={props.label}
    >
      <image href={props.boardHref} width={geometry.width} height={geometry.height} />
      <g className="pb-marks">{marks.filter((m) => m.layer === 'under').map(drawMark)}</g>
      <g className="pb-pieces">
        {placed.map((piece) => (
          <image
            key={piece.id}
            ref={(node) => {
              if (node) nodes.current.set(piece.id, node);
              else nodes.current.delete(piece.id);
            }}
            href={piece.href}
            x={piece.left}
            y={piece.top}
            width={piece.w}
            height={piece.h}
          />
        ))}
      </g>
      <g className="pb-marks">{marks.filter((m) => m.layer === 'over').map(drawMark)}</g>
      <g>
        {squares.map(({ x, y }) => {
          const box = geometry.box(x, y);
          const actionable = props.interactive && props.isActionable(x, y);
          return (
            <rect
              key={`${x},${y}`}
              className={`pb-hit${actionable ? ' is-actionable' : ''}`}
              data-cell={`${x},${y}`}
              x={box.cx - box.w / 2}
              y={box.cy - box.h / 2}
              width={box.w}
              height={box.h}
              rx={box.w * 0.1}
              role="button"
              tabIndex={cursor.x === x && cursor.y === y ? 0 : -1}
              aria-label={props.describe(x, y)}
              aria-disabled={!actionable}
              onFocus={() => setCursor({ x, y })}
              onClick={() => props.interactive && props.onSquare(x, y)}
              onKeyDown={(event) => onKey(event, x, y)}
            />
          );
        })}
      </g>
    </svg>
  );
}
