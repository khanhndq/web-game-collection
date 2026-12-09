import { GAMES } from './games';
import { asset } from './lib/assets';

export function Hub({ onOpen }: { onOpen: (gameId: string) => void }) {
  return (
    <main className="hub">
      <header className="hub-header">
        <img className="hub-logo" src={asset('common/logo.svg')} alt="VNPlay" />
        <p>Chọn một trò chơi để bắt đầu</p>
      </header>
      <ul className="game-grid">
        {GAMES.map((game) => (
          <li key={game.id}>
            <button
              type="button"
              className="game-card"
              disabled={!game.available}
              onClick={() => onOpen(game.id)}
            >
              <img src={asset(game.cover ?? `common/cover-${game.id}.webp`)} alt="" loading="lazy" />
              <span className="game-card-body">
                <strong>{game.name}</strong>
                <span>{game.tagline}</span>
              </span>
              <span className={game.available ? 'badge badge-play' : 'badge'}>
                {game.available ? 'Chơi ngay' : 'Sắp ra mắt'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
