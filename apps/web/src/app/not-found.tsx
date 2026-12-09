import type { Metadata } from 'next';
import Link from 'next/link';
import { GAMES } from '../games';

export const metadata: Metadata = { title: 'Không tìm thấy trang', robots: { index: false } };

export default function NotFound() {
  return (
    <main className="hub">
      <section className="hub-about">
        <h1>Không tìm thấy trang</h1>
        <p>Trang bạn mở không tồn tại hoặc đã đổi địa chỉ. Bạn có thể về sảnh hoặc chọn một trò chơi:</p>
        <ul>
          <li>
            <Link href="/">Về sảnh</Link>
          </li>
          {GAMES.filter((game) => game.available).map((game) => (
            <li key={game.id}>
              <Link href={`/${game.slug}`}>{game.name}</Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
