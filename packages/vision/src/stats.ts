/** Rolling performance numbers for the live stats panel: FPS, inference time, delegate, model size. */
import type { Delegate } from '@grimix/shared';
import type { VisionStats } from './types.js';

export interface StatsTrackerOptions {
  /** Window for the FPS calculation in ms. Default 1000. */
  fpsWindowMs?: number;
  /** Number of samples for the inference time average. Default 30. */
  inferenceSamples?: number;
}

export class StatsTracker {
  delegate: Delegate;
  modelBytes: number;
  private readonly fpsWindowMs: number;
  private readonly inferenceSamples: number;
  private frameTimes: number[] = [];
  private inferenceTimes: number[] = [];

  constructor(delegate: Delegate = 'GPU', modelBytes = 0, options: StatsTrackerOptions = {}) {
    this.delegate = delegate;
    this.modelBytes = modelBytes;
    this.fpsWindowMs = options.fpsWindowMs ?? 1000;
    this.inferenceSamples = options.inferenceSamples ?? 30;
  }

  /** Records one processed frame finishing at `nowMs` that took `inferenceMs`. */
  recordFrame(nowMs: number, inferenceMs: number): void {
    this.frameTimes.push(nowMs);
    const cutoff = nowMs - this.fpsWindowMs;
    while (this.frameTimes.length > 0 && (this.frameTimes[0] ?? 0) <= cutoff) {
      this.frameTimes.shift();
    }
    this.inferenceTimes.push(inferenceMs);
    if (this.inferenceTimes.length > this.inferenceSamples) this.inferenceTimes.shift();
  }

  /** Current stats. FPS is computed over the frames within the window ending at `nowMs`. */
  snapshot(nowMs?: number): VisionStats {
    const times = this.frameTimes;
    const end = nowMs ?? times[times.length - 1] ?? 0;
    const inWindow = times.filter((t) => t > end - this.fpsWindowMs);
    let fps = 0;
    const first = inWindow[0];
    const last = inWindow[inWindow.length - 1];
    if (inWindow.length >= 2 && first !== undefined && last !== undefined && last > first) {
      fps = ((inWindow.length - 1) * 1000) / (last - first);
    }
    const inferenceMs =
      this.inferenceTimes.length === 0
        ? 0
        : this.inferenceTimes.reduce((a, b) => a + b, 0) / this.inferenceTimes.length;
    return { fps, inferenceMs, delegate: this.delegate, modelBytes: this.modelBytes };
  }

  reset(): void {
    this.frameTimes = [];
    this.inferenceTimes = [];
  }
}
