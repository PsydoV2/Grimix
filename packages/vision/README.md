# @grimix/vision

On-device pose detection logic for Grimix: lazy MediaPipe loader, detectors, threshold rules,
a pure sequencer and stats. **No UI** – the `<grimix-captcha>` widget (WP3) builds on it.

## Public API

```ts
import {
  loadDetector, // (opts) => Promise<Detector>
  createSequence, // (steps, startedAtMs, opts?) => SequencerState
  step, // (state, signals | null, nowMs) => SequencerState  (pure)
  currentStep, // (state) => ChallengeId | null
  startFrameLoop, // (video, (timestampMs) => void, opts?) => { stop() }
  StatsTracker, // recordFrame(nowMs, inferenceMs); snapshot() => VisionStats
  loadConnections, // (model) => Promise<Connection[]>  (face mesh / hand skeleton edges)
  evaluatePose, // (id, signals, thresholds?) => { value, enter, stay }
  metPoses, // (signals, thresholds?) => ChallengeId[]
  DEFAULT_THRESHOLDS, // the ONE central threshold config
  mergeThresholds, // (overrides, base?) => ThresholdConfig
  toRecordedFrame, // (signals, t) => RecordedFrame  (numbers only)
  fromRecordedFrame, // (model, frame) => FrameSignals
  // added in WP1b (all optional / additive):
  browEyeRatio, // (landmarks, aspect) => number | null   (geometric brow height)
  updateBrowBaseline, // (state, ratio, nowMs, cfg?) => { state, browRaise }  (pure)
  createBrowTracker, // stateful wrapper, one per face detector
  DEFAULT_BROW_BASELINE, // tuning of the brow baseline (fullRaise, warm-up, time constants)
  browBlendshapeValue, // (faceSignals) => max(browInnerUp, mean browOuterUp*)
  createFrameInput, // (mode, delegate) => (frame) => frame for MediaPipe
  frameSize, // (frame) => { width, height } (intrinsic)
} from '@grimix/vision';
```

### Detector

```ts
const detector = await loadDetector({
  model: 'face', // 'face' (FaceLandmarker) or 'hand' (GestureRecognizer) – one per challenge
  assetsBase: '/', // serves `${assetsBase}mediapipe/wasm/` and `${assetsBase}models/*.task`
  delegate: 'GPU', // default; falls back to 'CPU' automatically
  frameInput: 'auto', // optional: 'auto' (default) | 'direct' | 'canvas', see below
  browBaseline: DEFAULT_BROW_BASELINE, // optional tuning of FaceSignals.browRaise
  onProgress: ({ loadedBytes, totalBytes }) => {},
  signal, // optional AbortSignal
});
detector.delegate; // 'GPU' | 'CPU' (what actually loaded)
detector.modelBytes; // bytes of the .task file
detector.detect(video, timestampMs); // -> FrameSignals
detector.close();
```

`FrameSignals` is `FaceSignals | HandSignals` (plain numbers): `present`, `blendshapes` or
`gestures` + `topGesture` + `handedness`, and normalized, **unmirrored** `landmarks` for the
debug overlay (mirror the canvas with CSS like the preview).

`FaceSignals.browRaise` (optional, 0..1) is the geometric "brows raised" value: brow height
over the eye-corner line, divided by the eye-corner distance, compared to a per-session neutral
baseline that lives in the face detector (reset on `close()`). `brows_up` is met when either the
blendshapes (`poses.brows_up`) or `browRaise` (`thresholds.browRaise`) pass. Rules and sequencer
stay pure. Details: `src/brows.ts`, `docs/calibration.md`.

`frameInput`: `'auto'` passes the `<video>` directly on GPU and a 2D-canvas copy at the
intrinsic video size on CPU (`'direct'` / `'canvas'` force one way). The copy costs < 1 ms per
frame. Background: docs/DECISIONS.md (WP1b).

`@mediapipe/tasks-vision` is only imported (dynamically) inside `loadDetector` / `loadConnections`.

### Typical widget loop

```ts
const startedAt = performance.now(); // when the challenge was received
let seq = createSequence(challenge.steps, startedAt, { holdMs: challenge.holdMs });
const stats = new StatsTracker(detector.delegate, detector.modelBytes);
const loop = startFrameLoop(video, (ts) => {
  const t0 = performance.now();
  const signals = detector.detect(video, ts);
  stats.recordFrame(performance.now(), performance.now() - t0);
  seq = step(seq, signals, ts);
  // seq.stepProgress (ring), seq.noDetection ("I can't see you"), seq.currentIndex
  if (seq.done) {
    loop.stop();
    // seq.completed: CompletedStep[] -> POST /api/complete
  }
});
```

Use the same clock for `startedAt` and the loop (`performance.now()`; the loop's timestamps
are `performance.now()` made strictly increasing).

Sequencer defaults: `holdMs` 1000, `dropoutToleranceMs` 150, `maxFrameGapMs` 500,
`noDetectionHintMs` 400. Any number of steps (5 for speedrun).

## Assets (self-hosted, no CDN)

```sh
node packages/vision/scripts/fetch-assets.mjs <publicDir>
```

Copies the vision WASM files from `node_modules/@mediapipe/tasks-vision/wasm` to
`<publicDir>/mediapipe/wasm/` and downloads `face_landmarker.task` and
`gesture_recognizer.task` (float16, v1) once into `<publicDir>/models/`. This setup-time
download is the only contact with Google.

**Telemetry patch:** `@mediapipe/tasks-vision` 1.5.0 contains a usage logger that POSTs to
`odml.pa.googleapis.com`. The repo patches it out (`patches/@mediapipe__tasks-vision@1.5.0.patch`,
guarded by `test/telemetry-patch.test.ts`). When upgrading MediaPipe, re-create the patch.

## Dev / calibration page

```sh
pnpm --filter @grimix/vision dev
```

Fetches assets into `dev/public/`, then serves the page with Vite over **HTTPS** (self-signed)
on all interfaces. On your phone (same Wi-Fi), open the `Network: https://<ip>:5173/` URL that
Vite prints and accept the certificate warning – the camera only works in a secure context.

The page shows the mirrored preview, the face mesh / hand skeleton, raw blendshape or gesture
bars with enter (green) / exit (orange) marks, which of the 11 poses are met, FPS, inference
time, delegate and model size, a test-sequence mode and **Record signals** (downloads per-frame
numbers as JSON – usable as test fixtures in `test/fixtures/`).

The page also has a **Frame input** selector (A/B for the CPU landmark offset) and shows the
camera track's real resolution and frame rate (if the camera only delivers ~12 FPS in low light,
the detection FPS cannot be higher).

`GRIMIX_DEV_HTTP=1` serves plain HTTP instead (for headless checks on `localhost`).

### Test harness (`/harness.html`)

`node scripts/fetch-test-images.mjs` downloads four MediaPipe sample images (dev only, not
committed) into `dev/public/test-images/`. Then, on `/harness.html` in DevTools or Playwright:

- `await grimixOffset({ model: 'face', delegate: 'CPU', frameInput: 'direct' })` feeds the image
  as a 640×480 video (`captureStream`, or `source: 'camera'` with Chrome's
  `--use-file-for-fake-video-capture`) and returns the mean landmark offset vs. a canvas copy.
- `await grimixBrows({ delegate: 'GPU', shiftPx: 5 })` warps the brows up by N pixels and
  reports `browRaise` and the brow blendshapes per phase (neutral, raised, head farther away).
