import { useCallback, useEffect, useRef } from 'react';

export interface WorkerRequest<P> {
  id: number;
  payload: P;
}
export interface WorkerResponse<R> {
  id: number;
  result: R;
}

/**
 * Gửi yêu cầu tới một Web Worker và nhận đúng câu trả lời của yêu cầu đó.
 * `create` phải là hàm cố định (khai báo ở cấp module) để worker không bị tạo lại mỗi lần render.
 */
export function useWorkerRequest<P, R>(create: () => Worker) {
  const worker = useRef<Worker | null>(null);
  const nextId = useRef(0);

  useEffect(() => {
    const instance = create();
    worker.current = instance;
    return () => {
      instance.terminate();
      worker.current = null;
    };
  }, [create]);

  return useCallback((payload: P) => {
    return new Promise<R>((resolve, reject) => {
      const instance = worker.current;
      if (!instance) return reject(new Error('Worker chưa sẵn sàng'));
      const id = ++nextId.current;
      const cleanup = () => {
        instance.removeEventListener('message', onMessage);
        instance.removeEventListener('error', onError);
      };
      const onMessage = (event: MessageEvent<WorkerResponse<R>>) => {
        if (event.data.id !== id) return;
        cleanup();
        resolve(event.data.result);
      };
      const onError = (event: ErrorEvent) => {
        cleanup();
        reject(new Error(event.message));
      };
      instance.addEventListener('message', onMessage);
      instance.addEventListener('error', onError);
      const request: WorkerRequest<P> = { id, payload };
      instance.postMessage(request);
    });
  }, []);
}
