'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { useT } from '@/lib/i18n';

type View = { s: number; x: number; y: number };
const HOME: View = { s: 1, x: 0, y: 0 };
const MAX = 5;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function ShareStage({ track, label, className = '' }: { track: any; label: string; className?: string }) {
  const t = useT();
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [view, setView] = useState<View>(HOME);
  const viewRef = useRef<View>(HOME);
  const expandedRef = useRef(false);
  const usedFs = useRef(false);
  const pts = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinch = useRef({ dist: 0, cx: 0, cy: 0 });
  viewRef.current = view;
  expandedRef.current = expanded;

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !track) return;
    track.attach(v);
    return () => { try { track.detach(v); } catch {} };
  }, [track]);

  function apply(s: number, x: number, y: number) {
    const box = boxRef.current;
    const w = box ? box.clientWidth : 0;
    const h = box ? box.clientHeight : 0;
    const ns = clamp(s, 1, MAX);
    const mx = ((ns - 1) * w) / 2;
    const my = ((ns - 1) * h) / 2;
    setView({ s: ns, x: clamp(x, -mx, mx), y: clamp(y, -my, my) });
  }
  function zoomBy(f: number) {
    const v = viewRef.current;
    apply(v.s * f, v.x * f, v.y * f);
  }

  /* Mouse wheel: zoom when expanded, or with Ctrl held. */
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!expandedRef.current && !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const v = viewRef.current;
      const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      apply(v.s * f, v.x * f, v.y * f);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  function onPointerDown(e: React.PointerEvent) {
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {}
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = Array.from(pts.current.values());
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    }
  }
  function onPointerMove(e: React.PointerEvent) {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const v = viewRef.current;
    if (pts.current.size === 1) {
      if (v.s > 1) apply(v.s, v.x + (e.clientX - prev.x), v.y + (e.clientY - prev.y));
    } else if (pts.current.size === 2) {
      const [a, b] = Array.from(pts.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const ratio = pinch.current.dist ? dist / pinch.current.dist : 1;
      apply(v.s * ratio, v.x + (cx - pinch.current.cx), v.y + (cy - pinch.current.cy));
      pinch.current = { dist, cx, cy };
    }
  }
  function onPointerEnd(e: React.PointerEvent) {
    pts.current.delete(e.pointerId);
  }
  function onDouble() {
    if (viewRef.current.s > 1) setView(HOME);
    else apply(2.5, 0, 0);
  }

  function expand() {
    setExpanded(true);
    try {
      const el: any = document.documentElement;
      if (el.requestFullscreen) {
        el.requestFullscreen().then(() => { usedFs.current = true; }).catch(() => {});
      }
    } catch {}
  }
  function collapse() {
    setExpanded(false);
    setView(HOME);
    usedFs.current = false;
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch {}
  }

  /* If the person leaves full screen with Esc, leave expanded mode too. */
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement && usedFs.current) {
        usedFs.current = false;
        setExpanded(false);
        setView(HOME);
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const btn = 'w-9 h-9 rounded-full hover:bg-white/15 grid place-items-center disabled:opacity-35';

  return (
    <div
      ref={boxRef}
      className={expanded ? 'fixed inset-0 z-10 bg-black overflow-hidden' : `relative bg-black overflow-hidden ${className}`}
      style={{ touchAction: expanded ? 'none' : 'pan-y' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={onDouble}
    >
      <div className="absolute inset-0" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, transformOrigin: 'center' }}>
        <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-contain" />
      </div>

      <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2 pointer-events-none">
        <span className="pointer-events-auto bg-brand text-ink text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-full truncate max-w-[55%]">{label}</span>
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-0.5 bg-black/60 backdrop-blur rounded-full p-1 text-white"
        >
          <button onClick={() => zoomBy(1 / 1.3)} disabled={view.s <= 1} aria-label={t('Zoom out')} title={t('Zoom out')} className={btn}>
            <Icon name="zoomOut" className="w-4 h-4" />
          </button>
          <span className="text-xs w-10 text-center tabular-nums" aria-live="polite">{Math.round(view.s * 100)}%</span>
          <button onClick={() => zoomBy(1.3)} disabled={view.s >= MAX} aria-label={t('Zoom in')} title={t('Zoom in')} className={btn}>
            <Icon name="zoomIn" className="w-4 h-4" />
          </button>
          {view.s > 1 && (
            <button onClick={() => setView(HOME)} className="text-xs font-semibold px-2 h-9 rounded-full hover:bg-white/15">{t('Fit')}</button>
          )}
          <button onClick={expanded ? collapse : expand} aria-label={expanded ? t('Exit expanded view') : t('Expand')} title={expanded ? t('Exit expanded view') : t('Expand')} className={btn}>
            <Icon name={expanded ? 'shrink' : 'expand'} className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
