import { type GameState, type LegalMove } from '@vnplay/animal-chess';
import { useCallback } from 'react';
import type { Level } from '../board/useMatch';
import { useWorkerRequest } from '../lib/useWorkerRequest';
import type { BotPayload } from './bot.worker';

const createWorker = () => new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });

/** Trả về hàm hỏi bot một nước đi (bot chạy trong Web Worker). */
export function useBot() {
  const request = useWorkerRequest<BotPayload, LegalMove | null>(createWorker);
  return useCallback((state: GameState, difficulty: Level) => request({ state, difficulty }), [request]);
}
