/**
 * Mock driver: runs the widget without camera or MediaPipe. Poses are "performed" by
 * holding keys (or via `press()` / `unpress()`), and synthetic `FrameSignals` go through
 * the very same sequencer as real camera frames, so server calls, form value and events
 * behave exactly like in production.
 *
 * Key mapping (keydown = start holding, keyup = stop):
 *   1 smile · 2 blink_left · 3 blink_right · 4 brows_up · 5 mouth_open
 *   6 thumb_up · 7 victory · 8 open_palm · 9 closed_fist · 0 i_love_you · - pointing_up
 *   Space = whatever pose is currently asked for · N = toggle "nobody in front of the camera"
 * Keys typed into inputs, textareas, selects or contenteditable elements are ignored.
 */
import {
  CHALLENGE_IDS,
  CHALLENGES,
  type ChallengeId,
  type ChallengeModel,
  type Delegate,
} from '@grimix/shared';
import type { FaceSignals, FrameSignals, HandSignals } from '@grimix/vision';
import type { DriverFrame, DriverSession, GrimixDriver } from './driver.js';

/** Key -> pose, in catalogue order. */
export const MOCK_KEY_MAP: Readonly<Record<string, ChallengeId>> = Object.fromEntries(
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-'].map((key, i) => [key, CHALLENGE_IDS[i]]),
) as Record<string, ChallengeId>;

/** Raw scores the mock reports for a performed pose and for "neutral". */
const ON = 0.95;
const OFF = 0.02;

/** Blendshape keys set to ON per face pose. */
const FACE_KEYS: Readonly<Record<string, readonly string[]>> = {
  smile: ['mouthSmileLeft', 'mouthSmileRight'],
  blink_left: ['eyeBlinkLeft', 'eyeSquintLeft'],
  blink_right: ['eyeBlinkRight', 'eyeSquintRight'],
  brows_up: ['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight'],
  mouth_open: ['jawOpen'],
};

const FACE_BLENDSHAPES = [
  ...new Set(['_neutral', ...Object.values(FACE_KEYS).flat(), 'mouthClose', 'eyeWideLeft']),
];

/** Gesture category per hand pose (same names as the MediaPipe canned gestures). */
const GESTURE_NAMES: Readonly<Record<string, string>> = {
  thumb_up: 'Thumb_Up',
  victory: 'Victory',
  open_palm: 'Open_Palm',
  closed_fist: 'Closed_Fist',
  i_love_you: 'ILoveYou',
  pointing_up: 'Pointing_Up',
};
const GESTURES = ['None', 'Thumb_Down', ...Object.values(GESTURE_NAMES)];

/**
 * Builds the signals a perfect detector would report while the given poses are performed.
 * Only poses of `model` are considered; for hands the last pose in `poses` wins.
 */
export function synthesizeSignals(
  model: ChallengeModel,
  poses: Iterable<ChallengeId>,
  present = true,
): FrameSignals {
  const active = [...poses].filter((id) => CHALLENGES[id].model === model);
  if (model === 'face') {
    const blendshapes: Record<string, number> = {};
    for (const key of FACE_BLENDSHAPES) blendshapes[key] = OFF;
    for (const id of active) for (const key of FACE_KEYS[id] ?? []) blendshapes[key] = ON;
    const face: FaceSignals = present
      ? {
          model: 'face',
          present: true,
          blendshapes,
          // Geometric brow signal of @grimix/vision (relative brow lift, 1 = +25 %).
          browRaise: active.includes('brows_up') ? ON : 0,
          landmarks: [],
        }
      : { model: 'face', present: false, blendshapes: {}, landmarks: [] };
    return face;
  }
  if (!present) {
    const none: HandSignals = {
      model: 'hand',
      present: false,
      gestures: {},
      topGesture: null,
      handedness: null,
      handednessScore: 0,
      landmarks: [],
    };
    return none;
  }
  const gestures: Record<string, number> = {};
  for (const name of GESTURES) gestures[name] = OFF;
  const last = active.at(-1);
  const topName = last ? (GESTURE_NAMES[last] ?? 'None') : 'None';
  gestures[topName] = ON;
  const hand: HandSignals = {
    model: 'hand',
    present: true,
    gestures,
    topGesture: { name: topName, score: ON },
    handedness: 'Right',
    handednessScore: 0.99,
    landmarks: [],
  };
  return hand;
}

export interface MockDriverOptions {
  /**
   * Listen for the keys above on this target. `true` (default) = `document`,
   * `false` = no keyboard (use `press()` / `unpress()`).
   */
  keyboard?: boolean | EventTarget;
  /**
   * `true` (default): frames are emitted on a timer using `performance.now()`.
   * `false`: nothing happens until `advance(ms)` is called; time is virtual (starts at 0).
   * Handy for fast, deterministic tests.
   */
  autoRun?: boolean;
  /** Frame interval in ms (default 33 ≈ 30 FPS). */
  frameIntervalMs?: number;
  /** Simulated model loading time in ms (default 0 with `autoRun: false`, 300 otherwise). */
  loadDelayMs?: number;
  /** Reported in stats (default 'CPU' and 0). */
  delegate?: Delegate;
  modelBytes?: number;
}

export interface MockDriver extends GrimixDriver {
  readonly kind: 'mock';
  /** The pose the widget currently asks for. */
  readonly target: ChallengeId | null;
  setTarget(id: ChallengeId | null): void;
  /** The poses currently held. */
  readonly pressed: ReadonlySet<ChallengeId>;
  /** Start performing a pose (`'current'` = the requested one, resolved at each frame). */
  press(id: ChallengeId | 'current'): void;
  /** Stop performing a pose (no argument = stop everything). */
  unpress(id?: ChallengeId | 'current'): void;
  /** Simulate that nobody is visible (`false`) or back in view (`true`). */
  setPresent(present: boolean): void;
  /**
   * Advances virtual time by `ms`, emitting a frame every `frameIntervalMs`. Also works with
   * `autoRun` (emits extra frames immediately). Returns after all frames were delivered.
   */
  advance(ms: number): Promise<void>;
  /** Removes the keyboard listeners. */
  dispose(): void;
}

function isEditable(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  const el = target as HTMLElement;
  return (
    el.isContentEditable === true ||
    el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') !== null
  );
}

export function createMockDriver(options: MockDriverOptions = {}): MockDriver {
  const autoRun = options.autoRun ?? true;
  const frameIntervalMs = options.frameIntervalMs ?? 33;
  const loadDelayMs = options.loadDelayMs ?? (autoRun ? 300 : 0);
  const pressed = new Set<ChallengeId>();
  let holdCurrent = false;
  let present = true;
  let target: ChallengeId | null = null;
  let virtualNow = 0;
  let lastTimestamp = -Infinity;
  let session: { model: ChallengeModel; onFrame: (f: DriverFrame) => void } | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const now = () => (autoRun ? performance.now() : virtualNow);

  const currentPoses = (): ChallengeId[] => {
    const poses = [...pressed];
    if (holdCurrent && target) poses.push(target);
    return poses;
  };

  const emit = (timestamp: number) => {
    if (!session) return;
    const t = timestamp > lastTimestamp ? timestamp : lastTimestamp + 1;
    lastTimestamp = t;
    session.onFrame({
      signals: synthesizeSignals(session.model, currentPoses(), present),
      timestampMs: t,
      inferenceMs: 1,
    });
  };

  const stopTimer = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };

  const onKey = (event: Event) => {
    const e = event as KeyboardEvent;
    if (e.ctrlKey || e.metaKey || e.altKey || isEditable(e.target)) return;
    const down = e.type === 'keydown';
    const key = e.key.toLowerCase();
    if (key === ' ' || e.code === 'Space') {
      // Don't scroll the page / activate a focused button while holding Space.
      e.preventDefault();
      holdCurrent = down;
      return;
    }
    if (key === 'n') {
      if (down && !e.repeat) present = !present;
      return;
    }
    const id = MOCK_KEY_MAP[key];
    if (!id) return;
    if (down) pressed.add(id);
    else pressed.delete(id);
  };

  const keyTarget: EventTarget | null =
    options.keyboard === false
      ? null
      : options.keyboard === true || options.keyboard === undefined
        ? typeof document === 'undefined'
          ? null
          : document
        : options.keyboard;
  keyTarget?.addEventListener('keydown', onKey);
  keyTarget?.addEventListener('keyup', onKey);

  const driver: MockDriver = {
    kind: 'mock',
    usesCamera: false,
    now,
    get target() {
      return target;
    },
    get pressed() {
      return pressed;
    },

    async acquire(_video, signal) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    },

    async load({ model, signal, onProgress }) {
      const total = options.modelBytes ?? 0;
      onProgress({ loadedBytes: 0, totalBytes: total || null });
      if (loadDelayMs > 0) await new Promise((r) => setTimeout(r, loadDelayMs));
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      onProgress({ loadedBytes: total, totalBytes: total || null });
      let closed = false;
      const s: DriverSession = {
        delegate: options.delegate ?? 'CPU',
        modelBytes: total,
        start(onFrame) {
          if (closed) return;
          session = { model, onFrame };
          if (autoRun) {
            stopTimer();
            timer = setInterval(() => emit(now()), frameIntervalMs);
          }
        },
        close() {
          if (closed) return;
          closed = true;
          stopTimer();
          session = null;
        },
      };
      return s;
    },

    release() {
      stopTimer();
      session = null;
    },

    setTarget(id) {
      target = id;
    },

    press(id) {
      if (id === 'current') holdCurrent = true;
      else pressed.add(id);
    },

    unpress(id) {
      if (id === undefined) {
        pressed.clear();
        holdCurrent = false;
      } else if (id === 'current') holdCurrent = false;
      else pressed.delete(id);
    },

    setPresent(value) {
      present = value;
    },

    async advance(ms) {
      const end = (autoRun ? performance.now() : virtualNow) + ms;
      let t = autoRun ? performance.now() : virtualNow;
      while (t < end) {
        t = Math.min(end, t + frameIntervalMs);
        if (!autoRun) virtualNow = t;
        emit(t);
        // Let the widget's async work (state updates, fetches) interleave with frames.
        await Promise.resolve();
      }
    },

    dispose() {
      stopTimer();
      keyTarget?.removeEventListener('keydown', onKey);
      keyTarget?.removeEventListener('keyup', onKey);
    },
  };
  return driver;
}
