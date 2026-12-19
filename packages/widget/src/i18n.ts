/**
 * UI texts of <grimix-captcha> in German and English. Pose labels come from the shared
 * challenge catalogue; everything else lives here. Some categories have several playful
 * variants – `pick()` chooses one at random.
 */
import { CHALLENGES, SUPPORTED_LANGS, type ChallengeId, type Lang } from '@grimix/shared';

export interface Messages {
  title: string;
  intro: string;
  start: string;
  brandSub: string;
  inProgress: string;
  verified: string;
  retry: string;
  reset: string;
  alternative: string;
  requestingCamera: string;
  loadingModel: string;
  loadingModelProgress: (percent: number) => string;
  stepOf: (current: number, total: number) => string;
  hold: string;
  stepDone: readonly string[];
  verifying: string;
  success: readonly string[];
  noDetection: string;
  failed: readonly string[];
  expired: string;
  errorGeneric: string;
  errorNetwork: string;
  errorRateLimited: string;
  errorConfig: string;
  errorModel: string;
  errorCamera: string;
  mockTitle: string;
  modelFace: string;
  modelHand: string;
  mockHint: string;
  fallbackUnsupported: string;
  fallbackPermission: string;
  fallbackNoCamera: string;
  fallbackUserChoice: string;
  /** Validation message while the form has no token. */
  validationMissing: string;
  cameraLabel: string;
  privacyNote: string;
  speedrunTitle: string;
  speedrunIntro: string;
  speedrunStart: string;
  speedrunAgain: string;
  speedrunDone: (seconds: string, rank: number | null) => string;
  speedrunLeaderboard: string;
  speedrunEmpty: string;
  share: string;
  shareCopied: string;
  shareFailed: string;
  shareText: (seconds: string) => string;
  /** Formats milliseconds as seconds with one decimal ("7,4" / "7.4"). */
  seconds: (ms: number) => string;
}

const de: Messages = {
  title: 'Bist du ein Mensch?',
  intro: 'Mach eine Grimasse oder Geste in die Kamera. Die KI läuft nur auf deinem Gerät.',
  start: 'Ich bin ein Mensch',
  brandSub: 'KI auf dem Gerät',
  inProgress: 'Prüfung läuft …',
  verified: 'Verifiziert',
  retry: 'Nochmal versuchen',
  reset: 'Neu starten',
  alternative: 'Keine Kamera?',
  requestingCamera: 'Warte auf Kamerazugriff …',
  loadingModel: 'Modell wird geladen …',
  loadingModelProgress: (p) => `Modell wird geladen … ${p} %`,
  stepOf: (c, t) => `Schritt ${c} von ${t}`,
  hold: 'Halten',
  stepDone: ['Erkannt'],
  verifying: 'Wird geprüft …',
  success: ['Verifiziert'],
  noDetection: 'Kein Gesicht und keine Hand erkannt. Mehr Licht oder näher ran.',
  failed: ['Prüfung fehlgeschlagen. Bitte versuch es nochmal.'],
  expired: 'Aufgabe abgelaufen. Eine neue wird geladen.',
  errorGeneric: 'Ein Fehler ist aufgetreten. Bitte versuch es nochmal.',
  errorNetwork: 'Der Server ist nicht erreichbar. Bitte versuch es gleich nochmal.',
  errorRateLimited: 'Zu viele Versuche. Bitte warte einen Moment.',
  errorConfig: 'Das Captcha ist falsch eingerichtet (api-url fehlt).',
  errorModel: 'Das Modell konnte nicht geladen werden.',
  errorCamera: 'Die Kamera ist belegt oder nicht verfügbar.',
  mockTitle: 'Tastatur-Modus (ohne Kamera)',
  modelFace: 'Gesicht',
  modelHand: 'Hand',
  mockHint: 'Pose halten: Tasten 1–9, 0, - oder Leertaste für die aktuelle Pose',
  fallbackUnsupported: 'Dein Browser kann hier keine Kamera nutzen.',
  fallbackPermission: 'Kamerazugriff wurde verweigert. Bitte nutze die Alternative.',
  fallbackNoCamera: 'Keine Kamera gefunden.',
  fallbackUserChoice: 'Alternative ausgewählt.',
  validationMissing: 'Bitte löse zuerst das Grimix-Captcha.',
  cameraLabel: 'Kamera-Vorschau (gespiegelt)',
  privacyNote: 'Verarbeitung auf deinem Gerät. Es werden keine Bilder gesendet.',
  speedrunTitle: 'Speedrun',
  speedrunIntro: '5 Posen so schnell wie möglich. Alles bleibt auf deinem Gerät.',
  speedrunStart: 'Speedrun starten',
  speedrunAgain: 'Nochmal!',
  speedrunDone: (s, rank) =>
    rank === 1 ? `${s} s – neuer Rekord!` : rank ? `${s} s – Platz ${rank}!` : `${s} s`,
  speedrunLeaderboard: 'Deine Bestenliste',
  speedrunEmpty: 'Noch keine Zeiten.',
  share: 'Teilen',
  shareCopied: 'Kopiert!',
  shareFailed: 'Kopieren hat nicht geklappt.',
  shareText: (s) => `Grimix-Speedrun: ${s} s. Schaffst du das?`,
  seconds: (ms) => (ms / 1000).toFixed(1).replace('.', ','),
};

const en: Messages = {
  title: 'Are you human?',
  intro: 'Make a face or a gesture at the camera. The AI runs on your device only.',
  start: "I'm human",
  brandSub: 'On-device AI',
  inProgress: 'Verification in progress …',
  verified: 'Verified',
  retry: 'Try again',
  reset: 'Start over',
  alternative: 'No camera?',
  requestingCamera: 'Waiting for camera access …',
  loadingModel: 'Loading model …',
  loadingModelProgress: (p) => `Loading model … ${p}%`,
  stepOf: (c, t) => `Step ${c} of ${t}`,
  hold: 'Hold',
  stepDone: ['Detected'],
  verifying: 'Verifying …',
  success: ['Verified'],
  noDetection: 'No face or hand detected. Try more light or move closer.',
  failed: ['Verification failed. Please try again.'],
  expired: 'Challenge expired. Loading a new one.',
  errorGeneric: 'Something went wrong. Please try again.',
  errorNetwork: 'The server is not reachable. Please try again in a moment.',
  errorRateLimited: 'Too many attempts. Please wait a moment.',
  errorConfig: 'The captcha is misconfigured (api-url is missing).',
  errorModel: 'The model could not be loaded.',
  errorCamera: 'The camera is busy or unavailable.',
  mockTitle: 'Keyboard mode (no camera)',
  modelFace: 'Face',
  modelHand: 'Hand',
  mockHint: 'Hold a pose: keys 1–9, 0, - or Space for the current pose',
  fallbackUnsupported: 'This browser cannot use a camera here.',
  fallbackPermission: 'Camera access was denied. Please use the alternative.',
  fallbackNoCamera: 'No camera found.',
  fallbackUserChoice: 'Alternative selected.',
  validationMissing: 'Please solve the Grimix captcha first.',
  cameraLabel: 'Camera preview (mirrored)',
  privacyNote: 'Processed on your device. No images are sent.',
  speedrunTitle: 'Speedrun',
  speedrunIntro: '5 poses as fast as you can. Everything stays on your device.',
  speedrunStart: 'Start speedrun',
  speedrunAgain: 'Again!',
  speedrunDone: (s, rank) =>
    rank === 1 ? `${s} s – new record!` : rank ? `${s} s – rank ${rank}!` : `${s} s`,
  speedrunLeaderboard: 'Your leaderboard',
  speedrunEmpty: 'No times yet.',
  share: 'Share',
  shareCopied: 'Copied!',
  shareFailed: 'Copying failed.',
  shareText: (s) => `Grimix speedrun: ${s} s. Can you beat it?`,
  seconds: (ms) => (ms / 1000).toFixed(1),
};

export const MESSAGES: Readonly<Record<Lang, Messages>> = { de, en };

function isLang(value: string): value is Lang {
  return (SUPPORTED_LANGS as readonly string[]).includes(value);
}

/**
 * Resolves the UI language: the `lang` attribute if supported, otherwise the browser
 * language (`navigator.languages`), otherwise English.
 */
export function resolveLang(attr: string | null | undefined, languages?: readonly string[]): Lang {
  const candidates = [
    attr ?? '',
    ...(languages ??
      (typeof navigator === 'undefined'
        ? []
        : navigator.languages?.length
          ? navigator.languages
          : [navigator.language])),
  ];
  for (const candidate of candidates) {
    const base = candidate.toLowerCase().split('-')[0] ?? '';
    if (isLang(base)) return base;
  }
  return 'en';
}

export function poseLabel(id: ChallengeId, lang: Lang): string {
  return CHALLENGES[id].label[lang];
}

/** Picks one variant at random. */
export function pick(variants: readonly string[], random: () => number = Math.random): string {
  return variants[Math.floor(random() * variants.length)] ?? variants[0] ?? '';
}
