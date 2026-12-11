import {
  type Ball,
  BALL_RADIUS,
  createSimulation,
  firstContact,
  HEAD_STRING_X,
  type ShotCommand,
  type Simulation,
  type Spin,
  stepSimulation,
  TABLE_HEIGHT,
  TABLE_WIDTH,
  TICK,
  type Vec,
} from '@vnplay/eight-ball';
import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useMemo, useRef } from 'react';
import { play } from '../lib/audio';
import {
  CUE_LENGTH,
  CUE_PULL,
  CUE_REST,
  drawCue,
  drawGuide,
  drawPowerRing,
  drawTable,
  enterScreenSpace,
  enterTableSpace,
  type Guide,
  holeCenter,
  identityRotation,
  makeView,
  paintBall,
  roll,
  type Rotation,
  toScreen,
  toTable,
  twist,
  type View,
} from './render';

interface Props {
  /** Thế bi hiển thị khi không có cú đánh nào đang chạy. */
  balls: readonly Ball[];
  /** Cú đánh đang diễn ra; bàn tự chạy mô phỏng theo thời gian thực rồi gọi onShotEnd. */
  simulation: Simulation | null;
  /** Đổi khi sang ván mới, để đặt lại hướng xoay của các bi. */
  gameKey: number;
  /** Xoay bàn 90° cho màn hình dọc. */
  vertical: boolean;
  aim: number;
  /** Lực đang kéo (0 = chưa kéo cơ). */
  power: number;
  /** Lực dùng để vẽ đường ngắm khi chưa kéo cơ. */
  previewPower: number;
  spin: Spin;
  /** Góc dựng cán cơ (độ); lớn hơn 0 kèm phê thì đường ngắm cong. */
  elevation: number;
  showCue: boolean;
  showGuide: boolean;
  /** Các bi được phép chạm trước; ngắm vào bi khác thì vòng tròn ngắm đổi màu đỏ. */
  legalTargets: readonly number[];
  /** Người chơi đang được ngắm bằng tay. */
  canAim: boolean;
  /** Người chơi đang được kéo bi cái: không, sau vạch đầu bàn, hay bất kỳ đâu. */
  placeZone: 'none' | 'kitchen' | 'anywhere';
  label: string;
  onAim: (angle: number) => void;
  onPlace: (pos: Vec) => void;
  /** Đang kéo cơ (trên bàn hoặc bằng phím): lực mới, 0..1. */
  onPower: (power: number) => void;
  /** Thả cơ: đánh với lực này. */
  onRelease: (power: number) => void;
  /** Dời điểm chạm đầu cơ (phím W A S D). */
  onSpin: (dx: number, dy: number) => void;
  /** Dựng / hạ cán cơ (phím Q E). */
  onElevation: (delta: number) => void;
  onShotEnd: (simulation: Simulation) => void;
}

interface Sprite {
  canvas: HTMLCanvasElement;
  rotation: Rotation;
  /** Bán kính (pixel thật) của lần vẽ gần nhất; 0 = cần vẽ lại. */
  painted: number;
}

const SINK_MS = 220;
const MAX_STEPS_PER_FRAME = 24;
/** Va chạm chậm hơn mức này (đơn vị bàn / giây) không phát tiếng: bi chỉ khẽ tựa vào nhau. */
const MIN_IMPACT = 35;
/** Độ to của tiếng va chạm theo tốc độ chạm; cú phá mạnh cho giá trị gần 1. */
const loudness = (speed: number) => Math.min(1, (speed / 3500) ** 0.6);
/** Đường dự đoán bi cái sau khi chạm dài bằng chừng này nhịp mô phỏng (~0,4 giây). */
const PREVIEW_TICKS = 48;
const PREVIEW_SEARCH_TICKS = 720;

/**
 * Dựng đường ngắm bằng cách chạy thử cú đánh: quãng đường ngắn của bi cái ngay sau lần chạm bi đầu tiên, và khi đè bi
 * (cơ dựng + phê) thì cả đường cong bi cái đi tới chỗ chạm. Cú đánh thẳng dùng đường hình học, kéo dài tới bi hoặc
 * băng đầu tiên dù lực yếu.
 */
function buildGuide(balls: readonly Ball[], shot: ShotCommand): Guide | null {
  const cue = balls[0]!;
  if (cue.pocketed) return null;
  const curved = (shot.elevation ?? 0) > 0 && Math.abs(shot.spin?.x ?? 0) > 0.001;
  const sim = createSimulation(balls, shot);
  const before: Vec[] = [{ x: cue.x, y: cue.y }];
  const after: Vec[] = [];
  let prev = { x: cue.x, y: cue.y, vx: sim.vx[0]!, vy: sim.vy[0]! };
  let simHit: Guide['hit'] = null;
  let simGhost: Vec | null = null;
  for (let i = 0; i < PREVIEW_SEARCH_TICKS && sim.moving && after.length < PREVIEW_TICKS; i++) {
    stepSimulation(sim);
    const now = { x: sim.x[0]!, y: sim.y[0]! };
    if (sim.firstHit === null) {
      if (!sim.active[0]) break;
      before.push(now);
      // Bi cái chạm băng trước: dừng ở đó, không vẽ tiếp đường sau băng.
      if (sim.events.some((event) => event.type === 'cushion' && event.ball === 0)) break;
      prev = { ...now, vx: sim.vx[0]!, vy: sim.vy[0]! };
      continue;
    }
    if (!simGhost) {
      // Chỗ chạm: đi tiếp từ vị trí nhịp trước theo hướng đang đi tới khi cách tâm bi mục tiêu đúng hai bán kính.
      const target = balls[sim.firstHit]!;
      const speed = Math.hypot(prev.vx, prev.vy) || 1;
      const ex = prev.vx / speed;
      const ey = prev.vy / speed;
      const ox = target.x - prev.x;
      const oy = target.y - prev.y;
      const along = ox * ex + oy * ey;
      const reach2 = (BALL_RADIUS * 2) ** 2 - (ox * ox + oy * oy - along * along);
      const t = reach2 > 0 ? Math.max(0, along - Math.sqrt(reach2)) : Math.max(0, along);
      simGhost = { x: prev.x + ex * t, y: prev.y + ey * t };
      const distance = Math.hypot(target.x - simGhost.x, target.y - simGhost.y) || 1;
      const push = { x: (target.x - simGhost.x) / distance, y: (target.y - simGhost.y) / distance };
      simHit = { id: sim.firstHit, push, fullness: Math.max(0, ex * push.x + ey * push.y) };
    }
    if (!sim.active[0]) break;
    after.push(now);
  }

  if (!curved) {
    const contact = firstContact(balls, shot.angle);
    const dx = Math.cos(shot.angle);
    const dy = Math.sin(shot.angle);
    const { ghost } = contact;
    const line = [
      { x: cue.x + dx * BALL_RADIUS, y: cue.y + dy * BALL_RADIUS },
      { x: ghost.x - dx * BALL_RADIUS, y: ghost.y - dy * BALL_RADIUS },
    ];
    if (contact.type !== 'ball') return { line, ghost, hit: null, after: null };
    const hit = { id: contact.id, push: contact.push, fullness: dx * contact.push.x + dy * contact.push.y };
    return { line, ghost, hit, after: simHit?.id === contact.id ? after : null };
  }

  const ghost = simGhost ?? before[before.length - 1]!;
  const away = (point: Vec, from: Vec) => Math.hypot(point.x - from.x, point.y - from.y) >= BALL_RADIUS;
  const line = before.filter((point) => away(point, cue) && away(point, ghost));
  return { line, ghost, hit: simHit, after: simHit ? after : null };
}

/** Bàn bi-a vẽ bằng canvas: hiển thị bi, cơ, đường ngắm; nhận thao tác ngắm và kéo bi cái; chạy hoạt ảnh cú đánh. */
export function PoolTable(props: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const view = useRef<View | null>(null);
  const background = useRef<HTMLCanvasElement | null>(null);
  const sprites = useRef(new Map<number, Sprite>());
  const sinking = useRef<{ id: number; from: Vec; pocket: number; start: number }[]>([]);
  const dragging = useRef<'aim' | 'cue' | 'pull' | null>(null);
  /** Đang kéo cơ trên bàn: vị trí tay lúc bắt đầu (dọc theo trục cơ), lực lúc đó và lực hiện tại. */
  const pull = useRef({ start: 0, base: 0, value: 0 });
  const previewing = props.showGuide && !props.simulation;
  const guide = useMemo(
    () =>
      previewing
        ? buildGuide(props.balls, {
            angle: props.aim,
            power: props.previewPower,
            spin: { x: props.spin.x, y: props.spin.y },
            elevation: props.elevation,
          })
        : null,
    [previewing, props.balls, props.aim, props.previewPower, props.spin.x, props.spin.y, props.elevation],
  );
  const guideRef = useRef(guide);
  guideRef.current = guide;

  const spriteOf = (id: number): Sprite => {
    let sprite = sprites.current.get(id);
    if (!sprite) {
      sprite = { canvas: document.createElement('canvas'), rotation: identityRotation(), painted: 0 };
      sprites.current.set(id, sprite);
    }
    return sprite;
  };

  const draw = useCallback((now: number) => {
    const canvas = canvasRef.current;
    const v = view.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !v || !ctx || !background.current) return;
    const p = latest.current;
    const sim = p.simulation;
    const onTable = (id: number) => (sim ? sim.active[id]! : !p.balls[id]!.pocketed);
    const at = (id: number): Vec => (sim ? { x: sim.x[id]!, y: sim.y[id]! } : p.balls[id]!);
    const ids = p.balls.map((ball) => ball.id).filter(onTable);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(background.current, 0, 0);

    enterTableSpace(ctx, v);
    if (!sim && p.placeZone === 'kitchen') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fillRect(0, 0, HEAD_STRING_X, TABLE_HEIGHT);
    }
    const shownGuide = guideRef.current;
    if (!sim && p.showGuide && shownGuide) {
      drawGuide(ctx, shownGuide, !shownGuide.hit || p.legalTargets.includes(shownGuide.hit.id));
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    for (const id of ids) {
      const pos = at(id);
      ctx.beginPath();
      ctx.arc(pos.x + 7, pos.y + 10, BALL_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }

    enterScreenSpace(ctx, v);
    const pixelRadius = BALL_RADIUS * v.scale * v.dpr;
    const paint = (id: number, pos: Vec, shrink = 1, alpha = 1) => {
      const sprite = spriteOf(id);
      if (sprite.painted !== pixelRadius) {
        paintBall(sprite.canvas, id, sprite.rotation, pixelRadius);
        sprite.painted = pixelRadius;
      }
      const size = (sprite.canvas.width / v.dpr) * shrink;
      const screen = toScreen(v, pos.x, pos.y);
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite.canvas, screen.x - size / 2, screen.y - size / 2, size, size);
      ctx.globalAlpha = 1;
    };
    // Bi đang rơi: trượt về tâm lỗ, nhỏ và mờ dần.
    sinking.current = sinking.current.filter((item) => now - item.start < SINK_MS);
    for (const item of sinking.current) {
      const t = (now - item.start) / SINK_MS;
      const hole = holeCenter(item.pocket);
      paint(item.id, { x: item.from.x + (hole.x - item.from.x) * t, y: item.from.y + (hole.y - item.from.y) * t }, 1 - 0.4 * t, 1 - t);
    }
    for (const id of ids) paint(id, at(id));
    if (!sim && p.placeZone !== 'none' && onTable(0)) {
      const screen = toScreen(v, at(0).x, at(0).y);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, BALL_RADIUS * v.scale + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (!sim && p.showCue && onTable(0)) {
      enterTableSpace(ctx, v);
      if (p.power > 0) drawPowerRing(ctx, at(0), p.power);
      drawCue(ctx, at(0), p.aim, p.power, p.spin.x, p.elevation);
    }
  }, []);

  // Kích thước canvas theo khung chứa; lớp nền tĩnh chỉ vẽ lại khi đổi kích thước hoặc xoay bàn.
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let lastWidth = -1;
    const layout = () => {
      const width = wrap.clientWidth;
      if (width === 0 || width === lastWidth) return;
      lastWidth = width;
      const v = makeView(width, props.vertical, Math.min(window.devicePixelRatio || 1, 2.5));
      view.current = v;
      canvas.width = Math.round(v.cssWidth * v.dpr);
      canvas.height = Math.round(v.cssHeight * v.dpr);
      canvas.style.height = `${v.cssHeight}px`;
      const layer = document.createElement('canvas');
      layer.width = canvas.width;
      layer.height = canvas.height;
      drawTable(layer.getContext('2d')!, v);
      background.current = layer;
      draw(performance.now());
    };
    layout();
    // Đổi kích thước canvas ở khung hình kế tiếp, không ngay trong lúc ResizeObserver đang báo,
    // để trình duyệt không báo lỗi "ResizeObserver loop".
    let pending = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(layout);
    });
    observer.observe(wrap);
    return () => {
      cancelAnimationFrame(pending);
      observer.disconnect();
    };
  }, [props.vertical, draw]);

  useEffect(() => {
    for (const sprite of sprites.current.values()) {
      sprite.rotation = identityRotation();
      sprite.painted = 0;
    }
    sinking.current = [];
  }, [props.gameKey]);

  // Hoạt ảnh cú đánh: mỗi khung hình chạy đủ số nhịp mô phỏng ứng với thời gian thực đã trôi qua.
  const simulation = props.simulation;
  useEffect(() => {
    if (!simulation) return;
    let frameId = 0;
    let start = performance.now();
    let done = 0;
    const frame = (now: number) => {
      const v = view.current;
      let due = Math.floor((now - start) / 1000 / TICK) - done;
      if (due > MAX_STEPS_PER_FRAME) {
        // Tab vừa bị ẩn hoặc máy chậm: không chạy bù quá nhiều, dời mốc thời gian lại.
        start += (due - MAX_STEPS_PER_FRAME) * TICK * 1000;
        due = MAX_STEPS_PER_FRAME;
      }
      // Góc quay của từng bi trong khung hình này, cộng dồn từ xoáy thật của mô phỏng (nên thấy được trô, cu-lê, phê).
      const turnX = simulation.x.map(() => 0);
      const turnY = simulation.x.map(() => 0);
      const turnZ = simulation.x.map(() => 0);
      // Cú chạm mạnh nhất trong khung hình này: mỗi khung chỉ phát một tiếng bi chạm bi và một tiếng chạm băng.
      let clack = 0;
      let thud = 0;
      for (let i = 0; i < due && simulation.moving; i++) {
        const xs = simulation.x.slice();
        const ys = simulation.y.slice();
        stepSimulation(simulation);
        for (const event of simulation.events) {
          if (event.type === 'pocket') {
            sinking.current.push({ id: event.ball, from: { x: xs[event.ball]!, y: ys[event.ball]! }, pocket: event.pocket, start: now });
            play('pocket');
          } else if (event.type === 'ball') clack = Math.max(clack, event.speed);
          else thud = Math.max(thud, event.speed);
        }
        for (let id = 0; id < turnX.length; id++) {
          turnX[id]! += simulation.sx[id]! * TICK;
          turnY[id]! += simulation.sy[id]! * TICK;
          turnZ[id]! += (simulation.sz[id]! * TICK) / BALL_RADIUS;
        }
        done++;
      }
      if (clack > MIN_IMPACT) play('ball', { intensity: loudness(clack) });
      if (thud > MIN_IMPACT) play('cushion', { intensity: loudness(thud) });
      if (v) {
        turnX.forEach((dx, id) => {
          const dy = turnY[id]!;
          const dz = turnZ[id]!;
          if (!simulation.active[id] || (dx === 0 && dy === 0 && dz === 0)) return;
          const sprite = spriteOf(id);
          // Bàn xoay dọc: véc-tơ (dx, dy) của bàn thành (−dy, dx) trên màn hình; chiều quay quanh trục đứng giữ nguyên.
          const rolled = v.vertical ? roll(sprite.rotation, -dy, dx, BALL_RADIUS) : roll(sprite.rotation, dx, dy, BALL_RADIUS);
          sprite.rotation = twist(rolled, dz);
          sprite.painted = 0;
        });
      }
      draw(now);
      if (!simulation.moving && sinking.current.length === 0) {
        latest.current.onShotEnd(simulation);
        return;
      }
      frameId = requestAnimationFrame(frame);
    };
    frameId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(frameId);
  }, [simulation, draw]);

  // Khi không có hoạt ảnh, vẽ lại sau mỗi lần render (đổi hướng ngắm, lực, vị trí bi cái…).
  useEffect(() => {
    if (!props.simulation) draw(performance.now());
  });

  const pointOf = (event: PointerEvent<HTMLCanvasElement>): Vec | null => {
    const v = view.current;
    if (!v) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    return toTable(v, event.clientX - rect.left, event.clientY - rect.top);
  };
  const act = (kind: 'aim' | 'cue', point: Vec) => {
    const cue = props.balls[0]!;
    if (kind === 'aim') {
      if (Math.hypot(point.x - cue.x, point.y - cue.y) > BALL_RADIUS * 0.6) props.onAim(Math.atan2(point.y - cue.y, point.x - cue.x));
      return;
    }
    const margin = BALL_RADIUS + 1.5;
    const maxX = props.placeZone === 'kitchen' ? HEAD_STRING_X : TABLE_WIDTH - margin;
    props.onPlace({
      x: Math.min(maxX, Math.max(margin, point.x)),
      y: Math.min(TABLE_HEIGHT - margin, Math.max(margin, point.y)),
    });
  };
  /** Vị trí của một điểm so với cây cơ: `back` = khoảng cách dọc trục cơ tính từ tâm bi cái ra phía sau. */
  const alongCue = (point: Vec) => {
    const cue = props.balls[0]!;
    const dx = Math.cos(props.aim);
    const dy = Math.sin(props.aim);
    const rx = point.x - cue.x;
    const ry = point.y - cue.y;
    // Bên phải người đánh là (−dy, dx); cơ dời sang đó theo phê.
    return { back: -(rx * dx + ry * dy), off: -rx * dy + ry * dx - props.spin.x * BALL_RADIUS * 0.5 };
  };
  const onStick = (point: Vec) => {
    const v = view.current;
    if (!v || !props.showCue) return false;
    const { back, off } = alongCue(point);
    const reach = CUE_REST + props.power * CUE_PULL + CUE_LENGTH * Math.cos((props.elevation * Math.PI) / 180) + 30;
    // Vùng bắt cơ rộng ít nhất 44px để ngón tay bấm trúng.
    return back > BALL_RADIUS * 0.8 && back < reach && Math.abs(off) < Math.max(40, 22 / v.scale);
  };
  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = pointOf(event);
    if (!point || props.simulation) return;
    const cue = props.balls[0]!;
    const nearCue = Math.hypot(point.x - cue.x, point.y - cue.y) < BALL_RADIUS * 2.6;
    if (props.placeZone !== 'none' && nearCue) dragging.current = 'cue';
    else if (props.canAim && onStick(point)) dragging.current = 'pull';
    else if (props.canAim) dragging.current = 'aim';
    else return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (dragging.current === 'pull') {
      pull.current = { start: alongCue(point).back, base: props.power, value: props.power };
      event.currentTarget.style.cursor = 'grabbing';
    } else act(dragging.current, point);
  };
  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = pointOf(event);
    if (!point || props.simulation) return;
    if (dragging.current === 'pull') {
      // Cơ đi theo tay: kéo lùi CUE_PULL đơn vị bàn là hết lực.
      const state = pull.current;
      state.value = Math.min(1, Math.max(0, state.base + (alongCue(point).back - state.start) / CUE_PULL));
      props.onPower(state.value);
    } else if (dragging.current) act(dragging.current, point);
    else event.currentTarget.style.cursor = props.canAim && onStick(point) ? 'grab' : '';
  };
  const endDrag = (event: PointerEvent<HTMLCanvasElement>, shoot: boolean) => {
    const kind = dragging.current;
    dragging.current = null;
    event.currentTarget.style.cursor = '';
    if (kind !== 'pull') return;
    if (shoot) props.onRelease(pull.current.value);
    else props.onPower(0);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (!props.canAim) return;
    const fine = event.shiftKey ? 0.001 : 0.01;
    if (event.key === 'ArrowLeft') props.onAim(props.aim - fine);
    else if (event.key === 'ArrowRight') props.onAim(props.aim + fine);
    else if (event.key === 'ArrowUp') props.onPower(Math.min(1, props.power + 0.05));
    else if (event.key === 'ArrowDown') props.onPower(Math.max(0, props.power - 0.05));
    else if (event.key === 'Enter' || event.key === ' ') props.onRelease(props.power);
    else if (event.key === 'w' || event.key === 'W') props.onSpin(0, 0.1);
    else if (event.key === 's' || event.key === 'S') props.onSpin(0, -0.1);
    else if (event.key === 'a' || event.key === 'A') props.onSpin(-0.1, 0);
    else if (event.key === 'd' || event.key === 'D') props.onSpin(0.1, 0);
    else if (event.key === 'e' || event.key === 'E') props.onElevation(5);
    else if (event.key === 'q' || event.key === 'Q') props.onElevation(-5);
    else return;
    event.preventDefault();
  };

  return (
    <div ref={wrapRef} className="pool-canvas-wrap">
      <canvas
        ref={canvasRef}
        className={`pool-canvas${props.canAim ? ' is-aiming' : ''}`}
        tabIndex={0}
        role="application"
        aria-label={props.label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => endDrag(event, true)}
        onPointerCancel={(event) => endDrag(event, false)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
