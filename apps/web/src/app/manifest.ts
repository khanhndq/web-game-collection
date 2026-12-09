import type { MetadataRoute } from 'next';
import { asset } from '../lib/asset-url';
import { SITE_DESCRIPTION, SITE_NAME } from '../lib/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    lang: 'vi',
    start_url: '/',
    display: 'standalone',
    background_color: '#1e293b',
    theme_color: '#1e293b',
    icons: [{ src: asset('common/logo.svg'), sizes: 'any', type: 'image/svg+xml' }],
  };
}
