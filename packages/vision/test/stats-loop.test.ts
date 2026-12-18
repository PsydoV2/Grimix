import { describe, expect, it } from 'vitest';
import { StatsTracker, createMonotonicClock } from '../src/index.js';

describe('stats', () => {
  it('computes rolling FPS and average inference time', () => {
    const stats = new StatsTracker('GPU', 3_758_596);
    for (let t = 0; t <= 3000; t += 40) stats.recordFrame(t, t < 1000 ? 30 : 10);
    const snap = stats.snapshot();
    expect(snap.fps).toBeCloseTo(25, 5);
    expect(snap.inferenceMs).toBeCloseTo(10, 5); // last 30 samples are all 10 ms
    expect(snap).toMatchObject({ delegate: 'GPU', modelBytes: 3_758_596 });
  });

  it('reports 0 without frames and drops old frames', () => {
    const stats = new StatsTracker();
    expect(stats.snapshot().fps).toBe(0);
    stats.recordFrame(0, 5);
    stats.recordFrame(100, 5);
    expect(stats.snapshot(5000).fps).toBe(0);
  });
});

describe('monotonic clock', () => {
  it('never repeats or goes backwards', () => {
    const clock = createMonotonicClock();
    expect(clock(10)).toBe(10);
    expect(clock(10)).toBe(11);
    expect(clock(5)).toBe(12);
    expect(clock(20)).toBe(20);
  });
});
