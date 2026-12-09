import { useEffect, useState } from 'react';

/** Đường dẫn tới file trong thư mục assets/ (được Vite phục vụ ở gốc site). */
export function asset(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

export interface SpriteInfo {
  file: string;
  w: number;
  h: number;
}

/** Bàn dạng lưới ô: colEdges/rowEdges là biên các ô, tính theo pixel của ảnh bàn. */
export interface CellBoard {
  sprite: string;
  kind: 'cells';
  cols: number;
  rows: number;
  colEdges: number[];
  rowEdges: number[];
}

/** Bàn đặt quân trên giao điểm: xs/ys là tọa độ các đường kẻ, tính theo pixel của ảnh bàn. */
export interface PointBoard {
  sprite: string;
  kind: 'points';
  cols: number;
  rows: number;
  xs: number[];
  ys: number[];
}

export interface Manifest<B = unknown> {
  game: string;
  sprites: Record<string, SpriteInfo>;
  board: B;
}

const cache = new Map<string, Promise<Manifest>>();

export function loadManifest(game: string): Promise<Manifest> {
  let pending = cache.get(game);
  if (!pending) {
    pending = fetch(asset(`${game}/manifest.json`)).then((res) => {
      if (!res.ok) throw new Error(`Không tải được manifest của ${game} (${res.status})`);
      return res.json() as Promise<Manifest>;
    });
    pending.catch(() => cache.delete(game));
    cache.set(game, pending);
  }
  return pending;
}

export function useManifest<B>(game: string): { manifest: Manifest<B> | null; error: string | null } {
  const [manifest, setManifest] = useState<Manifest<B> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadManifest(game).then(
      (m) => alive && setManifest(m as Manifest<B>),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
    };
  }, [game]);
  return { manifest, error };
}

export function spriteUrl(manifest: Manifest, name: string): string {
  const sprite = manifest.sprites[name];
  if (!sprite) throw new Error(`Thiếu sprite "${name}" trong manifest ${manifest.game}`);
  return asset(`${manifest.game}/${sprite.file}`);
}
