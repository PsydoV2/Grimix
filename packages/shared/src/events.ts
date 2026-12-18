/**
 * Public DOM event contract of <grimix-captcha>.
 * All events are dispatched with { bubbles: true, composed: true }.
 */
import type { ChallengeId } from './challenges.js';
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

/** Event name -> `detail` type. The widget package maps these to `CustomEvent<Detail>`. */
export interface GrimixEventDetailMap {
  'grimix-verified': GrimixVerifiedDetail;
  'grimix-error': GrimixErrorDetail;
  'grimix-fallback': GrimixFallbackDetail;
  'grimix-stats': GrimixStatsDetail;
  'grimix-request': GrimixRequestDetail;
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
