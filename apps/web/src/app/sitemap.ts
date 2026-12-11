import type { MetadataRoute } from 'next';
import { GAMES } from '../games';
import { pageUrl, SITE_URL } from '../lib/site';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: 'weekly', priority: 1 },
    ...GAMES.filter((game) => game.available).map((game) => ({
      url: pageUrl(game.slug),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
  ];
}
