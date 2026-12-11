/**
 * Đường dẫn con mà site được đặt dưới, không có dấu / ở cuối: '/web-game-collection' trên GitHub Pages,
 * rỗng khi site nằm ở gốc tên miền. Đặt lúc build qua biến môi trường NEXT_PUBLIC_BASE_PATH.
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');

/** Đường dẫn tới file trong public/assets/ (ảnh đã cắt, manifest, âm thanh…), đã gồm đường dẫn con của site. */
export function asset(path: string): string {
  return `${BASE_PATH}/assets/${path}`;
}
