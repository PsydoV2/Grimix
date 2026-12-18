/**
 * @grimix/widget – the <grimix-captcha> web component.
 *
 * Importing this module defines the element (if `customElements` exists and the tag is
 * still free). `@grimix/vision` / MediaPipe are only loaded after "Start".
 */
import { GrimixCaptcha, TAG_NAME } from './grimix-captcha.js';

export {
  DEFAULT_MIN_COMPLETE_DELAY_MS,
  GrimixCaptcha,
  TAG_NAME,
  type GrimixCaptchaEventMap,
  type GrimixSpeedrunDetail,
} from './grimix-captcha.js';
export {
  CAMERA_CONSTRAINTS,
  UnsupportedError,
  cameraSupported,
  createCameraDriver,
  type CameraDriverOptions,
  type DriverFrame,
  type DriverLoadOptions,
  type DriverLoadProgress,
  type DriverSession,
  type GrimixDriver,
} from './driver.js';
export {
  MOCK_KEY_MAP,
  createMockDriver,
  synthesizeSignals,
  type MockDriver,
  type MockDriverOptions,
} from './mock-driver.js';
export { MESSAGES, resolveLang, type Messages } from './i18n.js';
export { LEADERBOARD_KEY, readLeaderboard, type SpeedrunEntry } from './speedrun.js';
export type {
  GrimixErrorDetail,
  GrimixEventDetailMap,
  GrimixFallbackDetail,
  GrimixFallbackReason,
  GrimixRequestDetail,
  GrimixStatsDetail,
  GrimixVerifiedDetail,
  WidgetMode,
  WidgetState,
} from '@grimix/shared';

/** Registers <grimix-captcha> (no-op if already defined or outside a browser). */
export function defineGrimixCaptcha(tagName: string = TAG_NAME): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(
    tagName,
    tagName === TAG_NAME ? GrimixCaptcha : class extends GrimixCaptcha {},
  );
}

defineGrimixCaptcha();
