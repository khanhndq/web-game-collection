import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { asset } from '../lib/asset-url';
import { SITE_DESCRIPTION, SITE_NAME, SITE_ORIGIN, SITE_TITLE } from '../lib/site';
import '../styles.css';

const GOOGLE_VERIFICATION = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  icons: { icon: asset('common/logo.svg') },
  formatDetection: { telephone: false },
  // Mã xác minh Google Search Console (thẻ meta), nếu có.
  verification: GOOGLE_VERIFICATION ? { google: GOOGLE_VERIFICATION } : undefined,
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
      <body suppressHydrationWarning style={{ '--lobby-bg': `url(${asset('common/lobby-bg.svg')})` } as CSSProperties}>
        {children}
      </body>
    </html>
  );
}
