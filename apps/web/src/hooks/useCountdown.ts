import { useEffect, useState } from 'react';

/** Milliseconds left until `target` (never negative), refreshed every second. */
export function useCountdown(target: string | Date | null | undefined): number {
  const end = target ? new Date(target).getTime() : 0;
  const [left, setLeft] = useState(() => Math.max(0, end - Date.now()));
  useEffect(() => {
    setLeft(Math.max(0, end - Date.now()));
    if (!end) return;
    const id = setInterval(() => setLeft(Math.max(0, end - Date.now())), 1000);
    return () => clearInterval(id);
  }, [end]);
  return left;
}

export function splitDuration(ms: number) {
  const s = Math.floor(ms / 1000);
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

export const pad2 = (n: number) => String(n).padStart(2, '0');
