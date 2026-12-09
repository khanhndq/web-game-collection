import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef, useState } from 'react';

interface Props {
  /** Lực đang kéo, 0..1. */
  power: number;
  /** Lực của cú đánh trước, đánh dấu trên thanh lực để dễ lặp lại. */
  mark: number;
  disabled: boolean;
  /** Đang kéo: lực thay đổi theo tay. */
  onChange: (power: number) => void;
  /** Thả tay: đánh với lực này (lực gần 0 thì coi như hủy). */
  onRelease: (power: number) => void;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Thanh kéo cơ: giữ và kéo cây cơ về sau (sang trái) để lấy lực, thanh lực phía trên đầy dần theo tay,
 * thả ra là đánh. Đẩy cơ về lại sát bi rồi thả thì hủy cú đánh.
 */
export function PowerPull({ power, mark, disabled, onChange, onRelease }: Props) {
  const drag = useRef<{ x: number; base: number; range: number; value: number } | null>(null);
  const [pulling, setPulling] = useState(false);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    // Kéo hết cỡ ứng với 70% chiều dài thanh, nhưng không ngắn hơn 110px để còn canh được lực trên màn hình hẹp.
    const range = Math.max(event.currentTarget.getBoundingClientRect().width * 0.7, 110);
    drag.current = { x: event.clientX, base: power, range, value: power };
    setPulling(true);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    state.value = clamp01(state.base + (state.x - event.clientX) / state.range);
    onChange(state.value);
  };
  const finish = (shoot: boolean) => {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    setPulling(false);
    if (shoot) onRelease(state.value);
    else onChange(0);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const step = event.shiftKey ? 0.01 : 0.05;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') onChange(clamp01(power + step));
    else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') onChange(clamp01(power - step));
    else if (event.key === 'Enter' || event.key === ' ') onRelease(power);
    else if (event.key === 'Escape') onChange(0);
    else return;
    event.preventDefault();
  };

  const percent = Math.round(power * 100);
  return (
    <div
      className={`pull${pulling ? ' is-pulling' : ''}`}
      style={{ '--power': power, '--mark': mark } as CSSProperties}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Lực đánh. Kéo cơ về sau rồi thả để đánh; trên bàn phím dùng mũi tên để lấy lực và Enter để đánh."
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}%`}
      aria-disabled={disabled}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => finish(true)}
      onPointerCancel={() => finish(false)}
      onKeyDown={onKeyDown}
    >
      <div className="pull-label">
        <strong>Lực {percent}%</strong>
        <span>◀ Kéo cơ về sau, thả để đánh</span>
      </div>
      <div className="pull-gauge" aria-hidden="true">
        <span className="pull-rest" />
        <span className="pull-ticks" />
        {mark > 0 && <span className="pull-mark" title="Lực của cú đánh trước" />}
      </div>
      <div className="pull-lane" aria-hidden="true">
        <span className="pull-cue" />
        <span className="pull-ball" />
      </div>
    </div>
  );
}
