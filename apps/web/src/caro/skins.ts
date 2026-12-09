import type { Player } from '@vnplay/caro';

export const SKINS = ['candy', 'classic', 'white', 'black', 'ice', 'neon', 'gold', 'amethyst', 'sakura'] as const;
export type Skin = (typeof SKINS)[number];

export const SKIN_NAMES: Record<Skin, string> = {
  candy: 'Kẹo ngọt',
  classic: 'Cổ điển',
  white: 'Trắng',
  black: 'Đen',
  ice: 'Băng',
  neon: 'Neon',
  gold: 'Vàng',
  amethyst: 'Thạch anh',
  sakura: 'Hoa anh đào',
};

export function pieceSprite(skin: Skin, player: Player): string {
  return `pieces/${player.toLowerCase()}_${skin}`;
}

export interface WinLine {
  name: string;
  /** Tỉ lệ chiều dài sprite bị quầng sáng chiếm ở mỗi đầu. */
  inset: number;
  /** Vạch kéo dài thêm bao nhiêu ô ra ngoài tâm hai quân ngoài cùng. */
  overhang: number;
}

export function winLineSprite(skin: Skin, winner: Player): WinLine {
  if (skin === 'gold') return { name: 'highlight/win_line_gold', inset: 0.02, overhang: 0.9 };
  if (skin === 'sakura') return { name: 'highlight/win_line_sakura', inset: 0.02, overhang: 0.9 };
  if (skin === 'neon' || skin === 'ice') {
    return { name: `highlight/win_line_${winner === 'X' ? 'blue' : 'red'}`, inset: 0.02, overhang: 0.9 };
  }
  return { name: 'highlight/win_line_candy', inset: 0.087, overhang: 0 };
}
