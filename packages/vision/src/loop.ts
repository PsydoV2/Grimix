/**
 * Frame loop helper: `requestVideoFrameCallback` with `requestAnimationFrame` fallback.
 * A frame is skipped while the previous callback (inference) is still running, and the
 * timestamps passed on are strictly increasing, as `detectForVideo` requires.
 */

export type FrameCallback = (timestampMs: number) => void | Promise<void>;

export interface FrameLoop {
  stop(): void;
  readonly running: boolean;
}

/** Returns a function that turns any clock reading into a strictly increasing timestamp. */
export function createMonotonicClock(): (nowMs: number) => number {
  let last = -Infinity;
  return (nowMs: number) => {
    const t = nowMs > last ? nowMs : last + 1;
    last = t;
    return t;
  };
}

interface VideoWithFrameCallback {
  requestVideoFrameCallback?: (cb: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
}

/**
 * Calls `onFrame` for each new video frame until `stop()` is called.
 * Errors thrown by `onFrame` are passed to `onError` (default: console.error) and the loop continues.
 */
export function startFrameLoop(
  video: HTMLVideoElement,
  onFrame: FrameCallback,
  options: { onError?: (error: unknown) => void; now?: () => number } = {},
): FrameLoop {
  const now = options.now ?? (() => performance.now());
  const onError = options.onError ?? ((error: unknown) => console.error(error));
  const clock = createMonotonicClock();
  const v = video as HTMLVideoElement & VideoWithFrameCallback;
  const useVfc = typeof v.requestVideoFrameCallback === 'function';
  let running = true;
  let busy = false;
  let handle = 0;
  let lastVideoTime = -1;

  const schedule = () => {
    if (!running) return;
    handle = useVfc ? v.requestVideoFrameCallback!(tick) : requestAnimationFrame(tick);
  };

  const tick = () => {
    if (!running) return;
    schedule();
    if (busy || video.readyState < 2) return;
    // rAF fires at display rate; only process when the video actually advanced.
    if (!useVfc) {
      if (video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
    }
    busy = true;
    let result: void | Promise<void>;
    try {
      result = onFrame(clock(now()));
    } catch (error) {
      busy = false;
      onError(error);
      return;
    }
    if (result instanceof Promise) {
      result.catch(onError).finally(() => {
        busy = false;
      });
    } else {
      busy = false;
    }
  };

  schedule();

  return {
    stop() {
      running = false;
      if (useVfc) v.cancelVideoFrameCallback?.(handle);
      else cancelAnimationFrame(handle);
    },
    get running() {
      return running;
    },
  };
}
