/// <reference lib="webworker" />
// Bot chạy trong Web Worker để việc tìm nước đi không làm đứng giao diện.
import { chooseBotMove, type Difficulty, type GameState, type Position } from '@vnplay/caro';
import type { WorkerRequest, WorkerResponse } from '../lib/useWorkerRequest';

export interface BotPayload {
  state: GameState;
  difficulty: Difficulty;
}
export type BotResult = Position | null;

self.onmessage = (event: MessageEvent<WorkerRequest<BotPayload>>) => {
  const { id, payload } = event.data;
  const response: WorkerResponse<BotResult> = { id, result: chooseBotMove(payload.state, payload.difficulty) };
  self.postMessage(response);
};
