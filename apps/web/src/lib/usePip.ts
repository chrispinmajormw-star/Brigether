'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/* Floating always-on-top window (Chrome, Edge and newer Firefox on laptops and desktops). */
export function usePip() {
  const [win, setWin] = useState<Window | null>(null);
  const [supported, setSupported] = useState(false);
  const winRef = useRef<Window | null>(null);

  useEffect(() => {
    setSupported(typeof window !== 'undefined' && 'documentPictureInPicture' in window);
  }, []);

  const close = useCallback(() => {
    const w = winRef.current;
    winRef.current = null;
    setWin(null);
    try { if (w) w.close(); } catch {}
  }, []);

  const open = useCallback(async (width = 380, height = 560) => {
    const api = (window as any).documentPictureInPicture;
    if (!api) return false;
    if (winRef.current) return true;
    try {
      const pip: Window = await api.requestWindow({ width, height });

      /* Copy the page styles so the panel looks the same. */
      Array.from(document.styleSheets).forEach((sheet) => {
        try {
          const css = Array.from(sheet.cssRules).map((r) => r.cssText).join('\n');
          const style = pip.document.createElement('style');
          style.textContent = css;
          pip.document.head.appendChild(style);
        } catch {
          if (sheet.href) {
            const link = pip.document.createElement('link');
            link.rel = 'stylesheet';
            link.href = sheet.href;
            pip.document.head.appendChild(link);
          }
        }
      });

      pip.document.title = 'Brigether';
      pip.document.body.style.margin = '0';
      pip.document.body.className = 'bg-ink text-white';
      pip.addEventListener('pagehide', () => {
        if (winRef.current === pip) {
          winRef.current = null;
          setWin(null);
        }
      });
      winRef.current = pip;
      setWin(pip);
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => () => { try { winRef.current?.close(); } catch {} }, []);

  return { supported, win, open, close };
}