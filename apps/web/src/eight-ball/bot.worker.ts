/// <reference lib="webworker" />
// Bot chạy trong Web Worker để việc thử các cú đánh không làm đứng giao diện.
import { type BotMove, chooseBotMove, type Difficulty, type GameState } from '@vnplay/eight-ball';
import type { WorkerRequest, WorkerResponse } from '../lib/useWorkerRequest';

export interface BotPayload {
  state: GameState;
  difficulty: Difficulty;
}

self.onmessage = (event: MessageEvent<WorkerRequest<BotPayload>>) => {
  const { id, payload } = event.data;
  const response: WorkerResponse<BotMove | null> = { id, result: chooseBotMove(payload.state, payload.difficulty) };
  self.postMessage(response);
};
