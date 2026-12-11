// Các control dùng chung cho mọi màn chơi.
import { type ReactNode, useEffect, useRef } from 'react';
import { play, setSoundEnabled, type SoundTheme, useAudioSettings } from '../lib/audio';

export function IconButton(props: {
  src: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className={`icon-btn${props.pressed === false ? ' is-off' : ''}`}
      aria-label={props.label}
      aria-pressed={props.pressed}
      title={props.label}
      disabled={props.disabled}
      onClick={() => {
        play('click');
        props.onClick();
      }}
    >
      <img src={props.src} alt="" draggable={false} />
    </button>
  );
}

/**
 * Hai nút bật / tắt âm thanh và nhạc nền trên thanh tiêu đề của mọi game; cũng là nơi chọn bộ tiếng của game.
 * `button` trả về ảnh nút theo tên.
 */
export function AudioButtons({ game, button }: { game: SoundTheme; button: (name: string) => string }) {
  const audio = useAudioSettings(game);
  return (
    <>
      <IconButton
        src={button('sound')}
        label={`Âm thanh: ${audio.sound ? 'bật' : 'tắt'}`}
        pressed={audio.sound}
        onClick={() => {
          const on = !audio.sound;
          audio.setSound(on);
          // Bật lại thì phát ngay một tiếng để người chơi biết âm thanh đã có.
          setSoundEnabled(on);
          play('click');
        }}
      />
      <IconButton
        src={button('music')}
        label={`Nhạc nền: ${audio.music ? 'bật' : 'tắt'}`}
        pressed={audio.music}
        onClick={() => audio.setMusic(!audio.music)}
      />
    </>
  );
}

export function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="segmented">
      <legend>{props.label}</legend>
      <div>
        {props.options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === props.value}
            onClick={() => {
              if (option.value === props.value) return;
              play('click');
              props.onChange(option.value);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Dialog(props: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (node && !node.open) node.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      onClose={props.onClose}
      onClick={(event) => event.target === ref.current && props.onClose()}
    >
      <header>
        <h2>{props.title}</h2>
        <button type="button" className="dialog-close" aria-label="Đóng" onClick={props.onClose}>
          ×
        </button>
      </header>
      <div className="dialog-body">{props.children}</div>
    </dialog>
  );
}
