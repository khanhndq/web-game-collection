import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { type Manifest, spriteUrl } from '../lib/assets';
import { play, type SoundTheme } from '../lib/audio';
import { AudioButtons, Dialog, IconButton, Segmented } from '../ui/controls';
import { LEVEL_NAMES, LEVELS, type Match, type Status } from './useMatch';

interface Props<S, M, Side extends string> {
  /** Tên lớp CSS của game, ví dụ 'chess'. */
  className: string;
  /** Bộ tiếng của game. */
  sounds: SoundTheme;
  title: string;
  manifest: Manifest;
  match: Match<S, M, Side>;
  onHome: () => void;
  /** Nút thứ hai trên thanh tiêu đề, tùy bộ ảnh nút của game. */
  secondButton: 'redo' | 'restart';
  /** Tỉ lệ rộng / cao của ảnh bàn, để bàn vừa chiều cao màn hình. */
  boardRatio: number;
  board: ReactNode;
  status: Status;
  statusIcon?: string;
  /** Bên đến lượt đang bị chiếu (để phát tiếng báo chiếu). */
  check?: boolean;
  sideOptions: { value: Side; label: string }[];
  /** Nút riêng của game đặt dưới dòng trạng thái (ví dụ xin hòa). */
  actions?: ReactNode;
  ruleLine: ReactNode;
  /** Quân mỗi bên đã ăn được. */
  captures: { label: string; items: { key: string; href: string }[] }[];
  resignLabel: string;
  /** Gọi sau khi người chơi xác nhận xin thua. */
  onResign: () => void;
  settings: ReactNode;
  rules: ReactNode;
}

type DialogId = 'settings' | 'info' | 'new' | 'resign';

/** Khung màn chơi dùng chung cho các game cờ quân: thanh tiêu đề, bàn, bảng điều khiển và hộp thoại. */
export function MatchScreen<S, M, Side extends string>(props: Props<S, M, Side>) {
  const { match, manifest } = props;
  const [dialog, setDialog] = useState<DialogId | null>(null);

  // Âm thanh theo diễn biến ván: nước đi, ăn quân, chiếu, hoàn tác, ván mới, kết thúc.
  const captured = props.captures.reduce((sum, group) => sum + group.items.length, 0);
  const heard = useRef({ state: match.state, ply: match.ply, game: match.game, captured });
  /** Xin thua cũng ghi một thế cờ mới nhưng không có quân nào được đặt xuống. */
  const quietMove = useRef(false);
  useEffect(() => {
    const before = heard.current;
    heard.current = { state: match.state, ply: match.ply, game: match.game, captured };
    if (before.state === match.state) return;
    const quiet = quietMove.current;
    quietMove.current = false;
    if (match.game !== before.game) play('start');
    else if (match.ply < before.ply) play('undo');
    else {
      if (!quiet) play(captured > before.captured ? 'capture' : 'move');
      const { tone } = props.status;
      if (match.finished) play(tone === 'turn' ? 'draw' : tone, { delay: quiet ? 0 : 0.3 });
      else if (props.check) play('check', { delay: 0.12 });
    }
  });
  const button = (name: string) => spriteUrl(manifest, `buttons/${name}`);
  const inProgress = !match.finished && match.ply > 0;
  const requestNewGame = () => (inProgress ? setDialog('new') : match.newGame());
  const close = () => setDialog(null);

  return (
    <main className={`game-screen ${props.className}`} style={{ '--board-ratio': props.boardRatio } as CSSProperties}>
      <header className="game-bar">
        <IconButton src={button('home')} label="Về sảnh" onClick={props.onHome} />
        <h1>{props.title}</h1>
        <div className="game-bar-actions">
          <IconButton src={button('undo')} label="Hoàn tác" onClick={match.undo} disabled={!match.canUndo} />
          {props.secondButton === 'redo' ? (
            <IconButton src={button('redo')} label="Đi lại" onClick={match.redo} disabled={!match.canRedo} />
          ) : (
            <IconButton src={button('restart')} label="Ván mới" onClick={requestNewGame} />
          )}
          <IconButton src={button('settings')} label="Cài đặt" onClick={() => setDialog('settings')} />
          <IconButton src={button('info')} label="Luật chơi" onClick={() => setDialog('info')} />
          <AudioButtons game={props.sounds} button={button} />
        </div>
      </header>

      <div className="game-layout">
        <section className="board-wrap">{props.board}</section>

        <aside className="side-panel">
          <div className={`status status-${props.status.tone}`} role="status" aria-live="polite">
            {props.statusIcon && <img src={props.statusIcon} alt="" />}
            <span>{props.status.text}</span>
          </div>
          {match.finished && (
            <button type="button" className="primary" onClick={match.newGame}>
              Chơi lại
            </button>
          )}
          {props.actions}

          <Segmented
            label="Chế độ"
            value={match.mode}
            options={[
              { value: 'bot', label: 'Đấu với máy' },
              { value: 'local', label: 'Hai người' },
            ]}
            onChange={match.setMode}
          />
          {match.mode === 'bot' && (
            <>
              <Segmented
                label="Độ khó"
                value={match.level}
                options={LEVELS.map((value) => ({ value, label: LEVEL_NAMES[value] }))}
                onChange={match.setLevel}
              />
              <Segmented
                label="Bạn cầm quân (đổi bên là sang ván mới)"
                value={match.humanSide}
                options={props.sideOptions}
                onChange={match.setHumanSide}
              />
            </>
          )}
          <dl className="captures">
            {props.captures.map((group) => (
              <div key={group.label}>
                <dt>{group.label}</dt>
                <dd>
                  {group.items.length === 0 ? '—' : group.items.map((item) => <img key={item.key} src={item.href} alt="" />)}
                  {group.items.length > 0 && <span className="visually-hidden">{group.items.length} quân</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p className="hint">Chơi online với người khác: sắp có.</p>
          {inProgress && (
            <div className="panel-row">
              <button type="button" className="secondary" onClick={requestNewGame}>
                Ván mới
              </button>
              <button type="button" className="secondary" onClick={() => setDialog('resign')}>
                {props.resignLabel}
              </button>
            </div>
          )}
          <p className="rule-line">{props.ruleLine}</p>
        </aside>
      </div>

      {dialog === 'settings' && (
        <Dialog title="Cài đặt" onClose={close}>
          <div className="settings-list">{props.settings}</div>
        </Dialog>
      )}
      {dialog === 'info' && (
        <Dialog title="Luật chơi" onClose={close}>
          {props.rules}
        </Dialog>
      )}
      {(dialog === 'new' || dialog === 'resign') && (
        <Dialog title={dialog === 'new' ? 'Bắt đầu ván mới?' : `${props.resignLabel}?`} onClose={close}>
          <p className="confirm-text">
            {dialog === 'new' ? 'Ván đang chơi sẽ bị bỏ.' : 'Ván đấu sẽ kết thúc và đối phương thắng.'}
          </p>
          <div className="panel-row">
            <button type="button" className="secondary" onClick={close}>
              Chơi tiếp
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                if (dialog === 'new') match.newGame();
                else {
                  quietMove.current = true;
                  props.onResign();
                }
                close();
              }}
            >
              {dialog === 'new' ? 'Ván mới' : props.resignLabel}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
