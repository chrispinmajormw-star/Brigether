'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/* Remembers the pages visited in this tab, so the back arrow knows whether going back stays inside Brigether. */
const KEY = 'bg:nav';

function read(): string[] {
  try { return JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch { return []; }
}
function write(stack: string[]) {
  try { sessionStorage.setItem(KEY, JSON.stringify(stack.slice(-30))); } catch {}
}

export function recordVisit(path: string) {
  const stack = read();
  if (stack[stack.length - 1] === path) return;
  if (stack[stack.length - 2] === path) stack.pop(); // went back
  else stack.push(path);
  write(stack);
}

/** Back arrow: go to the previous Brigether page, or to `fallback` if there is none. */
export function useBack(fallback: string) {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  useEffect(() => {
    recordVisit(pathname);
  }, [pathname]);

  return () => {
    if (read().length > 1) router.back();
    else router.push(fallback);
  };
}
