import type { Metadata } from 'next';
import Link from 'next/link';
import { coverOf, GAMES } from '../games';
import { asset } from '../lib/asset-url';
import { jsonLd, pageUrl, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '../lib/site';

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: SITE_URL },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: 'vi_VN',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: 'summary', title: SITE_TITLE, description: SITE_DESCRIPTION },
};

export default function HomePage() {
  const playable = GAMES.filter((game) => game.available);
  const structured = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: SITE_URL, inLanguage: 'vi', description: SITE_DESCRIPTION },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `Trò chơi trên ${SITE_NAME}`,
      itemListElement: playable.map((game, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: game.name,
        url: pageUrl(game.slug),
      })),
    },
  ];
  return (
    <main className="hub">
      <header className="hub-header">
        <img className="hub-logo" src={asset('common/logo.svg')} alt={SITE_NAME} width={176} height={64} />
        <h1>Chơi cờ và trò chơi dân gian ngay trên trình duyệt</h1>
        <p>Chọn một trò chơi để bắt đầu</p>
      </header>
      <ul className="game-grid">
        {GAMES.map((game) => {
          const card = (
            <>
              <img src={asset(coverOf(game))} alt="" width={640} height={400} loading="lazy" />
              <span className="game-card-body">
                <strong>{game.name}</strong>
                <span>{game.tagline}</span>
              </span>
              <span className={game.available ? 'badge badge-play' : 'badge'}>{game.available ? 'Chơi ngay' : 'Sắp ra mắt'}</span>
            </>
          );
          return (
            <li key={game.id}>
              {game.available ? (
                <Link className="game-card" href={`/${game.slug}`}>
                  {card}
                </Link>
              ) : (
                <div className="game-card is-disabled">{card}</div>
              )}
            </li>
          );
        })}
      </ul>
      <section className="hub-about">
        <h2>Về {SITE_NAME}</h2>
        <p>
          {SITE_NAME} là sảnh trò chơi hai người chạy thẳng trên trình duyệt, không cần cài đặt: cờ caro, ô ăn quan, cờ
          tướng, cờ vua, cờ thú và bi-a 8 bi. Mỗi trò đều có máy chơi ở ba mức Dễ, Vừa, Khó, và chế độ hai người trên
          cùng một máy.
        </p>
        <ul>
          {playable.map((game) => (
            <li key={game.id}>
              <Link href={`/${game.slug}`}>{game.name}</Link>: {game.description}
            </li>
          ))}
        </ul>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />
    </main>
  );
}
