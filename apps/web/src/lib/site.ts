/** Thông tin chung của site, dùng cho metadata, sitemap và dữ liệu có cấu trúc. */
export const SITE_NAME = 'VNPlay';

/** Địa chỉ công khai của site, không có dấu / ở cuối. Đặt qua biến môi trường NEXT_PUBLIC_SITE_URL khi triển khai. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

export const SITE_TITLE = 'VNPlay — Cờ caro, cờ tướng, cờ vua, ô ăn quan, cờ thú, bi-a trên trình duyệt';
export const SITE_DESCRIPTION =
  'Chơi cờ caro, ô ăn quan, cờ tướng, cờ vua, cờ thú và bi-a 8 bi ngay trên trình duyệt, không cần cài đặt. Đấu với máy ba mức độ khó hoặc hai người trên cùng một máy.';

/** Chuỗi JSON-LD an toàn để đặt trong thẻ <script>. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
