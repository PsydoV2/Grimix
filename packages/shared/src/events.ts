/**
 * Public DOM event contract of <grimix-captcha>.
 * All events are dispatched with { bubbles: true, composed: true }.
 */
import type { ChallengeId, ChallengeModel } from './challenges.js';
import type { Delegate } from './api.js';

export interface GrimixVerifiedDetail {
  token: string;
  steps: ChallengeId[];
  durationMs: number;
}

export interface GrimixErrorDetail {
  code: string;
  message: string;
}

export type GrimixFallbackReason =
  'no-camera' | 'permission-denied' | 'unsupported' | 'user-choice';

export interface GrimixFallbackDetail {
  reason: GrimixFallbackReason;
}

export interface GrimixStatsDetail {
  /** Which MediaPipe task is running (face landmarker or gesture recognizer). */
  model: ChallengeModel;
  fps: number;
  inferenceMs: number;
  delegate: Delegate;
  modelBytes: number;
  videoBytesSent: 0;
}

/** Fired for every request the widget makes, so the landing page can show a network log. */
export interface GrimixRequestDetail {
  endpoint: '/challenge' | '/complete';
  requestBytes: number;
  responseBytes: number;
  status: number;
}

/** Fired when a speedrun is finished (speedrun mode only, never sent to a server). */
export interface GrimixSpeedrunDetail {
  timeMs: number;
  steps: ChallengeId[];
  /** 1-based rank in the local top 10, or null. */
  rank: number | null;
}

/** Fired on every state change (handy for demos and tests). */
export interface GrimixStateDetail {
  state: WidgetState;
}

/** Event name -> `detail` type. The widget package maps these to `CustomEvent<Detail>`. */
export interface GrimixEventDetailMap {
  'grimix-verified': GrimixVerifiedDetail;
  'grimix-error': GrimixErrorDetail;
  'grimix-fallback': GrimixFallbackDetail;
  'grimix-stats': GrimixStatsDetail;
  'grimix-request': GrimixRequestDetail;
  'grimix-speedrun': GrimixSpeedrunDetail;
  'grimix-state': GrimixStateDetail;
}

export type WidgetState =
  | 'idle'
  | 'requesting-camera'
  | 'loading-model'
  | 'instruction'
  | 'holding'
  | 'step-done'
  | 'verifying'
  | 'success'
  | 'error'
  | 'fallback';

export type WidgetMode = 'captcha' | 'speedrun';
