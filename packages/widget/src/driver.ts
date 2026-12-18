/**
 * Drivers deliver per-frame signals to the widget. The default camera driver uses
 * getUserMedia + MediaPipe (via the lazily imported `@grimix/vision`); the mock driver
 * (mock-driver.ts) synthesises signals from key presses so the full flow – server calls,
 * form value, events – can run without a camera.
 */
import type { ChallengeId, ChallengeModel, Delegate } from '@grimix/shared';
import type { FrameSignals } from '@grimix/vision';
import { loadVision, type VisionModule } from './vision-lazy.js';

export interface DriverLoadProgress {
  loadedBytes: number;
  /** null when the size is unknown. */
  totalBytes: number | null;
}

export interface DriverLoadOptions {
  model: ChallengeModel;
  /** Where `models/` and `mediapipe/wasm/` are served. */
  assetsBase: string;
  signal: AbortSignal;
  onProgress: (progress: DriverLoadProgress) => void;
}

export interface DriverFrame {
  /** `null` = frame without any detection result. */
  signals: FrameSignals | null;
  /** Strictly increasing timestamp from the driver's clock (`driver.now()`). */
  timestampMs: number;
  /** How long inference took for this frame. */
  inferenceMs: number;
}

/** A loaded model producing frames. */
export interface DriverSession {
  readonly delegate: Delegate;
  readonly modelBytes: number;
  /** Starts delivering frames until `close()`. */
  start(onFrame: (frame: DriverFrame) => void): void;
  /** Stops the frame loop and frees the model. Idempotent. */
  close(): void;
}

export interface GrimixDriver {
  /** Short identifier, e.g. `camera` or `mock`. */
  readonly kind: string;
  /** Whether the driver shows a camera preview in the `<video>` element. */
  readonly usesCamera: boolean;
  /** Clock used for all frame timestamps (and therefore for hold/completion times). */
  now(): number;
  /**
   * Acquires the input (camera). Rejects with a `DOMException` (`NotAllowedError`,
   * `NotFoundError`, …) or `UnsupportedError`.
   */
  acquire(video: HTMLVideoElement, signal: AbortSignal): Promise<void>;
  /** Loads the model for one challenge. */
  load(options: DriverLoadOptions): Promise<DriverSession>;
  /** Releases the input (stops all camera tracks). Idempotent. */
  release(): void;
  /** Told by the widget whenever the requested pose changes (used by the mock driver). */
  setTarget?(id: ChallengeId | null): void;
}

/** No camera API available (insecure context or no `navigator.mediaDevices`). */
export class UnsupportedError extends Error {
  override name = 'UnsupportedError';
}

/** Whether this page may use the camera at all. */
export function cameraSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext !== false &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
  audio: false,
};

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

export interface CameraDriverOptions {
  /** For tests: replaces the lazy `import('@grimix/vision')`. */
  vision?: () => Promise<Pick<VisionModule, 'loadDetector' | 'startFrameLoop'>>;
}

/** The real driver: front camera + MediaPipe, GPU with automatic CPU fallback. */
export function createCameraDriver(options: CameraDriverOptions = {}): GrimixDriver {
  const getVision = options.vision ?? loadVision;
  let stream: MediaStream | null = null;
  let videoEl: HTMLVideoElement | null = null;

  const stopStream = () => {
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    if (videoEl) {
      videoEl.pause?.();
      videoEl.srcObject = null;
    }
  };

  return {
    kind: 'camera',
    usesCamera: true,
    now: () => performance.now(),

    async acquire(video, signal) {
      if (!cameraSupported()) throw new UnsupportedError('Camera API unavailable');
      stopStream();
      const media = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
      if (signal.aborted) {
        for (const track of media.getTracks()) track.stop();
        throw abortError();
      }
      stream = media;
      videoEl = video;
      video.muted = true;
      video.playsInline = true;
      video.srcObject = media;
      try {
        await video.play?.();
      } catch {
        // Autoplay of a muted inline video is allowed; ignore odd rejections (e.g. tests).
      }
    },

    async load({ model, assetsBase, signal, onProgress }) {
      const vision = await getVision();
      const detector = await vision.loadDetector({
        model,
        assetsBase,
        signal,
        onProgress: ({ loadedBytes, totalBytes }) => onProgress({ loadedBytes, totalBytes }),
      });
      if (signal.aborted) {
        detector.close();
        throw abortError();
      }
      let loop: { stop(): void } | null = null;
      let closed = false;
      return {
        delegate: detector.delegate,
        modelBytes: detector.modelBytes,
        start(onFrame) {
          const video = videoEl;
          if (closed || !video) return;
          loop = vision.startFrameLoop(video, (timestampMs) => {
            if (closed) return;
            const t0 = performance.now();
            const signals = detector.detect(video, timestampMs);
            onFrame({ signals, timestampMs, inferenceMs: performance.now() - t0 });
          });
        },
        close() {
          if (closed) return;
          closed = true;
          loop?.stop();
          detector.close();
        },
      };
    },

    release: stopStream,
  };
}
