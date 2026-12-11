/** Thông tin chung của site, dùng cho metadata, sitemap và dữ liệu có cấu trúc. */
import { BASE_PATH } from './asset-url';

export const SITE_NAME = 'VNPlay';

/** Tên miền công khai của site kèm giao thức, không có dấu / ở cuối. Đặt lúc build qua NEXT_PUBLIC_SITE_ORIGIN. */
export const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_ORIGIN ?? 'http://localhost:3000').replace(/\/+$/, '');

/** Địa chỉ trang chủ, có dấu / ở cuối. Mọi địa chỉ trang đều kết thúc bằng / (xem trailingSlash trong next.config.ts). */
export const SITE_URL = `${SITE_ORIGIN}${BASE_PATH}/`;

/** Địa chỉ đầy đủ của trang game, dùng cho canonical, Open Graph, sitemap và dữ liệu có cấu trúc. */
export const pageUrl = (slug: string) => `${SITE_URL}${slug}/`;

/** Địa chỉ đầy đủ của một file tĩnh; `path` là kết quả của asset(). */
export const fileUrl = (path: string) => `${SITE_ORIGIN}${path}`;

export const SITE_TITLE = 'VNPlay — Cờ caro, cờ tướng, cờ vua, ô ăn quan, cờ thú, bi-a trên trình duyệt';
export const SITE_DESCRIPTION =
  'Chơi cờ caro, ô ăn quan, cờ tướng, cờ vua, cờ thú và bi-a 8 bi ngay trên trình duyệt, không cần cài đặt. Đấu với máy ba mức độ khó hoặc hai người trên cùng một máy.';

/** Chuỗi JSON-LD an toàn để đặt trong thẻ <script>. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
