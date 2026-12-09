import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { asset } from '../lib/asset-url';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '../lib/site';
import '../styles.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  icons: { icon: asset('common/logo.svg') },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1e293b',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      {/* Tiện ích trình duyệt hay gắn thêm thuộc tính vào <body>; bỏ qua khác biệt đó khi hydrate. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
