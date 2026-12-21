/*
  Local meeting recording. Captures this browser tab (video + tab audio = everyone you hear)
  plus your own microphone, and saves a video file on this device when stopped. Nothing is uploaded.
*/
export type LocalRecording = { startedAt: number; stop: () => void };

export function canRecord(): boolean {
  return typeof window !== 'undefined'
    && typeof (window as any).MediaRecorder !== 'undefined'
    && !!navigator.mediaDevices?.getDisplayMedia
    && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function pickType(): { mime: string; ext: string } {
  const R = (window as any).MediaRecorder;
  const options = [
    { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
    { mime: 'video/mp4', ext: 'mp4' },
  ];
  return options.find((o) => R.isTypeSupported?.(o.mime)) ?? { mime: '', ext: 'webm' };
}

export async function startLocalRecording(fileBase: string, onFinished: (saved: boolean) => void): Promise<LocalRecording> {
  const display: MediaStream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 15 },
    audio: true,
    // Chrome / Edge hints: offer "This tab" first and allow tab audio.
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
    systemAudio: 'include',
  } as any);

  let mic: MediaStream | null = null;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { /* record without your voice */ }

  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const dest = ctx.createMediaStreamDestination();
  if (display.getAudioTracks().length) ctx.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(dest);
  if (mic) ctx.createMediaStreamSource(mic).connect(dest);

  const stream = new MediaStream([...display.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const { mime, ext } = pickType();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 1_500_000 } : undefined);
  const chunks: Blob[] = [];
  let stopped = false;

  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    display.getTracks().forEach((t) => t.stop());
    mic?.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
    if (!chunks.length) { onFinished(false); return; }
    const blob = new Blob(chunks, { type: mime || 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileBase.replace(/[^\w\- ]+/g, '').trim() || 'Brigether recording'}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    onFinished(true);
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (rec.state !== 'inactive') rec.stop();
  };
  // The person can also stop from the browser's own "Stop sharing" bar.
  display.getVideoTracks()[0]?.addEventListener('ended', stop);

  rec.start(1000);
  return { startedAt: Date.now(), stop };
}
