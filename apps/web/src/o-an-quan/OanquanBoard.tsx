import type { Direction, Player } from '@vnplay/o-an-quan';
import type { KeyboardEvent } from 'react';
import { type Manifest, spriteUrl } from '../lib/assets';
import { type BoardView, MAX_DRAWN_STONES, type PitBoard, type PitInfo, stoneSpots } from './view';

const STONE_W = 54;
const STONE_H = 45;
const QUAN_W = 150;
const QUAN_H = 120;
/** Miệng ô dân trong ảnh bàn rộng hơn vùng đặt sỏi một chút. */
const PIT_PAD = 4;
const PIT_RADIUS = 38;

/** Chiều rải ứng với hướng trên màn hình: hàng dưới chỉ số tăng về bên trái, hàng trên tăng về bên phải. */
export function directionFor(pit: number, side: 'left' | 'right'): Direction {
  const bottomRow = pit >= 7;
  return (side === 'left') === bottomRow ? 1 : -1;
}

interface Props {
  manifest: Manifest<PitBoard>;
  view: BoardView;
  /** Người đang được chọn ô (null khi máy đi, đang phát hoạt cảnh hoặc ván đã xong). */
  canPlay: Player | null;
  selected: number | null;
  onSelect: (pit: number | null) => void;
  onSow: (pit: number, dir: Direction) => void;
  pitLabel: (pit: PitInfo) => string;
}

export function OanquanBoard({ manifest, view, canPlay, selected, onSelect, onSow, pitLabel }: Props) {
  const board = manifest.board;
  const sprite = manifest.sprites[board.sprite]!;
  const url = (name: string) => spriteUrl(manifest, name);
  const selectable = (pit: PitInfo) =>
    canPlay !== null && pit.kind === 'dan' && pit.index >= 7 === (canPlay === 0) && view.pits[pit.index]!.dan > 0;

  const onKey = (event: KeyboardEvent, pit: PitInfo) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(selected === pit.index ? null : pit.index);
    } else if (selected === pit.index && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      onSow(pit.index, directionFor(pit.index, event.key === 'ArrowLeft' ? 'left' : 'right'));
    }
  };

  const effect = view.effect;
  const effectPit = effect?.pit === undefined ? null : board.pits[effect.pit]!;
  const handPit = view.hand && view.hand.count > 0 ? board.pits[view.hand.pit]! : null;
  const selectedPit = selected === null ? null : board.pits[selected]!;

  return (
    <svg
      className="oaq-board"
      viewBox={`0 0 ${sprite.w} ${sprite.h}`}
      role="group"
      aria-label="Bàn ô ăn quan: hàng trên là người chơi 2, hàng dưới là người chơi 1"
    >
      <image href={url(board.sprite)} width={sprite.w} height={sprite.h} />

      {board.pits.map((pit) => {
        const content = view.pits[pit.index]!;
        const canPick = selectable(pit);
        const isSelected = selected === pit.index;
        const x = pit.cx - pit.w / 2 - PIT_PAD;
        const y = pit.cy - pit.h / 2 - PIT_PAD;
        const badgeX = pit.kind === 'dan' ? pit.cx + pit.w / 2 - 22 : pit.cx;
        const badgeY = pit.kind === 'dan' ? pit.cy + pit.h / 2 - 22 : pit.cy + pit.h / 2 - 26;
        return (
          <g key={pit.index} className={`pit${canPick ? ' is-pickable' : ''}${isSelected ? ' is-selected' : ''}`}>
            {pit.kind === 'dan' && (
              <rect
                className="pit-frame"
                x={x}
                y={y}
                width={pit.w + PIT_PAD * 2}
                height={pit.h + PIT_PAD * 2}
                rx={PIT_RADIUS}
              />
            )}
            {content.quan === 1 && (
              <image
                className="quan"
                href={url(pit.index === 0 ? 'quan/lotus' : 'quan/cloud')}
                x={pit.cx - QUAN_W / 2}
                y={pit.cy - QUAN_H / 2}
                width={QUAN_W}
                height={QUAN_H}
              />
            )}
            {stoneSpots(pit, content.dan).map((spot) => (
              <g
                key={spot.key}
                className="stone"
                style={{ transform: `translate(${spot.x}px, ${spot.y}px) rotate(${spot.rotate}deg)` }}
              >
                <image
                  href={url(`stones/dan_${String(spot.variant).padStart(2, '0')}`)}
                  x={-STONE_W / 2}
                  y={-STONE_H / 2}
                  width={STONE_W}
                  height={STONE_H}
                />
              </g>
            ))}
            {content.dan > 0 && (
              <g className={`count${content.dan > MAX_DRAWN_STONES ? ' is-over' : ''}`}>
                <circle cx={badgeX} cy={badgeY} r={21} />
                <text x={badgeX} y={badgeY} dy="0.36em" textAnchor="middle">
                  {content.dan}
                </text>
              </g>
            )}
            {pit.kind === 'dan' && (
              <rect
                className="hit"
                x={x}
                y={y}
                width={pit.w + PIT_PAD * 2}
                height={pit.h + PIT_PAD * 2}
                rx={PIT_RADIUS}
                role="button"
                tabIndex={canPick ? 0 : -1}
                aria-label={pitLabel(pit)}
                aria-pressed={isSelected}
                aria-disabled={!canPick}
                onClick={() => canPick && onSelect(isSelected ? null : pit.index)}
                onKeyDown={(event) => canPick && onKey(event, pit)}
              />
            )}
          </g>
        );
      })}

      {effect && effectPit && effect.kind !== 'pickup' && (
        <g key={effect.id} className={`fx fx-${effect.kind}`}>
          <circle cx={effectPit.cx} cy={effectPit.cy} r={effect.kind === 'capture' ? 70 : 46} />
          {effect.kind === 'capture' && (
            <text x={effectPit.cx} y={effectPit.cy} dy="0.36em" textAnchor="middle">
              +{effect.amount}
            </text>
          )}
        </g>
      )}

      {handPit && view.hand && (
        <g className="hand" style={{ transform: `translate(${handPit.cx}px, ${handPit.cy}px)` }}>
          <image href={url('ui/stone_pile')} x={-48} y={-112} width={96} height={70} />
          <circle cx={40} cy={-104} r={21} />
          <text x={40} y={-104} dy="0.36em" textAnchor="middle">
            {view.hand.count}
          </text>
        </g>
      )}

      {selectedPit && canPlay !== null && (
        <g className="arrows">
          {(['left', 'right'] as const).map((side) => {
            const cx = selectedPit.cx + (side === 'left' ? -1 : 1) * (selectedPit.w / 2 + 12);
            return (
              <g
                key={side}
                className="arrow"
                role="button"
                tabIndex={0}
                aria-label={side === 'left' ? 'Rải sang trái' : 'Rải sang phải'}
                onClick={() => onSow(selectedPit.index, directionFor(selectedPit.index, side))}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  onSow(selectedPit.index, directionFor(selectedPit.index, side));
                }}
              >
                <circle cx={cx} cy={selectedPit.cy} r={40} />
                <path
                  d={side === 'left' ? 'M 14 -20 L -12 0 L 14 20 Z' : 'M -14 -20 L 12 0 L -14 20 Z'}
                  transform={`translate(${cx} ${selectedPit.cy})`}
                />
              </g>
            );
          })}
        </g>
      )}
    </svg>
  );
}
