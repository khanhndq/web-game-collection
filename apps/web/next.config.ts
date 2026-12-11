import type { NextConfig } from 'next';

// Site được xuất thành file tĩnh (thư mục out/) để đặt lên GitHub Pages hay bất kỳ máy chủ tĩnh nào.
// Các package @vnplay/* trong monorepo xuất thẳng mã TypeScript; Next.js tự biên dịch package của workspace.
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');

const config: NextConfig = {
  output: 'export',
  // Mỗi trang là một thư mục có index.html: /co-caro/ trả 200, còn /co-caro được máy chủ chuyển hướng 301 về /co-caro/.
  // Nhờ vậy mỗi trang chỉ có đúng một địa chỉ, khớp với thẻ canonical và sitemap.
  trailingSlash: true,
  // Đường dẫn con khi site không nằm ở gốc tên miền, ví dụ /web-game-collection trên GitHub Pages.
  basePath: basePath || undefined,
};

export default config;
