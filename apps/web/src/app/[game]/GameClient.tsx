'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import type { ComponentType } from 'react';
import { GAMES } from '../../games';

interface ScreenProps {
  onHome: () => void;
}

/**
 * Khung hiện trong lúc mã của game đang tải. Đây cũng là phần HTML dựng sẵn phía server của bàn chơi,
 * nên có tiêu đề <h1> để công cụ tìm kiếm đọc được.
 */
function skeletonFor(id: string) {
  const name = GAMES.find((game) => game.id === id)?.name ?? '';
  return function GameSkeleton() {
    return (
      <main className="game-screen">
        <header className="game-bar">
          <h1>{name}</h1>
        </header>
        <p className="screen-message">Đang tải trò chơi…</p>
      </main>
    );
  };
}

// Bàn chơi dùng localStorage, canvas và Web Worker nên chỉ chạy trong trình duyệt (ssr: false),
// và mỗi game là một gói mã riêng, chỉ tải khi mở trang của nó.
const SCREENS: Record<string, ComponentType<ScreenProps>> = {
  caro: dynamic(() => import('../../caro/CaroScreen').then((m) => m.CaroScreen), { ssr: false, loading: skeletonFor('caro') }),
  'o-an-quan': dynamic(() => import('../../o-an-quan/OanquanScreen').then((m) => m.OanquanScreen), {
    ssr: false,
    loading: skeletonFor('o-an-quan'),
  }),
  'xiangqi-chess': dynamic(() => import('../../xiangqi/XiangqiScreen').then((m) => m.XiangqiScreen), {
    ssr: false,
    loading: skeletonFor('xiangqi-chess'),
  }),
  chess: dynamic(() => import('../../chess/ChessScreen').then((m) => m.ChessScreen), { ssr: false, loading: skeletonFor('chess') }),
  'animal-chess': dynamic(() => import('../../animal-chess/AnimalScreen').then((m) => m.AnimalScreen), {
    ssr: false,
    loading: skeletonFor('animal-chess'),
  }),
  'eight-ball': dynamic(() => import('../../eight-ball/EightBallScreen').then((m) => m.EightBallScreen), {
    ssr: false,
    loading: skeletonFor('eight-ball'),
  }),
};

export function GameClient({ id }: { id: string }) {
  const router = useRouter();
  const Screen = SCREENS[id];
  if (!Screen) return null;
  return <Screen onHome={() => router.push('/')} />;
}
