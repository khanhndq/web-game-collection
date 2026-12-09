import type { BotMove, Difficulty, GameState } from '@vnplay/eight-ball';
import { useCallback } from 'react';
import { useWorkerRequest } from '../lib/useWorkerRequest';
import type { BotPayload } from './bot.worker';

const createWorker = () => new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });

/** Trả về hàm hỏi bot một cú đánh (bot chạy trong Web Worker). */
export function useBot() {
  const request = useWorkerRequest<BotPayload, BotMove | null>(createWorker);
  return useCallback((state: GameState, difficulty: Difficulty) => request({ state, difficulty }), [request]);
}
