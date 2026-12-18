/**
 * Hold timer, hysteresis, dropout tolerance and multi-step sequences as a pure reducer:
 * `step(state, frameSignals, nowMs) -> state`. No DOM, no clock other than `nowMs`.
 */
import { DEFAULT_HOLD_MS, type ChallengeId, type CompletedStep } from '@grimix/shared';
import { DEFAULT_THRESHOLDS, evaluatePose, type ThresholdConfig } from './rules.js';
import type { FrameSignals } from './types.js';

export interface SequencerOptions {
  /** How long each pose must be held, in ms. Default 1000. */
  holdMs?: number;
  /** Frames where the pose is lost for up to this long do not reset the hold timer. Default 150. */
  dropoutToleranceMs?: number;
  /**
   * If no frame at all arrives for longer than this (tab hidden, stalled camera), the hold
   * timer resets. Default 500. Keeps slow devices (few FPS) working while preventing a
   * stale hold from completing after a pause.
   */
  maxFrameGapMs?: number;
  /** "I can't see you" turns on after nothing was detected for this long. Default 400. */
  noDetectionHintMs?: number;
  thresholds?: ThresholdConfig;
}

export interface SequencerConfig {
  holdMs: number;
  dropoutToleranceMs: number;
  maxFrameGapMs: number;
  noDetectionHintMs: number;
  thresholds: ThresholdConfig;
}

export interface SequencerState {
  readonly config: SequencerConfig;
  /** The poses to perform, in order (any length: 1-2 for captchas, 5 for speedrun). */
  readonly steps: readonly ChallengeId[];
  /** `nowMs` when the sequence started; `completedAtMs` is relative to this. */
  readonly startedAtMs: number;
  /** Index into `steps` of the pose currently asked for (`steps.length` when done). */
  readonly currentIndex: number;
  readonly completed: readonly CompletedStep[];
  readonly done: boolean;
  /** Hysteresis flag: the current pose is considered held. */
  readonly active: boolean;
  /** When the current uninterrupted hold started, or null. */
  readonly holdStartMs: number | null;
  /** First frame of the current dropout (pose lost while holding), or null. */
  readonly dropoutStartMs: number | null;
  readonly lastFrameMs: number | null;
  /** When the face/hand was last detected (initially the start time). */
  readonly lastSeenMs: number;
  /** True when nothing was detected for `noDetectionHintMs` – show "I can't see you". */
  readonly noDetection: boolean;
  /** Main score of the current pose in the latest frame (0..1). */
  readonly currentValue: number;
  /** Hold progress of the current step, 0..1 (for the progress ring). */
  readonly stepProgress: number;
  /** Progress of the whole sequence, 0..1. */
  readonly overallProgress: number;
}

export function resolveSequencerConfig(options: SequencerOptions = {}): SequencerConfig {
  return {
    holdMs: options.holdMs ?? DEFAULT_HOLD_MS,
    dropoutToleranceMs: options.dropoutToleranceMs ?? 150,
    maxFrameGapMs: options.maxFrameGapMs ?? 500,
    noDetectionHintMs: options.noDetectionHintMs ?? 400,
    thresholds: options.thresholds ?? DEFAULT_THRESHOLDS,
  };
}

/** Creates the initial state for a sequence of poses starting at `startedAtMs`. */
export function createSequence(
  steps: readonly ChallengeId[],
  startedAtMs: number,
  options: SequencerOptions = {},
): SequencerState {
  if (steps.length === 0) throw new Error('A sequence needs at least one step');
  return {
    config: resolveSequencerConfig(options),
    steps: [...steps],
    startedAtMs,
    currentIndex: 0,
    completed: [],
    done: false,
    active: false,
    holdStartMs: null,
    dropoutStartMs: null,
    lastFrameMs: null,
    lastSeenMs: startedAtMs,
    noDetection: false,
    currentValue: 0,
    stepProgress: 0,
    overallProgress: 0,
  };
}

/** The pose currently asked for, or null when the sequence is done. */
export function currentStep(state: SequencerState): ChallengeId | null {
  return state.steps[state.currentIndex] ?? null;
}

function resetHold<S extends SequencerState>(s: S): S {
  return { ...s, active: false, holdStartMs: null, dropoutStartMs: null, stepProgress: 0 };
}

/** Advances the sequence by one frame. `signals = null` means "frame without detection". */
export function step(
  state: SequencerState,
  signals: FrameSignals | null,
  nowMs: number,
): SequencerState {
  if (state.done) return state;
  const target = currentStep(state);
  if (target === null) return state;
  const { config } = state;

  let s: SequencerState = state;

  // A long gap between frames: we cannot vouch for what happened in between.
  if (s.lastFrameMs !== null && nowMs - s.lastFrameMs > config.maxFrameGapMs) {
    s = resetHold(s);
  }

  const present = signals?.present === true;
  const lastSeenMs = present ? nowMs : s.lastSeenMs;
  s = {
    ...s,
    lastFrameMs: nowMs,
    lastSeenMs,
    noDetection: !present && nowMs - lastSeenMs >= config.noDetectionHintMs,
  };

  const evaluation = evaluatePose(target, signals, config.thresholds);
  const met = s.active ? evaluation.stay : evaluation.enter;
  s = { ...s, currentValue: evaluation.value };

  if (met) {
    const holdStartMs = s.holdStartMs ?? nowMs;
    const heldMs = nowMs - holdStartMs;
    if (heldMs >= config.holdMs) {
      const completedStep: CompletedStep = {
        id: target,
        heldMs: Math.floor(heldMs),
        completedAtMs: Math.max(0, Math.floor(nowMs - s.startedAtMs)),
      };
      const completed = [...s.completed, completedStep];
      const currentIndex = s.currentIndex + 1;
      const done = currentIndex >= s.steps.length;
      return {
        ...resetHold(s),
        completed,
        currentIndex,
        done,
        stepProgress: done ? 1 : 0,
        overallProgress: currentIndex / s.steps.length,
      };
    }
    const stepProgress = heldMs / config.holdMs;
    return {
      ...s,
      active: true,
      holdStartMs,
      dropoutStartMs: null,
      stepProgress,
      overallProgress: (s.currentIndex + stepProgress) / s.steps.length,
    };
  }

  // Not met in this frame.
  if (s.holdStartMs === null) {
    return { ...resetHold(s), overallProgress: s.currentIndex / s.steps.length };
  }
  const dropoutStartMs = s.dropoutStartMs ?? nowMs;
  if (nowMs - dropoutStartMs > config.dropoutToleranceMs) {
    return { ...resetHold(s), overallProgress: s.currentIndex / s.steps.length };
  }
  // Within tolerance: keep the timer running, but leave the hysteresis state so that
  // the pose must pass the exit threshold again (it is still "active").
  const stepProgress = Math.min(1, (nowMs - s.holdStartMs) / config.holdMs);
  return {
    ...s,
    dropoutStartMs,
    stepProgress,
    overallProgress: (s.currentIndex + stepProgress) / s.steps.length,
  };
}
