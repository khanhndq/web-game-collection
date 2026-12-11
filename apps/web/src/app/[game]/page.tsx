import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { coverOf, findGame, GAMES } from '../../games';
import { asset } from '../../lib/asset-url';
import { fileUrl, jsonLd, pageUrl, SITE_NAME, SITE_URL } from '../../lib/site';
import { GameClient } from './GameClient';

interface Props {
  params: Promise<{ game: string }>;
}

// Chỉ có các trang game trong danh mục; đường dẫn khác trả về 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return GAMES.filter((game) => game.available).map((game) => ({ game: game.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const game = findGame((await params).game);
  if (!game) return {};
  const image = { url: fileUrl(asset(coverOf(game))), alt: `Bàn chơi ${game.name}` };
  return {
    title: game.title,
    description: game.description,
    alternates: { canonical: pageUrl(game.slug) },
    openGraph: {
      type: 'website',
      url: pageUrl(game.slug),
      siteName: SITE_NAME,
      locale: 'vi_VN',
      title: game.title,
      description: game.description,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title: game.title, description: game.description, images: [image] },
  };
}

export default async function GamePage({ params }: Props) {
  const game = findGame((await params).game);
  if (!game || !game.available) notFound();
  const url = pageUrl(game.slug);
  const structured = [
    {
      '@context': 'https://schema.org',
      '@type': 'VideoGame',
      name: game.name,
      description: game.description,
      url,
      image: fileUrl(asset(coverOf(game))),
      inLanguage: 'vi',
      gamePlatform: 'Trình duyệt web',
      applicationCategory: 'Game',
      operatingSystem: 'Any',
      playMode: ['SinglePlayer', 'MultiPlayer'],
      numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 2 },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE_NAME, item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: game.name, item: url },
      ],
    },
  ];
  return (
    <>
      <GameClient id={game.id} />
      <section className="game-about" aria-labelledby="game-about-title">
        <nav aria-label="Đường dẫn" className="crumbs">
          <Link href="/">{SITE_NAME}</Link> › <span aria-current="page">{game.name}</span>
        </nav>
        <h2 id="game-about-title">Về trò chơi {game.name}</h2>
        {game.intro.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <h2>Cách chơi {game.name}</h2>
        <ul>
          {game.howTo.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <p>Luật đầy đủ nằm trong nút “Luật chơi” ở góc trên bàn chơi.</p>
        <h2>Trò chơi khác</h2>
        <ul className="game-links">
          {GAMES.filter((other) => other.available && other.id !== game.id).map((other) => (
            <li key={other.id}>
              <Link href={`/${other.slug}`}>{other.name}</Link>
            </li>
          ))}
        </ul>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />
    </>
  );
}
