import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/site';

export const dynamic = 'force-static';

// Lưu ý: công cụ tìm kiếm chỉ đọc robots.txt ở gốc tên miền. Khi site nằm trong đường dẫn con
// (ví dụ <user>.github.io/<repo>/) file này không có tác dụng; sitemap khi đó cần khai báo trong Search Console.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE_URL}sitemap.xml` };
}
