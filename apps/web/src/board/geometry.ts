import type { CellBoard, Manifest, PointBoard } from '../lib/assets';

export interface Box {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/** Ánh xạ tọa độ logic của engine (x, y) sang pixel của ảnh bàn. */
export interface BoardGeometry {
  width: number;
  height: number;
  cols: number;
  rows: number;
  /** Bàn đang xoay 180° (người chơi cầm bên phía trên của ảnh). */
  flip: boolean;
  box(x: number, y: number): Box;
}

/** Bàn có quân nằm trong ô (cờ vua, cờ thú). */
export function cellGeometry(manifest: Manifest<CellBoard>, flip = false): BoardGeometry {
  const { colEdges, rowEdges, cols, rows, sprite } = manifest.board;
  const image = manifest.sprites[sprite]!;
  return {
    width: image.w,
    height: image.h,
    cols,
    rows,
    flip,
    box(x, y) {
      const col = flip ? cols - 1 - x : x;
      const row = flip ? rows - 1 - y : y;
      const x0 = colEdges[col]!;
      const y0 = rowEdges[row]!;
      const w = colEdges[col + 1]! - x0;
      const h = rowEdges[row + 1]! - y0;
      return { cx: x0 + w / 2, cy: y0 + h / 2, w, h };
    },
  };
}

/** Bàn có quân nằm trên giao điểm (cờ tướng). Khoảng cách các hàng không đều nên luôn tra bảng xs/ys. */
export function pointGeometry(manifest: Manifest<PointBoard>, flip = false): BoardGeometry {
  const { xs, ys, cols, rows, sprite } = manifest.board;
  const image = manifest.sprites[sprite]!;
  const w = (xs[cols - 1]! - xs[0]!) / (cols - 1);
  const h = (ys[rows - 1]! - ys[0]!) / (rows - 1);
  return {
    width: image.w,
    height: image.h,
    cols,
    rows,
    flip,
    box(x, y) {
      return { cx: xs[flip ? cols - 1 - x : x]!, cy: ys[flip ? rows - 1 - y : y]!, w, h };
    },
  };
}
