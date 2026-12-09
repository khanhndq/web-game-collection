/** Đường dẫn tới file trong public/assets/ (ảnh đã cắt, manifest, ảnh bìa…). */
export function asset(path: string): string {
  return `/assets/${path}`;
}
