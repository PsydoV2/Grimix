/**
 * Dev / calibration page for @grimix/vision. Not shipped. Runs entirely on-device; assets are
 * served from ./public (populated by scripts/fetch-assets.mjs).
 */
import {
  CHALLENGES,
  FACE_CHALLENGE_IDS,
  HAND_CHALLENGE_IDS,
  type ChallengeId,
  type Delegate,
} from '@grimix/shared';
import {
  DEFAULT_THRESHOLDS,
  GESTURE_CATEGORIES,
  GESTURE_CATEGORY,
  RELEVANT_BLENDSHAPES,
  StatsTracker,
  createSequence,
  currentStep,
  evaluatePose,
  loadConnections,
  loadDetector,
  mergeThresholds,
  startFrameLoop,
  step,
  toRecordedFrame,
  type Connection,
  type Detector,
  type FrameInputMode,
  type FrameLoop,
  type FrameSignals,
  type ModelKind,
  type RecordedFrame,
  type SequencerState,
  type SignalRecording,
  type ThresholdConfig,
} from '../src/index.js';

// ---------- DOM ----------

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
}

const ui = {
  model: $<HTMLSelectElement>('model'),
  delegate: $<HTMLSelectElement>('delegate'),
  frameInput: $<HTMLSelectElement>('frameInput'),
  mesh: $<HTMLInputElement>('mesh'),
  mirrorSides: $<HTMLInputElement>('mirrorSides'),
  start: $<HTMLButtonElement>('start'),
  stop: $<HTMLButtonElement>('stop'),
  status: $<HTMLParagraphElement>('status'),
  loadProgress: $<HTMLProgressElement>('loadProgress'),
  video: $<HTMLVideoElement>('video'),
  overlay: $<HTMLCanvasElement>('overlay'),
  hint: $<HTMLDivElement>('hint'),
  fps: $<HTMLElement>('fps'),
  inference: $<HTMLElement>('inference'),
  delegateOut: $<HTMLElement>('delegateOut'),
  modelSize: $<HTMLElement>('modelSize'),
  extra: $<HTMLElement>('extra'),
  camera: $<HTMLElement>('camera'),
  poses: $<HTMLUListElement>('poses'),
  bars: $<HTMLDivElement>('bars'),
  step1: $<HTMLSelectElement>('step1'),
  step2: $<HTMLSelectElement>('step2'),
  holdMs: $<HTMLInputElement>('holdMs'),
  seqStart: $<HTMLButtonElement>('seqStart'),
  seqStatus: $<HTMLParagraphElement>('seqStatus'),
  seqProgress: $<HTMLProgressElement>('seqProgress'),
  seqResult: $<HTMLPreElement>('seqResult'),
  recNote: $<HTMLInputElement>('recNote'),
  recToggle: $<HTMLButtonElement>('recToggle'),
  recInfo: $<HTMLSpanElement>('recInfo'),
};

// ---------- State ----------

let stream: MediaStream | null = null;
let detector: Detector | null = null;
let loop: FrameLoop | null = null;
let connections: readonly Connection[] = [];
let stats = new StatsTracker();
let thresholds: ThresholdConfig = DEFAULT_THRESHOLDS;
let sequence: SequencerState | null = null;
let recording: { startedAt: number; frames: RecordedFrame[] } | null = null;
let lastUiUpdate = 0;

const currentModel = (): ModelKind => (ui.model.value === 'hand' ? 'hand' : 'face');
const posesFor = (model: ModelKind): readonly ChallengeId[] =>
  model === 'face' ? FACE_CHALLENGE_IDS : HAND_CHALLENGE_IDS;

function setStatus(text: string): void {
  ui.status.textContent = text;
}

// ---------- Static UI ----------

function buildPoseList(): void {
  ui.poses.replaceChildren(
    ...(Object.keys(CHALLENGES) as ChallengeId[]).map((id) => {
      const li = document.createElement('li');
      li.dataset.id = id;
      li.textContent = `${CHALLENGES[id].emoji} ${id}`;
      return li;
    }),
  );
}

/** Which pose threshold to draw on a raw-value bar. */
function thresholdForBar(model: ModelKind, key: string): { enter: number; exit: number } | null {
  const t = thresholds.poses;
  if (model === 'face') {
    if (key.startsWith('mouthSmile')) return t.smile;
    if (key.startsWith('eyeBlink')) return t.blink_left;
    if (key === 'browInnerUp' || key.startsWith('browOuterUp')) return t.brows_up;
    if (key === BROW_RAISE_KEY) return thresholds.browRaise ?? null;
    if (key === 'jawOpen') return t.mouth_open;
    return null;
  }
  const id = HAND_CHALLENGE_IDS.find((h) => GESTURE_CATEGORY[h] === key);
  return id ? t[id] : null;
}

/** Pseudo bar key for the geometric brow signal (`FaceSignals.browRaise`). */
const BROW_RAISE_KEY = 'browRaise (geometry)';

const barRefs = new Map<string, { fill: HTMLElement; num: HTMLElement }>();

function buildBars(model: ModelKind): void {
  barRefs.clear();
  const keys: readonly string[] =
    model === 'face' ? [...RELEVANT_BLENDSHAPES, BROW_RAISE_KEY] : GESTURE_CATEGORIES;
  ui.bars.replaceChildren(
    ...keys.map((key) => {
      const row = document.createElement('div');
      row.className = 'bar';
      const label = document.createElement('span');
      label.textContent = key;
      const track = document.createElement('div');
      track.className = 'track';
      const fill = document.createElement('div');
      fill.className = 'fill';
      fill.style.width = '0%';
      track.append(fill);
      const t = thresholdForBar(model, key);
      if (t) {
        for (const [cls, v] of [
          ['enter', t.enter],
          ['exit', t.exit],
        ] as const) {
          const mark = document.createElement('div');
          mark.className = `mark ${cls}`;
          mark.style.left = `${v * 100}%`;
          track.append(mark);
        }
      }
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = '–';
      row.append(label, track, num);
      barRefs.set(key, { fill, num });
      return row;
    }),
  );
}

function buildStepSelects(model: ModelKind): void {
  const options = (withNone: boolean) => [
    ...(withNone ? [new Option('(none)', '')] : []),
    ...posesFor(model).map((id) => new Option(`${CHALLENGES[id].emoji} ${id}`, id)),
  ];
  ui.step1.replaceChildren(...options(false));
  ui.step2.replaceChildren(...options(true));
}

// ---------- Rendering ----------

function drawOverlay(signals: FrameSignals): void {
  const canvas = ui.overlay;
  const w = ui.video.videoWidth;
  const h = ui.video.videoHeight;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  if (!ui.mesh.checked || !signals.present) return;
  const pts = signals.landmarks;
  const isFace = signals.model === 'face';
  ctx.strokeStyle = isFace ? 'rgba(80, 220, 255, 0.35)' : 'rgba(80, 255, 140, 0.9)';
  ctx.lineWidth = isFace ? 0.6 : 3;
  ctx.beginPath();
  for (const { start, end } of connections) {
    const a = pts[start];
    const b = pts[end];
    if (!a || !b) continue;
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
  }
  ctx.stroke();
  ctx.fillStyle = isFace ? 'rgba(255, 255, 255, 0.6)' : 'rgba(255, 80, 120, 0.95)';
  const r = isFace ? 1 : 4;
  // One path for all points: one fill call instead of 478.
  ctx.beginPath();
  for (const p of pts) {
    ctx.moveTo(p.x * w + r, p.y * h);
    ctx.arc(p.x * w, p.y * h, r, 0, Math.PI * 2);
  }
  ctx.fill();
}

function updatePanels(signals: FrameSignals, nowMs: number): void {
  const snap = stats.snapshot(nowMs);
  ui.fps.textContent = snap.fps.toFixed(1);
  ui.inference.textContent = `${snap.inferenceMs.toFixed(1)} ms`;
  ui.delegateOut.textContent = snap.delegate;
  ui.modelSize.textContent = `${(snap.modelBytes / 1e6).toFixed(2)} MB`;
  ui.extra.textContent =
    signals.model === 'hand'
      ? `handedness: ${signals.handedness ?? '–'} (${signals.handednessScore.toFixed(2)}), top: ${signals.topGesture?.name ?? '–'}`
      : `face: ${signals.present ? 'yes' : 'no'}`;

  const values: Record<string, number> =
    signals.model === 'face'
      ? { ...signals.blendshapes, [BROW_RAISE_KEY]: signals.browRaise ?? 0 }
      : signals.gestures;
  for (const [key, ref] of barRefs) {
    const v = values[key] ?? 0;
    ref.fill.style.width = `${Math.round(v * 100)}%`;
    ref.num.textContent = signals.present ? v.toFixed(2) : '–';
  }

  for (const li of ui.poses.children) {
    const id = (li as HTMLElement).dataset.id as ChallengeId;
    const ev = evaluatePose(id, signals, thresholds);
    li.classList.toggle('enter', ev.enter);
    li.classList.toggle('stay', !ev.enter && ev.stay);
    li.classList.toggle('other-model', CHALLENGES[id].model !== signals.model);
  }
}

function updateSequenceUi(): void {
  if (!sequence) return;
  const s = sequence;
  ui.seqProgress.value = s.overallProgress;
  const target = currentStep(s);
  ui.hint.hidden = !s.noDetection;
  if (s.done) {
    ui.seqStatus.textContent = `✅ Done in ${s.completed.at(-1)?.completedAtMs ?? 0} ms`;
    ui.seqResult.textContent = JSON.stringify(s.completed, null, 2);
    return;
  }
  const label = target ? `${CHALLENGES[target].emoji} ${CHALLENGES[target].label.en}` : '';
  ui.seqStatus.textContent = `Step ${s.currentIndex + 1}/${s.steps.length}: ${label} – hold ${Math.round(s.stepProgress * 100)}% (value ${s.currentValue.toFixed(2)})`;
  ui.seqResult.textContent = JSON.stringify(s.completed, null, 2);
}

// ---------- Frame processing ----------

function onFrame(timestampMs: number): void {
  if (!detector) return;
  const t0 = performance.now();
  const signals = detector.detect(ui.video, timestampMs);
  const t1 = performance.now();
  stats.recordFrame(t1, t1 - t0);

  if (sequence && !sequence.done) {
    sequence = step(sequence, signals, timestampMs);
  }
  if (recording) {
    recording.frames.push(toRecordedFrame(signals, timestampMs - recording.startedAt));
  }

  drawOverlay(signals);
  // Text/bars at ~10 Hz is plenty and keeps the main thread free for inference.
  if (t1 - lastUiUpdate >= 100) {
    lastUiUpdate = t1;
    updatePanels(signals, t1);
    updateSequenceUi();
    showCamera();
    if (!sequence) ui.hint.hidden = signals.present;
    if (recording) ui.recInfo.textContent = `${recording.frames.length} frames`;
  }
}

// ---------- Lifecycle ----------

async function loadModel(model: ModelKind): Promise<void> {
  loop?.stop();
  loop = null;
  detector?.close();
  detector = null;
  sequence = null;
  ui.seqStart.disabled = true;
  ui.recToggle.disabled = true;
  buildBars(model);
  buildStepSelects(model);
  setStatus(`Loading ${model} model…`);
  ui.loadProgress.hidden = false;
  ui.loadProgress.value = 0;
  const started = performance.now();
  detector = await loadDetector({
    model,
    assetsBase: import.meta.env.BASE_URL,
    delegate: ui.delegate.value as Delegate,
    frameInput: ui.frameInput.value as FrameInputMode,
    onProgress: (p) => {
      if (p.totalBytes) ui.loadProgress.value = p.loadedBytes / p.totalBytes;
    },
  });
  connections = await loadConnections(model);
  ui.loadProgress.hidden = true;
  stats = new StatsTracker(detector.delegate, detector.modelBytes);
  showCamera();
  setStatus(
    `Running ${model} model on ${detector.delegate}, frame input ${ui.frameInput.value} (loaded in ${Math.round(performance.now() - started)} ms).`,
  );
  loop = startFrameLoop(ui.video, onFrame);
  ui.seqStart.disabled = false;
  ui.recToggle.disabled = false;
}

/** Camera diagnostics: what the track delivers vs. what the <video> reports. */
function showCamera(): void {
  const s = stream?.getVideoTracks()[0]?.getSettings();
  const v = ui.video;
  ui.camera.textContent = s
    ? `track ${s.width}×${s.height} @ ${s.frameRate?.toFixed(1) ?? '?'} fps, video ${v.videoWidth}×${v.videoHeight}`
    : '–';
}

async function start(): Promise<void> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    setStatus('Camera needs a secure context (HTTPS or localhost) and a getUserMedia browser.');
    return;
  }
  ui.start.disabled = true;
  try {
    setStatus('Requesting camera…');
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30 },
      },
      audio: false,
    });
    ui.video.srcObject = stream;
    await ui.video.play();
    ui.stop.disabled = false;
    await loadModel(currentModel());
  } catch (error) {
    console.error(error);
    setStatus(`Error: ${error instanceof Error ? error.message : String(error)}`);
    stop();
  }
}

function stop(): void {
  loop?.stop();
  loop = null;
  detector?.close();
  detector = null;
  for (const track of stream?.getTracks() ?? []) track.stop();
  stream = null;
  ui.video.srcObject = null;
  sequence = null;
  recording = null;
  ui.recToggle.textContent = 'Start recording';
  ui.start.disabled = false;
  ui.stop.disabled = true;
  ui.seqStart.disabled = true;
  ui.recToggle.disabled = true;
  ui.hint.hidden = true;
  ui.overlay.getContext('2d')?.clearRect(0, 0, ui.overlay.width, ui.overlay.height);
  setStatus('Stopped. Camera tracks released.');
}

function startSequence(): void {
  const steps = [ui.step1.value, ui.step2.value].filter(Boolean) as ChallengeId[];
  if (steps.length === 2 && steps[0] === steps[1]) {
    ui.seqStatus.textContent = 'Pick two different poses.';
    return;
  }
  const holdMs = Math.max(100, Number(ui.holdMs.value) || 1000);
  sequence = createSequence(steps, performance.now(), { holdMs, thresholds });
  ui.seqResult.textContent = '';
  updateSequenceUi();
}

function toggleRecording(): void {
  if (!recording) {
    recording = { startedAt: performance.now(), frames: [] };
    ui.recToggle.textContent = 'Stop & download';
    ui.recInfo.textContent = '0 frames';
    return;
  }
  const data: SignalRecording = {
    version: 1,
    model: currentModel(),
    createdAt: new Date().toISOString(),
    delegate: detector?.delegate ?? 'CPU',
    note: ui.recNote.value || undefined,
    frames: recording.frames,
  };
  recording = null;
  ui.recToggle.textContent = 'Start recording';
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `grimix-signals-${data.model}-${data.createdAt.replace(/[:.]/g, '-')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  ui.recInfo.textContent = `saved ${data.frames.length} frames`;
}

// ---------- Wiring ----------

ui.start.addEventListener('click', () => void start());
ui.stop.addEventListener('click', stop);
ui.model.addEventListener('change', () => {
  if (stream) void loadModel(currentModel()).catch((e: unknown) => setStatus(String(e)));
  else {
    buildBars(currentModel());
    buildStepSelects(currentModel());
  }
});
ui.frameInput.addEventListener('change', () => {
  if (stream) void loadModel(currentModel()).catch((e: unknown) => setStatus(String(e)));
});
ui.delegate.addEventListener('change', () => {
  if (stream) void loadModel(currentModel()).catch((e: unknown) => setStatus(String(e)));
});
ui.mirrorSides.addEventListener('change', () => {
  thresholds = mergeThresholds({ mirrorBlendshapeSides: ui.mirrorSides.checked });
});
ui.seqStart.addEventListener('click', startSequence);
ui.recToggle.addEventListener('click', toggleRecording);

buildPoseList();
buildBars(currentModel());
buildStepSelects(currentModel());
if (!window.isSecureContext) {
  setStatus('⚠️ Not a secure context – open the https:// URL, otherwise the camera is blocked.');
}
