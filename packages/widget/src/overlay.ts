/**
 * Debug overlay ("AI view"): face mesh / hand skeleton on a <canvas> over the video and raw
 * value bars for the signals relevant to the current pose. Landmarks are unmirrored; the
 * canvas is mirrored with CSS exactly like the video, and both use the same object-fit, so
 * the drawing lines up with the preview.
 *
 * Only type imports from `@grimix/vision` – the runtime values (connections, thresholds,
 * evaluatePose) are passed in by the widget after the lazy import.
 */
import type { ChallengeId } from '@grimix/shared';
import type { Connection, FrameSignals, PoseEvaluation, ThresholdConfig } from '@grimix/vision';

/** Raw signal keys shown as bars per pose (in addition to the pose value itself). */
export const RAW_KEYS: Readonly<Record<ChallengeId, readonly string[]>> = {
  smile: ['mouthSmileLeft', 'mouthSmileRight'],
  blink_left: ['eyeBlinkLeft', 'eyeBlinkRight'],
  blink_right: ['eyeBlinkRight', 'eyeBlinkLeft'],
  brows_up: ['browRaise', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight'],
  mouth_open: ['jawOpen'],
  thumb_up: ['Thumb_Up'],
  victory: ['Victory'],
  open_palm: ['Open_Palm'],
  closed_fist: ['Closed_Fist'],
  i_love_you: ['ILoveYou'],
  pointing_up: ['Pointing_Up'],
};

export function drawLandmarks(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  signals: FrameSignals | null,
  connections: readonly Connection[],
): void {
  const w = video.videoWidth || canvas.width || 640;
  const h = video.videoHeight || canvas.height || 480;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  if (!signals?.present || signals.landmarks.length === 0) return;
  const pts = signals.landmarks;
  const isFace = signals.model === 'face';
  ctx.strokeStyle = isFace ? 'rgba(120, 220, 255, 0.45)' : 'rgba(110, 255, 160, 0.9)';
  ctx.lineWidth = isFace ? 0.7 : 3;
  ctx.beginPath();
  for (const { start, end } of connections) {
    const a = pts[start];
    const b = pts[end];
    if (!a || !b) continue;
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
  }
  ctx.stroke();
  ctx.fillStyle = isFace ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 90, 130, 0.95)';
  const r = isFace ? 1 : 4;
  for (const p of pts) {
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function clearCanvas(canvas: HTMLCanvasElement): void {
  canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
}

interface BarRef {
  key: string;
  fill: HTMLElement;
  num: HTMLElement;
}

/** Raw value bars for one pose; rebuild with `setPose`, refresh per frame with `update`. */
export class ValueBars {
  private refs: BarRef[] = [];
  private pose: ChallengeId | null = null;

  constructor(private readonly container: HTMLElement) {}

  setPose(pose: ChallengeId | null, thresholds: ThresholdConfig | null): void {
    if (pose === this.pose) return;
    this.pose = pose;
    this.refs = [];
    if (!pose) {
      this.container.replaceChildren();
      return;
    }
    const keys = ['pose', ...RAW_KEYS[pose]];
    const t = thresholds?.poses[pose];
    this.container.replaceChildren(
      ...keys.map((key) => {
        const row = document.createElement('div');
        row.className = 'vbar';
        const label = document.createElement('span');
        label.className = 'vlabel';
        label.textContent = key === 'pose' ? pose : key;
        const track = document.createElement('span');
        track.className = 'vtrack';
        const fill = document.createElement('span');
        fill.className = 'vfill';
        track.append(fill);
        if (key === 'pose' && t) {
          for (const [cls, v] of [
            ['enter', t.enter],
            ['exit', t.exit],
          ] as const) {
            const mark = document.createElement('span');
            mark.className = `vmark ${cls}`;
            mark.style.left = `${Math.round(v * 100)}%`;
            track.append(mark);
          }
        }
        const num = document.createElement('span');
        num.className = 'vnum';
        num.textContent = '–';
        row.append(label, track, num);
        this.refs.push({ key, fill, num });
        return row;
      }),
    );
  }

  update(signals: FrameSignals | null, evaluation: PoseEvaluation | null): void {
    const values: Record<string, number> | null = !signals?.present
      ? null
      : signals.model === 'face'
        ? signals.blendshapes
        : signals.gestures;
    for (const ref of this.refs) {
      const v =
        ref.key === 'pose'
          ? (evaluation?.value ?? null)
          : ref.key === 'browRaise' && signals?.model === 'face'
            ? (signals.browRaise ?? null)
            : (values?.[ref.key] ?? null);
      const shown = values === null || v === null ? 0 : v;
      ref.fill.style.width = `${Math.round(Math.max(0, Math.min(1, shown)) * 100)}%`;
      ref.num.textContent = values === null || v === null ? '–' : v.toFixed(2);
      if (ref.key === 'pose') ref.fill.classList.toggle('met', evaluation?.enter === true);
    }
  }
}
