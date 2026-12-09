// Vẽ bàn bi-a bằng Canvas 2D. Toàn bộ hình (bàn, bi, cơ) vẽ bằng mã, không dùng ảnh,
// nên có thể thay bằng bộ ảnh riêng sau này mà không đụng tới luật hay vật lý.

import {
  BALL_RADIUS,
  CORNER_GAP,
  CUSHIONS,
  FOOT_SPOT,
  HEAD_SPOT,
  HEAD_STRING_X,
  POCKETS,
  TABLE_HEIGHT as H,
  TABLE_WIDTH as W,
  type Vec,
} from '@vnplay/eight-ball';

/** Bề rộng viền quanh mặt bàn (băng + thành gỗ) và riêng phần băng, theo đơn vị bàn. */
export const RAIL = 92;
const CUSHION = 32;
export const FULL_WIDTH = W + RAIL * 2;
export const FULL_HEIGHT = H + RAIL * 2;

export const BALL_COLORS = [
  '#f6f3ea',
  '#f2b90f',
  '#1f55c4',
  '#d62b1f',
  '#5b2a91',
  '#ee7a12',
  '#15803d',
  '#7b1e1e',
  '#151515',
  '#f2b90f',
  '#1f55c4',
  '#d62b1f',
  '#5b2a91',
  '#ee7a12',
  '#15803d',
  '#7b1e1e',
] as const;

/** Cách đặt bàn trên màn hình: `vertical` = xoay 90° cho điện thoại cầm dọc (đầu bàn ở phía trên). */
export interface View {
  cssWidth: number;
  cssHeight: number;
  /** Pixel CSS trên một đơn vị bàn. */
  scale: number;
  vertical: boolean;
  dpr: number;
}

export function makeView(cssWidth: number, vertical: boolean, dpr: number): View {
  const scale = cssWidth / (vertical ? FULL_HEIGHT : FULL_WIDTH);
  return { cssWidth, cssHeight: (vertical ? FULL_WIDTH : FULL_HEIGHT) * scale, scale, vertical, dpr };
}

export function toScreen(view: View, x: number, y: number): Vec {
  const { scale } = view;
  return view.vertical
    ? { x: (FULL_HEIGHT - (y + RAIL)) * scale, y: (x + RAIL) * scale }
    : { x: (x + RAIL) * scale, y: (y + RAIL) * scale };
}

export function toTable(view: View, sx: number, sy: number): Vec {
  const { scale } = view;
  return view.vertical
    ? { x: sy / scale - RAIL, y: FULL_HEIGHT - sx / scale - RAIL }
    : { x: sx / scale - RAIL, y: sy / scale - RAIL };
}

/** Đặt phép biến đổi để vẽ bằng tọa độ bàn (gốc = góc trên trái mặt bàn). */
export function enterTableSpace(ctx: CanvasRenderingContext2D, view: View): void {
  const s = view.scale * view.dpr;
  if (view.vertical) ctx.setTransform(0, s, -s, 0, FULL_HEIGHT * s, 0);
  else ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.translate(RAIL, RAIL);
}

/** Đặt phép biến đổi để vẽ bằng pixel CSS (bi và chữ số luôn đứng thẳng dù bàn xoay). */
export function enterScreenSpace(ctx: CanvasRenderingContext2D, view: View): void {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
}

function holeOf(index: number): { x: number; y: number; r: number } {
  const pocket = POCKETS[index]!;
  if (pocket.corner) return { x: pocket.x + (pocket.x === 0 ? -8 : 8), y: pocket.y + (pocket.y === 0 ? -8 : 8), r: 54 };
  return { x: pocket.x, y: pocket.y < 0 ? -26 : H + 26, r: 44 };
}

/** Tâm lỗ trên hình vẽ, nơi bi "chui" xuống. */
export function holeCenter(index: number): Vec {
  return holeOf(index);
}

/** Lớp nền tĩnh: thành gỗ, nỉ, băng, lỗ, các điểm mốc. */
export function drawTable(ctx: CanvasRenderingContext2D, view: View): void {
  enterTableSpace(ctx, view);

  const wood = ctx.createLinearGradient(-RAIL, -RAIL, W + RAIL, H + RAIL);
  wood.addColorStop(0, '#8f5229');
  wood.addColorStop(0.5, '#6f3d1c');
  wood.addColorStop(1, '#52290f');
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.roundRect(-RAIL, -RAIL, FULL_WIDTH, FULL_HEIGHT, 56);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 226, 170, 0.28)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-RAIL + 10, -RAIL + 10, FULL_WIDTH - 20, FULL_HEIGHT - 20, 48);
  ctx.stroke();

  // Nỉ: lòng bàn sáng ở giữa, tối dần ra mép.
  const cloth = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.62);
  cloth.addColorStop(0, '#16966a');
  cloth.addColorStop(1, '#0b6a45');
  ctx.fillStyle = cloth;
  ctx.fillRect(-CUSHION, -CUSHION, W + CUSHION * 2, H + CUSHION * 2);

  // Băng: hình thang giữa hai mỏ băng, phía sau rộng hơn phía mũi.
  for (const [ax, ay, bx, by] of CUSHIONS) {
    const horizontal = ay === by;
    const out = horizontal ? (ay === 0 ? -1 : 1) : ax === 0 ? -1 : 1;
    const cut = (end: number, max: number) => (Math.min(end, max - end) < CORNER_GAP + 1 ? CUSHION : CUSHION * 0.45);
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + cut(bx, W), by + out * CUSHION);
      ctx.lineTo(ax - cut(ax, W), ay + out * CUSHION);
    } else {
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + out * CUSHION, by + cut(by, H));
      ctx.lineTo(ax + out * CUSHION, ay - cut(ay, H));
    }
    ctx.closePath();
    ctx.fillStyle = '#0a5a3a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 255, 220, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  // Vạch đầu bàn và hai điểm mốc.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(HEAD_STRING_X, 0);
  ctx.lineTo(HEAD_STRING_X, H);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  for (const spot of [HEAD_SPOT, FOOT_SPOT]) {
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < POCKETS.length; i++) {
    const hole = holeOf(i);
    ctx.fillStyle = '#2b170a';
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.r + 7, 0, Math.PI * 2);
    ctx.fill();
    const depth = ctx.createRadialGradient(hole.x, hole.y, hole.r * 0.2, hole.x, hole.y, hole.r);
    depth.addColorStop(0, '#000');
    depth.addColorStop(1, '#17120e');
    ctx.fillStyle = depth;
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Các điểm ngắm trên thành gỗ.
  ctx.fillStyle = '#f3e3b0';
  const diamond = (x: number, y: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y - 9);
    ctx.lineTo(x + 7, y);
    ctx.lineTo(x, y + 9);
    ctx.lineTo(x - 7, y);
    ctx.fill();
  };
  const offset = CUSHION + (RAIL - CUSHION) / 2;
  for (let k = 1; k < 8; k++) {
    if (k === 4) continue;
    diamond((W * k) / 8, -offset);
    diamond((W * k) / 8, H + offset);
  }
  for (let k = 1; k < 4; k++) {
    diamond(-offset, (H * k) / 4);
    diamond(W + offset, (H * k) / 4);
  }
}

/** Ma trận xoay 3×3 (theo hàng) của một viên bi: đưa điểm trên bi về hệ màn hình, z hướng ra người xem. */
export type Rotation = number[];

export function identityRotation(): Rotation {
  return [1, 0, 0, 0, 1, 0, 0, 0, 1];
}

/** Lăn bi một đoạn (dx, dy) trên màn hình, tính theo bán kính bi. */
export function roll(m: Rotation, dx: number, dy: number, radius: number): Rotation {
  const distance = Math.hypot(dx, dy);
  if (distance < 1e-6) return m;
  const ax = -dy / distance;
  const ay = dx / distance;
  const angle = distance / radius;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  const r = [t * ax * ax + c, t * ax * ay, s * ay, t * ax * ay, t * ay * ay + c, -s * ax, -s * ay, s * ax, c];
  const out = new Array<number>(9);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      out[row * 3 + col] = r[row * 3]! * m[col]! + r[row * 3 + 1]! * m[3 + col]! + r[row * 3 + 2]! * m[6 + col]!;
    }
  }
  return out;
}

/** Quay bi quanh trục đứng một góc `angle` (dương = từ trục x sang trục y của màn hình), để thấy được phê. */
export function twist(m: Rotation, angle: number): Rotation {
  if (Math.abs(angle) < 1e-6) return m;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    c * m[0]! - s * m[3]!,
    c * m[1]! - s * m[4]!,
    c * m[2]! - s * m[5]!,
    s * m[0]! + c * m[3]!,
    s * m[1]! + c * m[4]!,
    s * m[2]! + c * m[5]!,
    m[6]!,
    m[7]!,
    m[8]!,
  ];
}

function rgbOf(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const LIGHT = (() => {
  const length = Math.hypot(-0.45, -0.55, 0.7);
  return [-0.45 / length, -0.55 / length, 0.7 / length] as const;
})();
const HALF = (() => {
  const length = Math.hypot(LIGHT[0], LIGHT[1], LIGHT[2] + 1);
  return [LIGHT[0] / length, LIGHT[1] / length, (LIGHT[2] + 1) / length] as const;
})();
const WHITE: [number, number, number] = [246, 243, 234];

/**
 * Vẽ một viên bi vào canvas riêng của nó: tô từng điểm ảnh như một quả cầu có hoa văn (dải khoang, đĩa số)
 * xoay theo `rotation`, để bi trông như đang lăn thật.
 */
export function paintBall(canvas: HTMLCanvasElement, id: number, rotation: Rotation, pixelRadius: number): void {
  const size = Math.ceil(pixelRadius * 2) + 2;
  if (canvas.width !== size) canvas.width = size;
  if (canvas.height !== size) canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const data = image.data;
  const color = rgbOf(BALL_COLORS[id]!);
  const striped = id > 8;
  const center = size / 2;
  const m = rotation;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - center) / pixelRadius;
      const ny = (py + 0.5 - center) / pixelRadius;
      const d2 = nx * nx + ny * ny;
      const edge = (1 - Math.sqrt(d2)) * pixelRadius;
      if (edge <= 0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - d2));
      // Tọa độ của điểm này trên bi (hệ gắn với bi) = ma trận chuyển vị × pháp tuyến.
      const lx = m[0]! * nx + m[3]! * ny + m[6]! * nz;
      const ly = m[1]! * nx + m[4]! * ny + m[7]! * nz;
      const lz = m[2]! * nx + m[5]! * ny + m[8]! * nz;
      let base = color;
      if (id === 0) {
        // Bi cái: trắng, có sáu chấm đỏ nhỏ để thấy được bi đang lăn.
        base = Math.abs(lx) > 0.978 || Math.abs(ly) > 0.978 || Math.abs(lz) > 0.978 ? [205, 45, 45] : WHITE;
      } else if (Math.abs(lz) > 0.86) {
        base = WHITE; // hai đĩa số ở hai phía đối nhau
      } else if (striped && Math.abs(ly) > 0.52) {
        base = WHITE;
      }
      const diffuse = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const shade = (0.5 + 0.5 * diffuse) * (0.72 + 0.28 * nz);
      const gloss = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]) ** 60 * 190;
      const at = (py * size + px) * 4;
      data[at] = Math.min(255, base[0] * shade + gloss);
      data[at + 1] = Math.min(255, base[1] * shade + gloss);
      data[at + 2] = Math.min(255, base[2] * shade + gloss);
      data[at + 3] = Math.min(1, edge) * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  if (id === 0) return;
  // Chữ số trên đĩa đang quay về phía người xem.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const side of [1, -1]) {
    const facing = m[8]! * side;
    if (facing < 0.45) continue;
    const fontSize = pixelRadius * (id >= 10 ? 0.52 : 0.62) * facing;
    ctx.font = `800 ${fontSize}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    ctx.fillStyle = `rgba(17, 17, 17, ${Math.min(1, (facing - 0.45) / 0.25)})`;
    ctx.fillText(String(id), center + m[2]! * side * pixelRadius, center + m[5]! * side * pixelRadius + fontSize * 0.06);
  }
}

/** Đường ngắm đã tính sẵn (xem `buildGuide` trong PoolTable). */
export interface Guide {
  /** Đường bi cái đi từ chỗ đang đứng tới chỗ chạm; cong khi đè bi. */
  line: readonly Vec[];
  /** Tâm bi cái lúc chạm bi hoặc băng (bi ma). */
  ghost: Vec;
  /** Bi bị chạm trước và hướng nó sẽ lăn; null nếu bi cái chạm băng hoặc dừng trước khi chạm bi nào. */
  hit: { id: number; push: Vec; /** 1 = chạm chính diện, 0 = chạm sượt. */ fullness: number } | null;
  /** Quãng đường ngắn bi cái đi ngay sau khi chạm bi (thấy được tác dụng của cu-lê, trô và lực đánh). */
  after: readonly Vec[] | null;
}

export function drawGuide(ctx: CanvasRenderingContext2D, guide: Guide, legal: boolean): void {
  const { line, ghost, hit, after } = guide;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  if (line.length > 1) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.beginPath();
    ctx.moveTo(line[0]!.x, line[0]!.y);
    for (const point of line) ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }
  ctx.strokeStyle = legal ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 110, 110, 0.95)';
  ctx.beginPath();
  ctx.arc(ghost.x, ghost.y, BALL_RADIUS - 2, 0, Math.PI * 2);
  ctx.stroke();
  if (!hit) return;
  const { push, fullness } = hit;
  const target = { x: ghost.x + push.x * BALL_RADIUS * 2, y: ghost.y + push.y * BALL_RADIUS * 2 };
  const reach = 70 + 230 * fullness;
  ctx.beginPath();
  ctx.moveTo(target.x + push.x * BALL_RADIUS, target.y + push.y * BALL_RADIUS);
  ctx.lineTo(target.x + push.x * (BALL_RADIUS + reach), target.y + push.y * (BALL_RADIUS + reach));
  ctx.stroke();
  if (after && after.length > 1) {
    const last = after[after.length - 1]!;
    if (Math.hypot(last.x - ghost.x, last.y - ghost.y) < 12) return; // bi cái gần như đứng lại
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.moveTo(ghost.x, ghost.y);
    for (const point of after) ctx.lineTo(point.x, point.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Quãng cơ lùi ra sau khi kéo hết lực (đơn vị bàn); kéo cơ trên bàn thì tay đi được đúng chừng này. */
export const CUE_PULL = 420;
export const CUE_LENGTH = 1080;
/** Khe hở giữa đầu cơ và tâm bi cái khi chưa kéo. */
export const CUE_REST = BALL_RADIUS + 12;

/** Vòng cung quanh bi cái cho biết lực đang kéo: xanh là nhẹ, đỏ là mạnh. */
export function drawPowerRing(ctx: CanvasRenderingContext2D, cue: Vec, power: number): void {
  const radius = BALL_RADIUS + 16;
  ctx.lineCap = 'round';
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.arc(cue.x, cue.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.strokeStyle = `hsl(${Math.round(125 - 125 * power)} 85% 52%)`;
  ctx.beginPath();
  ctx.arc(cue.x, cue.y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * power);
  ctx.stroke();
}

/**
 * Cây cơ đặt sau bi cái; `power` 0..1 kéo cơ lùi ra xa, `side` −1..1 dời cơ sang trái/phải theo phê,
 * `elevation` (độ) là góc dựng cán cơ: nhìn từ trên xuống thì cơ dựng càng cao trông càng ngắn.
 */
export function drawCue(
  ctx: CanvasRenderingContext2D,
  cue: Vec,
  angle: number,
  power: number,
  side: number,
  elevation: number,
): void {
  const gap = CUE_REST + power * CUE_PULL;
  const length = CUE_LENGTH;
  const squash = Math.cos((elevation * Math.PI) / 180);
  ctx.save();
  ctx.translate(cue.x, cue.y);
  ctx.rotate(angle + Math.PI);
  // Trong hệ đã xoay, trục y dương là bên trái người đánh.
  ctx.translate(0, -side * BALL_RADIUS * 0.5);
  const shape = (from: number, to: number, widthFrom: number, widthTo: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(gap + from * squash, -widthFrom / 2);
    ctx.lineTo(gap + to * squash, -widthTo / 2);
    ctx.lineTo(gap + to * squash, widthTo / 2);
    ctx.lineTo(gap + from * squash, widthFrom / 2);
    ctx.closePath();
    ctx.fill();
  };
  const width = (at: number) => 9 + (17 * at) / length;
  // Bóng đổ: cơ dựng càng cao thì đuôi cơ càng xa mặt bàn nên bóng lệch càng nhiều.
  ctx.save();
  ctx.globalAlpha = 0.25;
  ctx.translate(8, 14 + (1 - squash) * 40);
  shape(0, length, width(0), width(length), '#000');
  ctx.restore();
  shape(0, 12, width(0), width(12), '#3b82f6');
  shape(12, 44, width(12), width(44), '#f5f0e1');
  shape(44, 640, width(44), width(640), '#e3c285');
  shape(640, 660, width(640), width(660), '#f3e3b0');
  shape(660, length, width(660), width(length), '#3a2415');
  shape(760, 960, width(760), width(960), '#111827');
  ctx.restore();
}
