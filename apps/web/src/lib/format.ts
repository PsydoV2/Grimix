/**
 * Small, pure formatting helpers for the stats panel and the leaderboard (unit tested).
 */
import type { Lang } from '@grimix/shared';

const LOCALE: Record<Lang, string> = { en: 'en-GB', de: 'de-DE' };

function number(value: number, lang: Lang, digits: number): string {
  return new Intl.NumberFormat(LOCALE[lang], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Human-readable size: `0 bytes`, `512 bytes`, `1.4 KB`, `3.8 MB` (decimal units like DevTools). */
export function formatBytes(bytes: number, lang: Lang): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '–';
  if (bytes < 1000) {
    const unit = lang === 'de' ? (bytes === 1 ? 'Byte' : 'Bytes') : bytes === 1 ? 'byte' : 'bytes';
    return `${Math.round(bytes)} ${unit}`;
  }
  if (bytes < 1e6) return `${number(bytes / 1e3, lang, 1)} KB`;
  return `${number(bytes / 1e6, lang, 1)} MB`;
}

/** Inference time per frame, e.g. `12.3 ms`. */
export function formatMs(ms: number, lang: Lang): string {
  if (!Number.isFinite(ms) || ms < 0) return '–';
  return `${number(ms, lang, ms < 10 ? 1 : 0)} ms`;
}

/** Frames per second as an integer. */
export function formatFps(fps: number, lang: Lang): string {
  if (!Number.isFinite(fps) || fps < 0) return '–';
  return number(fps, lang, 0);
}

/** Speedrun time in seconds with one decimal, e.g. `7.4 s` / `7,4 s`. */
export function formatSeconds(ms: number, lang: Lang): string {
  if (!Number.isFinite(ms) || ms < 0) return '–';
  return `${number(ms / 1000, lang, 1)} s`;
}

export type ModelName = 'face_landmarker.task' | 'gesture_recognizer.task';

/**
 * `grimix-stats` only reports the model size, so the name is inferred from it:
 * face_landmarker ≈ 3.8 MB, gesture_recognizer ≈ 8.4 MB (float16 bundles).
 */
export function modelNameFromBytes(bytes: number): ModelName | null {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  return bytes > 6e6 ? 'gesture_recognizer.task' : 'face_landmarker.task';
}

/** Clock time for the network log, e.g. `14:03:07`. */
export function formatClock(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}
