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
  start: 'Starten',
  retry: 'Nochmal versuchen',
  reset: 'Neu starten',
  alternative: 'Alternative nutzen',
  requestingCamera: 'Darf ich kurz deine Kamera benutzen?',
  loadingModel: 'Lade die KI …',
  loadingModelProgress: (p) => `Lade die KI … ${p} %`,
  stepOf: (c, t) => `Schritt ${c} von ${t}`,
  hold: 'Halten!',
  stepDone: ['Sauber!', 'Perfekt!', 'Weiter so!'],
  verifying: 'Kurz prüfen …',
  success: [
    'Eindeutig ein Mensch. Oder ein sehr talentierter Roboter.',
    'Mensch bestätigt. Die Roboter sind enttäuscht.',
    'Geschafft! Das war Grimassen-Weltklasse.',
  ],
  noDetection: 'Ich sehe dich nicht. Mehr Licht oder näher ran?',
  failed: [
    'Hmm, das sah eher nach Montagmorgen aus. Nochmal?',
    'Knapp daneben. Die KI hat kurz gezweifelt.',
    'Das war wohl nichts. Neue Runde, neues Glück!',
  ],
  expired: 'Die Zeit ist um, ich hole eine neue Aufgabe.',
  errorGeneric: 'Da ist etwas schiefgelaufen. Bitte versuch es nochmal.',
  errorNetwork: 'Der Server antwortet gerade nicht. Bitte versuch es gleich nochmal.',
  errorRateLimited: 'Kurz durchatmen: zu viele Versuche. Gleich geht es weiter.',
  errorConfig: 'Das Captcha ist falsch eingerichtet (api-url fehlt).',
  errorModel: 'Die KI ließ sich nicht laden.',
  errorCamera: 'Die Kamera ist gerade belegt oder streikt.',
  mockTitle: 'Mock-Modus (ohne Kamera)',
  modelFace: 'Gesicht',
  modelHand: 'Hand',
  mockHint: 'Pose halten: Tasten 1–9, 0, - oder Leertaste für die aktuelle Pose',
  fallbackUnsupported: 'Dein Browser kann hier keine Kamera nutzen.',
  fallbackPermission: 'Ohne Kamera geht es leider nicht. Kein Problem, nutz die Alternative.',
  fallbackNoCamera: 'Ich finde keine Kamera.',
  fallbackUserChoice: 'Alles klar, wir nehmen die Alternative.',
  validationMissing: 'Bitte löse zuerst das Grimix-Captcha.',
  cameraLabel: 'Kamera-Vorschau (gespiegelt)',
  privacyNote: 'Kein Bild verlässt dein Gerät.',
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
  start: 'Start',
  retry: 'Try again',
  reset: 'Start over',
  alternative: 'Use alternative',
  requestingCamera: 'Mind if I borrow your camera for a second?',
  loadingModel: 'Loading the AI …',
  loadingModelProgress: (p) => `Loading the AI … ${p}%`,
  stepOf: (c, t) => `Step ${c} of ${t}`,
  hold: 'Hold it!',
  stepDone: ['Nice!', 'Nailed it!', 'Keep going!'],
  verifying: 'Checking …',
  success: [
    'Definitely a human. Or a very talented robot.',
    'Human confirmed. The robots are disappointed.',
    'Done! World-class face skills.',
  ],
  noDetection: "I can't see you. More light or come a bit closer?",
  failed: [
    'Hmm, that looked more like Monday morning. Again?',
    'So close. The AI had a moment of doubt.',
    "That didn't work out. New round, new luck!",
  ],
  expired: "Time's up, fetching a new challenge.",
  errorGeneric: 'Something went wrong. Please try again.',
  errorNetwork: 'The server is not answering right now. Please try again in a moment.',
  errorRateLimited: 'Take a breath: too many attempts. Try again in a moment.',
  errorConfig: 'This captcha is misconfigured (api-url is missing).',
  errorModel: 'The AI could not be loaded.',
  errorCamera: 'The camera is busy or not cooperating.',
  mockTitle: 'Mock mode (no camera)',
  modelFace: 'Face',
  modelHand: 'Hand',
  mockHint: 'Hold a pose: keys 1–9, 0, - or Space for the current pose',
  fallbackUnsupported: "Your browser can't use a camera here.",
  fallbackPermission: 'No camera, no grimace. No worries, use the alternative.',
  fallbackNoCamera: "I can't find a camera.",
  fallbackUserChoice: "Alright, let's use the alternative.",
  validationMissing: 'Please solve the Grimix captcha first.',
  cameraLabel: 'Camera preview (mirrored)',
  privacyNote: 'No image ever leaves your device.',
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
