import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatClock,
  formatFps,
  formatMs,
  formatSeconds,
  modelNameFromBytes,
} from '../src/lib/format';

describe('formatBytes', () => {
  it('formats bytes, KB and MB per language', () => {
    expect(formatBytes(0, 'en')).toBe('0 bytes');
    expect(formatBytes(0, 'de')).toBe('0 Bytes');
    expect(formatBytes(1, 'en')).toBe('1 byte');
    expect(formatBytes(235, 'en')).toBe('235 bytes');
    expect(formatBytes(1420, 'en')).toBe('1.4 KB');
    expect(formatBytes(3_758_000, 'en')).toBe('3.8 MB');
    expect(formatBytes(8_373_000, 'de')).toBe('8,4 MB');
  });
  it('returns a dash for invalid input', () => {
    expect(formatBytes(-1, 'en')).toBe('–');
    expect(formatBytes(Number.NaN, 'en')).toBe('–');
  });
});

describe('number formatters', () => {
  it('formats ms, fps and seconds', () => {
    expect(formatMs(5.94, 'en')).toBe('5.9 ms');
    expect(formatMs(68.6, 'en')).toBe('69 ms');
    expect(formatMs(5.94, 'de')).toBe('5,9 ms');
    expect(formatFps(29.6, 'en')).toBe('30');
    expect(formatSeconds(7400, 'en')).toBe('7.4 s');
    expect(formatSeconds(7400, 'de')).toBe('7,4 s');
    expect(formatFps(Number.POSITIVE_INFINITY, 'en')).toBe('–');
  });
  it('formats a 24h clock', () => {
    expect(formatClock(new Date(2026, 11, 19, 14, 3, 7), 'en')).toBe('14:03:07');
  });
});

describe('modelNameFromBytes', () => {
  it('maps the model size to the bundle name', () => {
    expect(modelNameFromBytes(3_758_000)).toBe('face_landmarker.task');
    expect(modelNameFromBytes(8_373_000)).toBe('gesture_recognizer.task');
    expect(modelNameFromBytes(0)).toBeNull();
  });
});
