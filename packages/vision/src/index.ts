/**
 * @grimix/vision – on-device pose detection logic for Grimix. No UI.
 *
 * Typical use (see README):
 *   const detector = await loadDetector({ model: modelForChallenge(steps[0]), assetsBase: '/' });
 *   let seq = createSequence(steps, performance.now(), { holdMs });
 *   const loop = startFrameLoop(video, (ts) => { seq = step(seq, detector.detect(video, ts), ts); });
 */
export type {
  FaceSignals,
  FrameSignals,
  HandSignals,
  ModelKind,
  NormalizedPoint,
  VisionStats,
} from './types.js';

export {
  DEFAULT_THRESHOLDS,
  GESTURE_CATEGORIES,
  GESTURE_CATEGORY,
  RELEVANT_BLENDSHAPES,
  browBlendshapeValue,
  evaluatePose,
  eyeBlink,
  mergeThresholds,
  metPoses,
  type HysteresisThreshold,
  type PoseEvaluation,
  type ThresholdConfig,
} from './rules.js';

export {
  createSequence,
  currentStep,
  resolveSequencerConfig,
  step,
  type SequencerConfig,
  type SequencerOptions,
  type SequencerState,
} from './sequencer.js';

export {
  createFaceDetector,
  createFrameInput,
  createHandDetector,
  emptySignals,
  faceResultToSignals,
  frameSize,
  gestureResultToSignals,
  type Detector,
  type DetectorOptions,
  type FrameInputMode,
  type VideoFrameSource,
} from './detectors.js';

export {
  BROW_LANDMARKS,
  DEFAULT_BROW_BASELINE,
  INITIAL_BROW_BASELINE,
  browEyeRatio,
  createBrowTracker,
  updateBrowBaseline,
  type BrowBaselineConfig,
  type BrowBaselineState,
  type BrowTracker,
} from './brows.js';

export {
  MODEL_FILES,
  createWithFallback,
  fetchModel,
  importVision,
  loadDetector,
  modelUrl,
  wasmBaseUrl,
  type LoadDetectorOptions,
  type LoadProgress,
} from './loader.js';

export { StatsTracker, type StatsTrackerOptions } from './stats.js';

export {
  createMonotonicClock,
  startFrameLoop,
  type FrameCallback,
  type FrameLoop,
} from './loop.js';

export { loadConnections, type Connection } from './connections.js';

export {
  fromRecordedFrame,
  toRecordedFrame,
  type RecordedFrame,
  type SignalRecording,
} from './recording.js';
