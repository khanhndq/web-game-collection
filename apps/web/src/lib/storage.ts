import { useCallback, useState } from 'react';

/** useState lưu vào localStorage; `valid` loại giá trị cũ không còn hợp lệ. */
export function usePersistentState<T>(key: string, initial: T, valid?: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const parsed: unknown = JSON.parse(raw);
        if (!valid || valid(parsed)) return parsed as T;
      }
    } catch {
      // localStorage bị chặn hoặc dữ liệu hỏng: dùng mặc định
    }
    return initial;
  });
  const set = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // bỏ qua: chỉ mất việc ghi nhớ lựa chọn
      }
    },
    [key],
  );
  return [value, set] as const;
}

export function oneOf<const T extends readonly string[]>(options: T) {
  return (value: unknown): value is T[number] => typeof value === 'string' && options.includes(value);
}
