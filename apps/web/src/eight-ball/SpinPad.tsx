import { clampSpin, type Spin } from '@vnplay/eight-ball';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';

/** Chấm đỏ nằm cách tâm hình tối đa chừng này (tỉ lệ so với đường kính) khi đánh lệch tâm hết cỡ. */
const REACH = 0.36;
export const CENTER_SPIN: Spin = { x: 0, y: 0 };

const round = (value: number) => Math.round(value * 100) / 100;
const tidy = (spin: Spin): Spin => {
  const clamped = clampSpin(spin);
  return { x: round(clamped.x), y: round(clamped.y) };
};

/** Mô tả điểm chạm bằng lời, cho nhãn nút và trình đọc màn hình. */
export function describeSpin(spin: Spin, elevation = 0): string {
  const parts: string[] = [];
  if (elevation > 0) parts.push(`dựng cơ ${Math.round(elevation)}°`);
  if (spin.y > 0.05) parts.push(`cu-lê ${Math.round(spin.y * 100)}%`);
  if (spin.y < -0.05) parts.push(`trô ${Math.round(-spin.y * 100)}%`);
  if (spin.x > 0.05) parts.push(`phê phải ${Math.round(spin.x * 100)}%`);
  if (spin.x < -0.05) parts.push(`phê trái ${Math.round(-spin.x * 100)}%`);
  return parts.length > 0 ? parts.join(', ') : 'giữa bi';
}

/** Hình bi cái nhìn từ phía người đánh, chấm đỏ là chỗ đầu cơ chạm vào. */
export function SpinBall({ spin }: { spin: Spin }) {
  const style = { '--spin-x': `${50 + spin.x * REACH * 100}%`, '--spin-y': `${50 - spin.y * REACH * 100}%` } as CSSProperties;
  return (
    <span className="spin-ball" style={style} aria-hidden="true">
      <span className="spin-dot" />
    </span>
  );
}

/**
 * Chọn điểm chạm đầu cơ ngay trên thanh điều khiển: kéo chấm đỏ trên bi cái (hoặc dùng phím mũi tên);
 * bấm đúp để về giữa bi.
 */
export function SpinPad(props: { spin: Spin; disabled: boolean; onChange: (spin: Spin) => void }) {
  const { spin, disabled, onChange } = props;
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    onChange(
      tidy({
        x: (event.clientX - rect.left - rect.width / 2) / (rect.width * REACH),
        y: -(event.clientY - rect.top - rect.height / 2) / (rect.height * REACH),
      }),
    );
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const step = event.shiftKey ? 0.02 : 0.1;
    if (event.key === 'ArrowUp') onChange(tidy({ x: spin.x, y: spin.y + step }));
    else if (event.key === 'ArrowDown') onChange(tidy({ x: spin.x, y: spin.y - step }));
    else if (event.key === 'ArrowLeft') onChange(tidy({ x: spin.x - step, y: spin.y }));
    else if (event.key === 'ArrowRight') onChange(tidy({ x: spin.x + step, y: spin.y }));
    else if (event.key === 'Home' || event.key === '0') onChange(CENTER_SPIN);
    else return;
    event.preventDefault();
  };
  return (
    <div
      className="spin-target"
      role="slider"
      tabIndex={disabled ? -1 : 0}
      title="Kéo chấm đỏ: trên là cu-lê, dưới là trô, trái/phải là phê. Bấm đúp để về giữa bi."
      aria-label="Điểm chạm đầu cơ trên bi cái. Trên là cu-lê, dưới là trô, trái phải là phê."
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={Math.round(spin.y * 100)}
      aria-valuetext={describeSpin(spin)}
      aria-disabled={disabled}
      onPointerDown={(event) => {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pick(event);
      }}
      onPointerMove={(event) => {
        if (!disabled && event.currentTarget.hasPointerCapture(event.pointerId)) pick(event);
      }}
      onDoubleClick={() => !disabled && onChange(CENTER_SPIN)}
      onKeyDown={onKeyDown}
    >
      <SpinBall spin={spin} />
    </div>
  );
}
