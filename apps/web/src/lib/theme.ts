'use client';
import { useSyncExternalStore } from 'react';

/* Light, dark, or follow the device. Saved on this device only. */
export type Theme = 'light' | 'dark' | 'system';
const KEY = 'bg:theme';
const listeners = new Set<() => void>();

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'system' ? v : 'light';
  } catch { return 'light'; }
}

function systemDark() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

export function applyTheme(theme: Theme = getTheme()) {
  if (typeof document === 'undefined') return;
  const dark = theme === 'dark' || (theme === 'system' && systemDark());
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#141210' : '#FAF6EF');
}

export function setTheme(theme: Theme) {
  try { localStorage.setItem(KEY, theme); } catch {}
  applyTheme(theme);
  listeners.forEach((l) => l());
}

let watching = false;
function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!watching && typeof window !== 'undefined' && window.matchMedia) {
    watching = true;
    // When following the device, switch as soon as the device switches.
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (getTheme() === 'system') applyTheme('system');
    });
  }
  return () => { listeners.delete(cb); };
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, () => 'light');
}
