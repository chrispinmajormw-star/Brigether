'use client';
import { useCallback, useSyncExternalStore } from 'react';
import { ny } from './lang/ny';

/*
  Languages: English (the text written in the code) and Chichewa (lib/lang/ny.ts).
  t('English text') shows the Chichewa version when Chichewa is chosen, and falls back to English
  for anything not translated yet. Use {name} placeholders: t('Starts in {n} min', { n: 5 }).
*/
export type Lang = 'en' | 'ny';
const KEY = 'bg:lang';
const listeners = new Set<() => void>();

function read(): Lang {
  try { return localStorage.getItem(KEY) === 'ny' ? 'ny' : 'en'; } catch { return 'en'; }
}

export function setLang(lang: Lang) {
  try { localStorage.setItem(KEY, lang); } catch {}
  try { document.documentElement.lang = lang; } catch {}
  listeners.forEach((f) => f());
}

function subscribe(f: () => void) {
  listeners.add(f);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) f(); };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(f); window.removeEventListener('storage', onStorage); };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, read, () => 'en');
}

export type Vars = Record<string, string | number>;

export function translate(lang: Lang, text: string, vars?: Vars): string {
  let s = lang === 'ny' ? (ny[text] ?? text) : text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
}

/** const t = useT();  then  t('Sign in') */
export function useT() {
  const lang = useLang();
  return useCallback((text: string, vars?: Vars) => translate(lang, text, vars), [lang]);
}
export type T = ReturnType<typeof useT>;
