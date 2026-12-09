export interface GameInfo {
  id: string;
  name: string;
  tagline: string;
  available: boolean;
  /** Ảnh bìa trong assets/; mặc định common/cover-<id>.webp. */
  cover?: string;
}

/** Danh mục game của sảnh. `id` trùng tên thư mục trong assets/. */
export const GAMES: GameInfo[] = [
  { id: 'caro', name: 'Cờ Caro', tagline: 'Năm quân liên tiếp, chặn hai đầu', available: true },
  { id: 'o-an-quan', name: 'Ô Ăn Quan', tagline: 'Rải sỏi, ăn dân, ăn quan', available: true },
  { id: 'xiangqi-chess', name: 'Cờ Tướng', tagline: 'Chiếu bí Tướng đối phương', available: true },
  { id: 'chess', name: 'Cờ Vua', tagline: 'Chiếu hết Vua đối phương', available: true },
  { id: 'animal-chess', name: 'Cờ Thú', tagline: 'Đưa quân vào hang đối thủ', available: true },
  {
    id: 'eight-ball',
    name: 'Bi-a 8 Bi',
    tagline: 'Dọn hết bi của mình rồi hạ bi số 8',
    available: true,
    cover: 'common/cover-eight-ball.svg',
  },
];
