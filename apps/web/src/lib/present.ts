export type SlideDeck = {
  track: MediaStreamTrack;
  count: number;
  prev: () => void;
  next: () => void;
  stop: () => void;
};

type Loaded = { src: CanvasImageSource; w: number; h: number; free: () => void };

const W = 1280;
const H = 720;

async function loadImage(file: File): Promise<Loaded | null> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(file);
      return { src: bmp, w: bmp.width, h: bmp.height, free: () => { try { bmp.close(); } catch {} } };
    }
  } catch {}
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight, free: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

/* Draws one picture at a time onto a canvas and sends the canvas as a video track. */
export async function startSlides(files: File[], onChange: (index: number) => void): Promise<SlideDeck | null> {
  const list = files.filter((f) => f.type.indexOf('image/') === 0).slice(0, 60);
  if (list.length === 0) return null;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof (canvas as any).captureStream !== 'function') return null;

  let index = 0;
  let ready = false;
  let alive = true;
  let ticket = 0;
  let cur: Loaded | null = null;

  const draw = () => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    if (!cur) return;
    const s = Math.min(W / cur.w, H / cur.h);
    const dw = cur.w * s;
    const dh = cur.h * s;
    ctx.drawImage(cur.src, (W - dw) / 2, (H - dh) / 2, dw, dh);
  };

  const show = async (n: number) => {
    const mine = ++ticket;
    const next = await loadImage(list[n]);
    if (!alive || mine !== ticket) { if (next) next.free(); return; }
    if (!next) return;
    if (cur) cur.free();
    cur = next;
    ready = true;
    index = n;
    draw();
    onChange(n);
  };

  await show(0);
  if (!ready) { alive = false; return null; }

  /* Redraw often so that people who join late still receive a picture. */
  const timer = setInterval(draw, 400);
  const stream: MediaStream = (canvas as any).captureStream(5);
  const track = stream.getVideoTracks()[0];

  return {
    track,
    count: list.length,
    prev: () => { if (index > 0) show(index - 1); },
    next: () => { if (index < list.length - 1) show(index + 1); },
    stop: () => {
      alive = false;
      clearInterval(timer);
      try { track.stop(); } catch {}
      if (cur) cur.free();
    },
  };
}

export async function startRearCamera(): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch {
    return null;
  }
}