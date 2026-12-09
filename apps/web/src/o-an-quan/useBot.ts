import type { Difficulty, GameState } from '@vnplay/o-an-quan';
import { useCallback } from 'react';
import { useWorkerRequest } from '../lib/useWorkerRequest';
import type { BotPayload, BotResult } from './bot.worker';

const createWorker = () => new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });

/** Trả về hàm hỏi bot một nước đi. */
export function useBot() {
  const request = useWorkerRequest<BotPayload, BotResult>(createWorker);
  return useCallback((state: GameState, difficulty: Difficulty) => request({ state, difficulty }), [request]);
}
