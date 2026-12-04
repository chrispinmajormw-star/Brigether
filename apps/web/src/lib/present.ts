export type DeckState = {
  index: number;
  count: number;
  fit: 'page' | 'width';
  canScroll: boolean;
};

export type Deck = {
  track: MediaStreamTrack;
  count: number;
  prev: () => void;
  next: () => void;
  scroll: (dir: 1 | -1) => void;
  toggleFit: () => void;
  stop: () => void;
};

type PageSource = {
  count: number;
  render: (n: number) => Promise<HTMLCanvasElement | null>;
  dispose: () => void;
};

const W = 1280;
const H = 720;
const MAX_BYTES = 50 * 1024 * 1024;
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/* ---------- loading the document tools (hosted on this site) ---------- */
const loaded: Record<string, Promise<void>> = {};

function loadScript(name: string): Promise<void> {
  if (!loaded[name]) {
    loaded[name] = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${BASE}/vendor/${name}`;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { delete loaded[name]; reject(new Error('Could not load the document tools. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
  }
  return loaded[name];
}

async function ensurePdf(): Promise<any> {
  await loadScript('pdf.min.js');
  const lib = (window as any).pdfjsLib;
  if (!lib) throw new Error('Could not load the PDF tools. Try again.');
  lib.GlobalWorkerOptions.workerSrc = `${BASE}/vendor/pdf.worker.min.js`;
  return lib;
}

async function ensureDocx() {
  await loadScript('jszip.min.js');
  await loadScript('docx-preview.min.js');
  await loadScript('html2canvas.min.js');
  const w = window as any;
  if (!w.docx || !w.html2canvas) throw new Error('Could not load the Word tools. Try again.');
}

/* ---------- page sources ---------- */
function photoSource(files: File[]): PageSource {
  return {
    count: files.length,
    render: async (n) => {
      const file = files[n];
      let src: CanvasImageSource | null = null;
      let w = 0;
      let h = 0;
      let free = () => {};
      try {
        if (typeof createImageBitmap === 'function') {
          const bmp = await createImageBitmap(file);
          src = bmp; w = bmp.width; h = bmp.height;
          free = () => { try { bmp.close(); } catch {} };
        }
      } catch {}
      if (!src) {
        const url = URL.createObjectURL(file);
        const img = await new Promise<HTMLImageElement | null>((resolve) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => resolve(null);
          el.src = url;
        });
        free = () => URL.revokeObjectURL(url);
        if (!img) { free(); return null; }
        src = img; w = img.naturalWidth; h = img.naturalHeight;
      }
      const k = Math.min(1, 1920 / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      const cx = c.getContext('2d');
      if (!cx) { free(); return null; }
      cx.drawImage(src, 0, 0, c.width, c.height);
      free();
      return c;
    },
    dispose: () => {},
  };
}

async function pdfSource(file: File): Promise<PageSource> {
  const lib = await ensurePdf();
  let doc: any;
  try {
    const buf = await file.arrayBuffer();
    doc = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
  } catch (e: any) {
    if (e && e.name === 'PasswordException') {
      throw new Error('This PDF is password protected. Remove the password and try again.');
    }
    throw new Error('Could not read that PDF.');
  }
  return {
    count: doc.numPages,
    render: async (n) => {
      const page = await doc.getPage(n + 1);
      const first = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: W / first.width });
      const c = document.createElement('canvas');
      c.width = Math.ceil(vp.width);
      c.height = Math.ceil(vp.height);
      const cx = c.getContext('2d');
      if (!cx) return null;
      cx.fillStyle = '#fff';
      cx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: cx, viewport: vp }).promise;
      return c;
    },
    dispose: () => { try { doc.destroy(); } catch {} },
  };
}

async function docxSource(file: File): Promise<PageSource> {
  await ensureDocx();
  const w = window as any;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1000px;background:#fff;';
  document.body.appendChild(host);
  let pages: HTMLElement[] = [];
  try {
    await w.docx.renderAsync(await file.arrayBuffer(), host, undefined, {
      className: 'docx',
      inWrapper: false,
      breakPages: true,
      ignoreLastRenderedPageBreak: true,
      renderHeaders: true,
      renderFooters: true,
      useBase64URL: true,
    });
    pages = Array.from(host.querySelectorAll('section.docx')) as HTMLElement[];
  } catch {
    host.remove();
    throw new Error('Could not read that Word file. Try saving it as PDF.');
  }
  if (pages.length === 0) {
    host.remove();
    throw new Error('Could not read that Word file. Try saving it as PDF.');
  }
  return {
    count: pages.length,
    render: async (n) => {
      const el = pages[n];
      const width = el.offsetWidth || 794;
      return await w.html2canvas(el, {
        scale: W / width,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
      });
    },
    dispose: () => host.remove(),
  };
}

/* ---------- the engine: draws one page at a time onto a canvas and sends it as video ---------- */
async function runDeck(src: PageSource, onChange: (s: DeckState) => void): Promise<Deck | null> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof (canvas as any).captureStream !== 'function') return null;

  let index = 0;
  let fit: 'page' | 'width' = 'page';
  let fitChosen = false;
  let offset = 0;
  let ready = false;
  let alive = true;
  let ticket = 0;
  let page: HTMLCanvasElement | null = null;

  const geometry = () => {
    if (!page) return null;
    const pw = page.width;
    const ph = page.height;
    const s = fit === 'width' ? W / pw : Math.min(W / pw, H / ph);
    const viewH = H / s;
    return { pw, ph, s, viewH, maxOff: Math.max(0, ph - viewH) };
  };

  const notify = () => {
    const g = geometry();
    onChange({ index, count: src.count, fit, canScroll: !!g && g.maxOff > 1 });
  };

  const draw = () => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const g = geometry();
    if (!g || !page) return;
    offset = Math.min(Math.max(offset, 0), g.maxOff);
    const dw = g.pw * g.s;
    const dx = (W - dw) / 2;
    if (g.ph * g.s <= H + 0.5) {
      const dh = g.ph * g.s;
      ctx.drawImage(page, dx, (H - dh) / 2, dw, dh);
    } else {
      ctx.drawImage(page, 0, offset, g.pw, g.viewH, dx, 0, dw, H);
    }
  };

  const show = async (n: number) => {
    const mine = ++ticket;
    let next: HTMLCanvasElement | null = null;
    try { next = await src.render(n); } catch { next = null; }
    if (!alive || mine !== ticket || !next) return;
    page = next;
    if (!ready && !fitChosen) fit = next.height > next.width * 1.15 ? 'width' : 'page';
    ready = true;
    index = n;
    offset = 0;
    draw();
    notify();
  };

  await show(0);
  if (!ready) { alive = false; return null; }

  /* Redraw often so people who join late still receive a picture. */
  const timer = setInterval(draw, 400);
  const stream: MediaStream = (canvas as any).captureStream(5);
  const track = stream.getVideoTracks()[0];

  return {
    track,
    count: src.count,
    prev: () => { if (index > 0) show(index - 1); },
    next: () => { if (index < src.count - 1) show(index + 1); },
    scroll: (dir) => {
      const g = geometry();
      if (!g) return;
      if (dir === 1 && offset >= g.maxOff - 1) {
        if (index < src.count - 1) show(index + 1);
        return;
      }
      offset += dir * g.viewH * 0.6;
      draw();
      notify();
    },
    toggleFit: () => {
      fitChosen = true;
      fit = fit === 'width' ? 'page' : 'width';
      offset = 0;
      draw();
      notify();
    },
    stop: () => {
      alive = false;
      clearInterval(timer);
      try { track.stop(); } catch {}
      src.dispose();
    },
  };
}

/* ---------- what the page calls ---------- */
export async function startSlides(files: File[], onChange: (s: DeckState) => void): Promise<Deck | null> {
  const list = files.filter((f) => f.type.indexOf('image/') === 0).slice(0, 60);
  if (list.length === 0) return null;
  const src = photoSource(list);
  const deck = await runDeck(src, onChange);
  if (!deck) src.dispose();
  return deck;
}

export async function startDocument(file: File, onChange: (s: DeckState) => void): Promise<Deck> {
  const name = file.name.toLowerCase();
  if (file.size > MAX_BYTES) throw new Error('That file is too large. Choose one under 50 MB.');
  let src: PageSource;
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    src = await pdfSource(file);
  } else if (name.endsWith('.docx')) {
    src = await docxSource(file);
  } else if (name.endsWith('.doc')) {
    throw new Error('Old .doc files are not supported. In Word, save as .docx or PDF.');
  } else {
    throw new Error('Choose a PDF or a Word (.docx) file.');
  }
  const deck = await runDeck(src, onChange);
  if (!deck) {
    src.dispose();
    throw new Error('Could not open that file.');
  }
  return deck;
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