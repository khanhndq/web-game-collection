/// <reference lib="webworker" />
// Bot chạy trong Web Worker để việc tìm nước đi không làm đứng giao diện.
import { chooseBotMove, type Difficulty, type GameState, type Move } from '@vnplay/xiangqi';
import type { WorkerRequest, WorkerResponse } from '../lib/useWorkerRequest';

export interface BotPayload {
  state: GameState;
  difficulty: Difficulty;
}

self.onmessage = (event: MessageEvent<WorkerRequest<BotPayload>>) => {
  const { id, payload } = event.data;
  const response: WorkerResponse<Move | null> = { id, result: chooseBotMove(payload.state, payload.difficulty) };
  self.postMessage(response);
};
