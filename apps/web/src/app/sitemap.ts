import type { MetadataRoute } from 'next';
import { GAMES } from '../games';
import { SITE_URL } from '../lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: 'weekly', priority: 1 },
    ...GAMES.filter((game) => game.available).map((game) => ({
      url: `${SITE_URL}/${game.slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
  ];
}
