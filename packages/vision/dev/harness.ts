/**
 * Vision test harness (dev only, not shipped), driven from DevTools or Playwright.
 *
 * - `grimixOffset(opts)`: feeds a still image as a camera-like video stream
 *   (`canvas.captureStream()` or a fake `getUserMedia` device) to the detector and compares the
 *   landmarks against running the detector on a canvas with the same pixels (ground truth).
 * - `grimixBrows(opts)`: warps the brows of a still portrait upwards by N pixels and reports the
 *   geometric `browRaise` signal and the brow blendshapes over neutral -> raised -> neutral.
 *
 * Images: `node scripts/fetch-test-images.mjs` (MediaPipe sample images, dev-time download only).
 */
import type { Delegate } from '@grimix/shared';
import {
  BROW_LANDMARKS,
  browBlendshapeValue,
  browEyeRatio,
  loadDetector,
  type FaceSignals,
  type FrameInputMode,
  type FrameSignals,
  type ModelKind,
} from '../src/index.js';

export interface OffsetOptions {
  model: ModelKind;
  delegate: Delegate;
  /** Stream (intrinsic) size. Default 640×480 like the real camera. */
  width?: number;
  height?: number;
  /** CSS display width of the <video> element. Default 480px. */
  cssWidth?: number;
  frames?: number;
  image?: string;
  /**
   * 'canvas' (default): stream = `canvas.captureStream()` of the composed image.
   * 'camera': stream = `getUserMedia` (use Chrome's fake device with a .y4m file); the reference
   * is a 2D-canvas copy of the current video frame.
   */
  source?: 'canvas' | 'camera';
  /** Passed to the detector under test. */
  frameInput?: FrameInputMode;
}

export interface OffsetResult {
  model: ModelKind;
  requested: Delegate;
  delegate: Delegate;
  size: string;
  cssWidth: number;
  /** Mean (video - canvas) landmark difference in normalized coordinates. */
  dx: number;
  dy: number;
  refMeanX: number;
  videoMeanX: number;
  points: number;
  detectMs: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

function mean(signals: FrameSignals): { x: number; y: number; n: number } {
  const pts = signals.landmarks;
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return { x: x / (pts.length || 1), y: y / (pts.length || 1), n: pts.length };
}

/** Draws the test image into the left part of the canvas (so horizontal shifts are visible). */
function compose(ctx: CanvasRenderingContext2D, img: HTMLImageElement): void {
  const { width, height } = ctx.canvas;
  const scale = Math.min((width * 0.6) / img.width, (height * 0.95) / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.fillStyle = '#777';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, width * 0.05, (height - dh) / 2, dw, dh);
}

/** The composed test frame as raw I420 (base64), for a Chrome fake-camera .y4m file. */
async function grimixComposeI420(image: string, width = 640, height = 480): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  compose(ctx, await loadImage(image));
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const y = new Uint8Array(width * height);
  const u = new Uint8Array((width / 2) * (height / 2));
  const v = new Uint8Array(u.length);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const k = (j * width + i) * 4;
      const [r, g, b] = [rgba[k]!, rgba[k + 1]!, rgba[k + 2]!];
      y[j * width + i] = 16 + (65.738 * r + 129.057 * g + 25.064 * b) / 256;
      if (j % 2 === 0 && i % 2 === 0) {
        const c = (j / 2) * (width / 2) + i / 2;
        u[c] = 128 + (-37.945 * r - 74.494 * g + 112.439 * b) / 256;
        v[c] = 128 + (112.439 * r - 94.154 * g - 18.285 * b) / 256;
      }
    }
  }
  const all = new Uint8Array(y.length + u.length * 2);
  all.set(y);
  all.set(u, y.length);
  all.set(v, y.length + u.length);
  let bin = '';
  for (let i = 0; i < all.length; i += 0x8000) {
    bin += String.fromCharCode(...all.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function grimixOffset(opts: OffsetOptions): Promise<OffsetResult> {
  const width = opts.width ?? 640;
  const height = opts.height ?? 480;
  const cssWidth = opts.cssWidth ?? 480;
  const frames = opts.frames ?? 15;
  const img = await loadImage(
    opts.image ?? (opts.model === 'face' ? 'test-images/portrait.jpg' : 'test-images/thumb_up.jpg'),
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const camera = opts.source === 'camera';
  const draw = camera ? () => ctx.drawImage(video, 0, 0, width, height) : () => compose(ctx, img);
  let painting = !camera;
  const paint = () => {
    if (!painting) return;
    draw();
    requestAnimationFrame(paint);
  };

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.style.width = `${cssWidth}px`;
  document.body.append(video);
  if (camera) {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: width }, height: { ideal: height } },
      audio: false,
    });
  } else {
    draw();
    requestAnimationFrame(paint);
    video.srcObject = canvas.captureStream(30);
  }
  await video.play();
  while (video.videoWidth === 0) await sleep(20);
  if (camera) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }

  const ref = await loadDetector({ model: opts.model, delegate: opts.delegate, assetsBase: '/' });
  const det = await loadDetector({
    model: opts.model,
    delegate: opts.delegate,
    assetsBase: '/',
    ...(opts.frameInput ? { frameInput: opts.frameInput } : {}),
  });
  let refSig: FrameSignals | null = null;
  let vidSig: FrameSignals | null = null;
  let ts = performance.now();
  let detectMs = 0;
  for (let i = 0; i < frames; i++) {
    await sleep(40);
    ts += 40;
    if (camera) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    refSig = ref.detect(canvas, ts);
    const t0 = performance.now();
    vidSig = det.detect(video, ts);
    detectMs += performance.now() - t0;
  }
  painting = false;
  ref.close();
  det.close();
  video.pause();
  for (const track of (video.srcObject as MediaStream).getTracks()) track.stop();
  video.srcObject = null;
  video.remove();

  const r = mean(refSig!);
  const v = mean(vidSig!);
  const round = (n: number) => Math.round(n * 10_000) / 10_000;
  return {
    model: opts.model,
    requested: opts.delegate,
    delegate: det.delegate,
    size: `${video.videoWidth || width}x${video.videoHeight || height}`,
    cssWidth,
    dx: round(v.x - r.x),
    dy: round(v.y - r.y),
    refMeanX: round(r.x),
    videoMeanX: round(v.x),
    points: Math.min(r.n, v.n),
    detectMs: round(detectMs / frames),
  };
}

export interface BrowOptions {
  delegate: Delegate;
  /** How far the brows are moved up, in pixels of the 640×480 frame. */
  shiftPx: number;
  /** Scale of the face in the "farther away" phase (no brow warp). Default 0.75. */
  farScale?: number;
  image?: string;
}

/**
 * Phases (synthetic 30 FPS clock): neutral 1.5 s, raised 1.5 s, neutral 1 s, neutral but smaller
 * (head farther away) 1 s, neutral at original size 0.5 s. Returns per-phase means.
 */
async function grimixBrows(opts: BrowOptions) {
  const width = 640;
  const height = 480;
  const img = await loadImage(opts.image ?? 'test-images/portrait.jpg');
  const base = document.createElement('canvas');
  base.width = width;
  base.height = height;
  const baseCtx = base.getContext('2d')!;
  compose(baseCtx, img);

  const det = await loadDetector({ model: 'face', delegate: opts.delegate, assetsBase: '/' });
  // Locate brows and eyes once on the neutral frame.
  const first = det.detect(base, 1) as FaceSignals;
  if (!first.present) throw new Error('no face in test image');
  const ys = (ids: readonly number[]) => ids.map((i) => first.landmarks[i]!.y * height);
  const xs = first.landmarks.map((p) => p.x * width);
  const browTop = Math.min(...ys(BROW_LANDMARKS.rightBrow), ...ys(BROW_LANDMARKS.leftBrow));
  const browBottom = Math.max(...ys(BROW_LANDMARKS.rightBrow), ...ys(BROW_LANDMARKS.leftBrow));
  const eyeLine = Math.min(
    ...ys([BROW_LANDMARKS.rightEyeOuter, BROW_LANDMARKS.leftEyeOuter, 159, 386]),
  );
  const x0 = Math.min(...xs) - 10;
  const x1 = Math.max(...xs) + 10;
  const m = (browBottom - browTop) * 0.6;
  const bandTop = browTop - m; // brow band incl. margin, moved up by shiftPx
  const bandBottom = browBottom + m * 0.5;
  const forehead = Math.max(0, bandTop - (browBottom - browTop) * 3);
  const k = opts.shiftPx;

  const raised = document.createElement('canvas');
  raised.width = width;
  raised.height = height;
  const rctx = raised.getContext('2d')!;
  rctx.drawImage(base, 0, 0);
  const w = x1 - x0;
  // forehead [forehead, bandTop] -> [forehead, bandTop - k] (compressed)
  rctx.drawImage(
    base,
    x0,
    forehead,
    w,
    bandTop - forehead,
    x0,
    forehead,
    w,
    bandTop - k - forehead,
  );
  // brow band translated up by k
  rctx.drawImage(
    base,
    x0,
    bandTop,
    w,
    bandBottom - bandTop,
    x0,
    bandTop - k,
    w,
    bandBottom - bandTop,
  );
  // gap [bandBottom, eyeLine] -> [bandBottom - k, eyeLine] (stretched)
  rctx.drawImage(
    base,
    x0,
    bandBottom,
    w,
    eyeLine - bandBottom,
    x0,
    bandBottom - k,
    w,
    eyeLine - bandBottom + k,
  );

  const far = document.createElement('canvas');
  far.width = width;
  far.height = height;
  const fctx = far.getContext('2d')!;
  fctx.fillStyle = '#777';
  fctx.fillRect(0, 0, width, height);
  const fs = opts.farScale ?? 0.75;
  fctx.drawImage(base, (width * (1 - fs)) / 2, (height * (1 - fs)) / 2, width * fs, height * fs);

  const phases: [string, HTMLCanvasElement, number][] = [
    ['neutral', base, 1500],
    ['raised', raised, 1500],
    ['neutral-again', base, 1000],
    ['farther', far, 1000],
    ['neutral-near', base, 500],
  ];
  const out: Record<string, unknown>[] = [];
  let ts = 1000;
  for (const [name, canvas, ms] of phases) {
    const vals: { raise: number; ratio: number; blend: number; inner: number }[] = [];
    for (let t = 0; t < ms; t += 33) {
      ts += 33;
      const s = det.detect(canvas, ts) as FaceSignals;
      if (!s.present) continue;
      vals.push({
        raise: s.browRaise ?? 0,
        ratio: browEyeRatio(s.landmarks, width / height) ?? 0,
        blend: browBlendshapeValue(s),
        inner: s.blendshapes['browInnerUp'] ?? 0,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
    const avg = (f: (v: (typeof vals)[number]) => number) =>
      Math.round((vals.reduce((a, v) => a + f(v), 0) / (vals.length || 1)) * 1000) / 1000;
    const tail = vals.slice(-10);
    out.push({
      phase: name,
      frames: vals.length,
      ratio: avg((v) => v.ratio),
      browRaiseLast10:
        Math.round((tail.reduce((a, v) => a + v.raise, 0) / (tail.length || 1)) * 1000) / 1000,
      browRaiseMax: Math.round(Math.max(0, ...vals.map((v) => v.raise)) * 1000) / 1000,
      blendMax: Math.round(Math.max(0, ...vals.map((v) => v.blend)) * 1000) / 1000,
      innerMax: Math.round(Math.max(0, ...vals.map((v) => v.inner)) * 1000) / 1000,
    });
  }
  det.close();
  return {
    browBandPx: Math.round(browBottom - browTop),
    browToEyePx: Math.round(eyeLine - browBottom),
    phases: out,
  };
}

Object.assign(window, { grimixOffset, grimixComposeI420, grimixBrows });
document.getElementById('status')!.textContent = 'ready';
