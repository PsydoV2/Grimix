/**
 * <grimix-captcha> – form-associated custom element with Shadow DOM.
 *
 * Flow (captcha mode): Start → camera + POST /challenge in parallel → load the one model the
 * challenge needs → sequencer per frame → POST /complete → token into the form → success.
 * Speedrun mode: 5 random poses of one model, local only, top 10 in localStorage.
 *
 * Nothing from `@grimix/vision` (and therefore MediaPipe) is imported statically: it is
 * loaded with a dynamic import after "Start" (see vision-lazy.ts).
 */
import {
  DEFAULT_HOLD_MS,
  DEFAULT_MIN_SOLVE_MS,
  modelForChallenge,
  type ChallengeId,
  type ChallengeModel,
  type ChallengeResponse,
  type ClientStats,
  type GrimixEventDetailMap,
  type GrimixFallbackReason,
  type Lang,
  type WidgetMode,
  type WidgetState,
} from '@grimix/shared';
import type { Connection, FrameSignals, SequencerState, StatsTracker } from '@grimix/vision';
import { ApiClient, ApiRequestError } from './api.js';
import {
  UnsupportedError,
  cameraSupported,
  createCameraDriver,
  type DriverFrame,
  type DriverSession,
  type GrimixDriver,
} from './driver.js';
import { MESSAGES, pick, poseLabel, resolveLang, type Messages } from './i18n.js';
import { setIcon, type IconName } from './icons.js';
import { createMockDriver, type MockDriver } from './mock-driver.js';
import { ValueBars, clearCanvas, drawLandmarks } from './overlay.js';
import {
  addToLeaderboard,
  copyText,
  pickSpeedrunSteps,
  readLeaderboard,
  type SpeedrunEntry,
} from './speedrun.js';
import { STYLES } from './styles.js';
import { loadVision, type VisionModule } from './vision-lazy.js';

export const TAG_NAME = 'grimix-captcha';

export type { GrimixSpeedrunDetail } from '@grimix/shared';

/** Kept as an alias of the shared map (speedrun and state events now live in the contract). */
export type GrimixCaptchaEventMap = GrimixEventDetailMap;

/**
 * Server default for `MIN_SOLVE_MS` is `DEFAULT_MIN_SOLVE_MS` (1500 ms). A 1-step challenge can be solved faster
 * than that, so the widget waits until this much time has passed since it received the
 * challenge before calling /complete (otherwise the server answers 422 too_fast).
 */
export const DEFAULT_MIN_COMPLETE_DELAY_MS = DEFAULT_MIN_SOLVE_MS + 100;
/** Shortest assumed challenge lifetime (guards against client clock skew). */
const MIN_CHALLENGE_TTL_MS = 10_000;
/** Give up auto-renewing after this many challenges in a row expired without a solve. */
const MAX_AUTO_RENEWALS = 5;
const STEP_DONE_FLASH_MS = 650;
const STATS_INTERVAL_MS = 250;

const ACTIVE_STATES: ReadonlySet<WidgetState> = new Set(['instruction', 'holding', 'step-done']);
const BUSY_STATES: ReadonlySet<WidgetState> = new Set([
  'requesting-camera',
  'loading-model',
  'instruction',
  'holding',
  'step-done',
  'verifying',
]);

const TEMPLATE = `
<div class="box" part="container" tabindex="-1">
  <div class="head" hidden><p class="title"></p><p class="sub"></p></div>
  <div class="bar">
    <button type="button" class="start" part="button"><span class="cb" aria-hidden="true"></span><span class="label"></span></button>
    <div class="status" hidden><span class="cb" aria-hidden="true"></span><span class="status-text"></span></div>
    <div class="brand" aria-hidden="true"><span class="logo"></span><span class="brand-text"><strong>Grimix</strong><small></small></span></div>
  </div>
  <div class="body">
    <div class="stage" part="stage" hidden>
      <video part="video" playsinline muted autoplay></video>
      <canvas class="overlay" hidden aria-hidden="true"></canvas>
      <div class="mock" hidden><span class="bot" aria-hidden="true"></span><strong class="mock-title"></strong><span class="mock-hint"></span></div>
      <div class="timer" hidden></div>
      <div class="hint" hidden></div>
    </div>
    <div class="task" hidden>
      <div class="ring" aria-hidden="true"><span class="icon"></span></div>
      <div class="text"><p class="message" part="message"></p><p class="detail"></p></div>
    </div>
    <div class="progress" hidden><span></span></div>
    <div class="bars" hidden></div>
    <div class="leaderboard" hidden><p class="board-title"></p><ol class="board"></ol></div>
  </div>
  <div class="live" aria-live="polite" role="status"></div>
  <div class="foot">
    <p class="note"></p>
    <button type="button" class="secondary share" hidden></button>
    <button type="button" class="link alt" part="alt-button"></button>
  </div>
</div>`;

type Refs = {
  box: HTMLElement;
  head: HTMLElement;
  title: HTMLElement;
  startLabel: HTMLElement;
  status: HTMLElement;
  statusText: HTMLElement;
  brandSub: HTMLElement;
  body: HTMLElement;
  sub: HTMLElement;
  stage: HTMLElement;
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  mock: HTMLElement;
  mockTitle: HTMLElement;
  mockHint: HTMLElement;
  timer: HTMLElement;
  hint: HTMLElement;
  task: HTMLElement;
  ring: HTMLElement;
  icon: HTMLElement;
  message: HTMLElement;
  detail: HTMLElement;
  live: HTMLElement;
  progress: HTMLElement;
  progressBar: HTMLElement;
  bars: HTMLElement;
  start: HTMLButtonElement;
  share: HTMLButtonElement;
  alt: HTMLButtonElement;
  leaderboard: HTMLElement;
  boardTitle: HTMLElement;
  board: HTMLOListElement;
  note: HTMLElement;
};

/** Text shown for the current error/fallback/success state. */
interface Notice {
  message: string;
  detail?: string;
}

// SSR safety: importing the module on the server must not crash.
const Base: typeof HTMLElement =
  typeof HTMLElement === 'undefined' ? (class {} as unknown as typeof HTMLElement) : HTMLElement;

export class GrimixCaptcha extends Base {
  static formAssociated = true;

  static get observedAttributes(): string[] {
    return ['api-url', 'name', 'lang', 'debug', 'mode', 'assets-base', 'driver'];
  }

  /**
   * Waits this long after receiving a challenge before calling /complete. Set it to the
   * server's `MIN_SOLVE_MS` + a little if you changed that (0 in tests).
   */
  minCompleteDelayMs = DEFAULT_MIN_COMPLETE_DELAY_MS;

  private readonly internals: ElementInternals | null;
  private readonly refs: Refs;
  private readonly bars: ValueBars;
  private hiddenInput: HTMLInputElement | null = null;
  private formForFallback: HTMLFormElement | null = null;

  private explicitDriver: GrimixDriver | null = null;
  private ownedMock: MockDriver | null = null;
  private activeDriver: GrimixDriver | null = null;
  private session: DriverSession | null = null;
  private sessionModel: ChallengeModel | null = null;
  private vision: VisionModule | null = null;
  private connections: readonly Connection[] = [];

  private _state: WidgetState = 'idle';
  private runId = 0;
  private abort: AbortController | null = null;
  private challenge: ChallengeResponse | null = null;
  private challengeReceivedAt = 0;
  private challengeReceivedAtReal = 0;
  private renewals = 0;
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;
  private seq: SequencerState | null = null;
  private stats: StatsTracker | null = null;
  private lastStatsAt = -Infinity;
  private stepDoneUntil = -Infinity;
  private stepDoneText = '';
  private speedrunStartedAt: number | null = null;
  private loadProgress: number | null = null;
  private notice: Notice | null = null;
  private lastSpeedrun: { entry: SpeedrunEntry; rank: number | null } | null = null;
  private _token: string | null = null;
  private lastLive = '';

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<style>${STYLES}</style>${TEMPLATE}`;
    const $ = <T extends Element = HTMLElement>(selector: string) =>
      shadow.querySelector(selector) as T;
    this.refs = {
      box: $('.box'),
      head: $('.head'),
      title: $('.title'),
      startLabel: $('.start .label'),
      status: $('.status'),
      statusText: $('.status-text'),
      brandSub: $('.brand small'),
      body: $('.body'),
      sub: $('.sub'),
      stage: $('.stage'),
      video: $<HTMLVideoElement>('video'),
      canvas: $<HTMLCanvasElement>('canvas'),
      mock: $('.mock'),
      mockTitle: $('.mock-title'),
      mockHint: $('.mock-hint'),
      timer: $('.timer'),
      hint: $('.hint'),
      task: $('.task'),
      ring: $('.ring'),
      icon: $('.icon'),
      message: $('.message'),
      detail: $('.detail'),
      live: $('.live'),
      progress: $('.progress'),
      progressBar: $('.progress > span'),
      bars: $('.bars'),
      start: $<HTMLButtonElement>('.start'),
      share: $<HTMLButtonElement>('.share'),
      alt: $<HTMLButtonElement>('.alt'),
      leaderboard: $('.leaderboard'),
      boardTitle: $('.board-title'),
      board: $<HTMLOListElement>('.board'),
      note: $('.note'),
    };
    setIcon($('.logo'), 'logo');
    setIcon($('.bot'), 'keyboard');
    this.bars = new ValueBars(this.refs.bars);
    this.internals = tryAttachInternals(this);
    this.refs.start.addEventListener('click', () => void this.start());
    this.refs.alt.addEventListener('click', () => this.useAlternative());
    this.refs.share.addEventListener('click', () => void this.share());
  }

  // ---------- Public API ----------

  /** Current widget state. */
  get state(): WidgetState {
    return this._state;
  }

  /** The token after a successful solve, otherwise null. Also the form value. */
  get token(): string | null {
    return this._token;
  }

  get value(): string {
    return this._token ?? '';
  }

  get apiUrl(): string {
    return this.getAttribute('api-url') ?? '';
  }
  set apiUrl(value: string) {
    this.setAttribute('api-url', value);
  }

  get name(): string {
    return this.getAttribute('name') || 'grimix-token';
  }
  set name(value: string) {
    this.setAttribute('name', value);
  }

  get mode(): WidgetMode {
    return this.getAttribute('mode') === 'speedrun' ? 'speedrun' : 'captcha';
  }
  set mode(value: WidgetMode) {
    this.setAttribute('mode', value);
  }

  get debug(): boolean {
    return this.hasAttribute('debug');
  }
  set debug(value: boolean) {
    this.toggleAttribute('debug', value);
  }

  get assetsBase(): string {
    return this.getAttribute('assets-base') || '/';
  }
  set assetsBase(value: string) {
    this.setAttribute('assets-base', value);
  }

  /** Resolved UI language (`lang` attribute, else browser language, else `en`). */
  get uiLang(): Lang {
    return resolveLang(this.getAttribute('lang'));
  }

  /**
   * The frame source. Default: camera + MediaPipe. Set a driver from `createMockDriver()`
   * (or the attribute `driver="mock"`) to run without a camera.
   */
  get driver(): GrimixDriver | null {
    return this.explicitDriver ?? this.ownedMock;
  }
  set driver(value: GrimixDriver | null) {
    if (value === this.explicitDriver) return;
    if (BUSY_STATES.has(this._state)) this.reset();
    this.explicitDriver = value;
  }

  get form(): HTMLFormElement | null {
    return this.internals?.form ?? this.closest('form');
  }
  get validity(): ValidityState | undefined {
    return this.internals?.validity;
  }
  get validationMessage(): string {
    return this.internals?.validationMessage ?? (this.needsToken() ? this.t.validationMissing : '');
  }
  get willValidate(): boolean {
    return this.internals?.willValidate ?? true;
  }
  checkValidity(): boolean {
    return this.internals ? this.internals.checkValidity() : !this.needsToken();
  }
  reportValidity(): boolean {
    if (this.internals) return this.internals.reportValidity();
    if (this.needsToken()) {
      this.refs.box.focus();
      return false;
    }
    return true;
  }

  /** Starts the camera and the challenge (same as clicking "Start"). */
  async start(): Promise<void> {
    if (BUSY_STATES.has(this._state)) return;
    this.cleanup();
    this._token = null;
    this.notice = null;
    this.renewals = 0;
    this.syncForm();
    const runId = ++this.runId;
    const abort = new AbortController();
    this.abort = abort;
    const speedrun = this.mode === 'speedrun';

    if (!speedrun && !this.apiUrl) {
      this.fail('config', 'Attribute api-url is required.', this.t.errorConfig);
      return;
    }
    const driver = this.resolveDriver();
    this.activeDriver = driver;
    if (driver.usesCamera && !cameraSupported()) {
      this.fallback('unsupported');
      return;
    }

    this.setState('requesting-camera');
    // Start loading the vision chunk right away (no MediaPipe yet, that comes with the model).
    const visionPromise = loadVision();
    visionPromise.catch(() => undefined);
    const challengePromise = speedrun ? null : this.fetchChallenge(abort.signal);
    challengePromise?.catch(() => undefined);

    try {
      await driver.acquire(this.refs.video, abort.signal);
    } catch (error) {
      if (runId !== this.runId) return;
      this.handleCameraError(error);
      return;
    }
    if (runId !== this.runId) return;

    let challenge: ChallengeResponse | null = null;
    if (challengePromise) {
      try {
        challenge = await challengePromise;
      } catch (error) {
        if (runId !== this.runId) return;
        this.handleApiError(error);
        return;
      }
      if (runId !== this.runId) return;
    }

    try {
      this.vision = await visionPromise;
    } catch {
      if (runId !== this.runId) return;
      this.fail('model_load', 'Failed to load @grimix/vision.', this.t.errorModel);
      return;
    }
    if (runId !== this.runId) return;

    if (challenge) {
      await this.runChallenge(runId, challenge);
    } else {
      const steps = pickSpeedrunSteps();
      await this.runSteps(runId, steps, DEFAULT_HOLD_MS);
    }
  }

  /** Stops everything, clears the token and returns to the start screen. */
  reset(): void {
    this.runId++;
    this.cleanup();
    this._token = null;
    this.notice = null;
    this.syncForm();
    this.setState('idle');
  }

  // ---------- Lifecycle ----------

  connectedCallback(): void {
    this.attachFallbackForm();
    this.syncForm();
    this.render();
  }

  disconnectedCallback(): void {
    this.detachFallbackForm();
    if (this._state !== 'success') {
      this.runId++;
      this.cleanup();
      if (this._state !== 'idle') this.setState('idle');
    } else {
      this.cleanup();
    }
    this.ownedMock?.dispose();
    this.ownedMock = null;
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue) return;
    switch (name) {
      case 'name':
        this.syncForm();
        break;
      case 'mode':
        this.reset();
        break;
      case 'driver':
        if (BUSY_STATES.has(this._state)) this.reset();
        this.ownedMock?.dispose();
        this.ownedMock = null;
        this.render();
        break;
      case 'debug':
        if (!this.debug) clearCanvas(this.refs.canvas);
        else this.ensureConnections();
        this.render();
        break;
      default:
        this.syncForm();
        this.render();
    }
  }

  formResetCallback(): void {
    this.reset();
  }

  formDisabledCallback(disabled: boolean): void {
    this.refs.start.disabled = disabled;
    this.refs.alt.disabled = disabled;
  }

  // ---------- Flow ----------

  private get t(): Messages {
    return MESSAGES[this.uiLang];
  }

  private resolveDriver(): GrimixDriver {
    if (this.explicitDriver) return this.explicitDriver;
    if (this.getAttribute('driver') === 'mock') {
      this.ownedMock ??= createMockDriver();
      return this.ownedMock;
    }
    return createCameraDriver();
  }

  private api(signal?: AbortSignal): ApiClient {
    return new ApiClient({
      apiUrl: this.apiUrl,
      ...(signal ? { signal } : {}),
      onRequest: (detail) => this.emit('grimix-request', detail),
    });
  }

  private async fetchChallenge(signal: AbortSignal): Promise<ChallengeResponse> {
    const challenge = await this.api(signal).challenge();
    this.challengeReceivedAt = (this.activeDriver ?? this.resolveDriver()).now();
    this.challengeReceivedAtReal = performance.now();
    return challenge;
  }

  /** Makes sure the challenge's model is loaded, then starts its sequence. */
  private async runChallenge(runId: number, challenge: ChallengeResponse): Promise<void> {
    this.challenge = challenge;
    this.armExpiryTimer(runId, challenge);
    await this.runSteps(runId, challenge.steps, challenge.holdMs);
  }

  private async runSteps(runId: number, steps: ChallengeId[], holdMs: number): Promise<void> {
    const driver = this.activeDriver;
    const vision = this.vision;
    const first = steps[0];
    if (!driver || !vision || !first) return;
    const model = modelForChallenge(first);

    if (!this.session || this.sessionModel !== model) {
      this.session?.close();
      this.session = null;
      this.sessionModel = null;
      this.loadProgress = null;
      this.setState('loading-model');
      let session: DriverSession;
      try {
        session = await driver.load({
          model,
          assetsBase: this.assetsBase,
          signal: this.abort?.signal ?? new AbortController().signal,
          onProgress: ({ loadedBytes, totalBytes }) => {
            if (runId !== this.runId) return;
            this.loadProgress = totalBytes ? Math.min(1, loadedBytes / totalBytes) : null;
            this.renderProgress();
          },
        });
      } catch (error) {
        if (runId !== this.runId) return;
        this.fail('model_load', errorMessage(error), this.t.errorModel);
        return;
      }
      if (runId !== this.runId) {
        session.close();
        return;
      }
      this.session = session;
      this.sessionModel = model;
      this.stats = new vision.StatsTracker(session.delegate, session.modelBytes);
      this.lastStatsAt = -Infinity;
      this.connections = [];
      this.ensureConnections();
      session.start((frame) => {
        if (runId === this.runId) this.onFrame(runId, frame);
      });
    }

    const now = driver.now();
    const startedAt = this.mode === 'speedrun' ? now : this.challengeReceivedAt;
    this.seq = vision.createSequence(steps, startedAt, { holdMs });
    this.speedrunStartedAt = this.mode === 'speedrun' ? now : null;
    this.stepDoneUntil = -Infinity;
    this.bars.setPose(first, vision.DEFAULT_THRESHOLDS);
    driver.setTarget?.(first);
    this.setState('instruction');
  }

  private onFrame(runId: number, frame: DriverFrame): void {
    const vision = this.vision;
    if (!vision) return;
    const { signals, timestampMs: ts, inferenceMs } = frame;
    if (this.stats) {
      this.stats.recordFrame(ts, inferenceMs);
      if (ts - this.lastStatsAt >= STATS_INTERVAL_MS && this.sessionModel) {
        this.lastStatsAt = ts;
        const s = this.stats.snapshot(ts);
        this.emit('grimix-stats', {
          model: this.sessionModel,
          fps: s.fps,
          inferenceMs: s.inferenceMs,
          delegate: s.delegate,
          modelBytes: s.modelBytes,
          videoBytesSent: 0,
        });
      }
    }

    const seq = this.seq;
    if (this.debug) this.drawDebug(signals, seq);
    if (!seq || seq.done || !ACTIVE_STATES.has(this._state)) return;

    const next = vision.step(seq, signals, ts);
    this.seq = next;
    if (next.currentIndex !== seq.currentIndex) {
      this.renewals = 0;
      const target = vision.currentStep(next);
      this.activeDriver?.setTarget?.(target);
      this.bars.setPose(target, vision.DEFAULT_THRESHOLDS);
      if (!next.done) {
        this.stepDoneUntil = ts + STEP_DONE_FLASH_MS;
        this.stepDoneText = pick(this.t.stepDone);
      }
    }
    if (next.done) {
      if (this.mode === 'speedrun') this.finishSpeedrun(next, ts);
      else void this.finishCaptcha(runId, next);
      return;
    }
    const state: WidgetState =
      ts < this.stepDoneUntil ? 'step-done' : next.stepProgress > 0 ? 'holding' : 'instruction';
    if (state !== this._state) this.setState(state);
    else this.renderFrame();
  }

  private async finishCaptcha(runId: number, seq: SequencerState): Promise<void> {
    const challenge = this.challenge;
    if (!challenge) return;
    this.clearExpiryTimer();
    this.setState('verifying');
    const wait = this.minCompleteDelayMs - (performance.now() - this.challengeReceivedAtReal);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (runId !== this.runId) return;

    const snapshot = this.stats?.snapshot();
    const clientStats: ClientStats | undefined = snapshot && {
      fps: round1(clamp(snapshot.fps, 0, 1000)),
      inferenceMs: round1(clamp(snapshot.inferenceMs, 0, 60_000)),
      delegate: snapshot.delegate,
    };
    const steps = seq.completed.map((s) => ({ ...s }));
    try {
      const result = await this.api(this.abort?.signal).complete({
        challengeId: challenge.challengeId,
        steps,
        ...(clientStats ? { clientStats } : {}),
      });
      if (runId !== this.runId) return;
      this._token = result.token;
      this.cleanup();
      this.notice = { message: pick(this.t.success) };
      this.syncForm();
      this.setState('success');
      this.emit('grimix-verified', {
        token: result.token,
        steps: steps.map((s) => s.id),
        durationMs: steps.at(-1)?.completedAtMs ?? 0,
      });
    } catch (error) {
      if (runId !== this.runId) return;
      if (
        error instanceof ApiRequestError &&
        (error.status === 404 || error.status === 409) &&
        this.renewals < MAX_AUTO_RENEWALS
      ) {
        // Expired / unknown / already used: just get a fresh challenge.
        await this.renewChallenge(runId);
        return;
      }
      this.handleApiError(error);
    }
  }

  /** Fetches a new challenge (after expiry) and continues with the same camera. */
  private async renewChallenge(runId: number): Promise<void> {
    this.renewals++;
    this.clearExpiryTimer();
    this.seq = null;
    this.notice = { message: this.t.expired };
    this.setState('loading-model');
    let challenge: ChallengeResponse;
    try {
      challenge = await this.fetchChallenge(this.abort?.signal ?? new AbortController().signal);
    } catch (error) {
      if (runId !== this.runId) return;
      this.handleApiError(error);
      return;
    }
    if (runId !== this.runId) return;
    this.notice = null;
    await this.runChallenge(runId, challenge);
  }

  private armExpiryTimer(runId: number, challenge: ChallengeResponse): void {
    this.clearExpiryTimer();
    const ttl = Math.max(MIN_CHALLENGE_TTL_MS, Date.parse(challenge.expiresAt) - Date.now());
    this.expiryTimer = setTimeout(() => {
      this.expiryTimer = null;
      if (runId !== this.runId || !ACTIVE_STATES.has(this._state)) return;
      if (this.renewals >= MAX_AUTO_RENEWALS) {
        this.fail('expired', 'Challenge expired too often.', this.t.expired);
        return;
      }
      void this.renewChallenge(runId);
    }, ttl);
  }

  private clearExpiryTimer(): void {
    if (this.expiryTimer !== null) clearTimeout(this.expiryTimer);
    this.expiryTimer = null;
  }

  /** Loads the mesh/skeleton edges for the debug overlay (camera + debug only). */
  private ensureConnections(): void {
    const model = this.sessionModel;
    const vision = this.vision;
    if (!this.debug || !model || !vision || !this.activeDriver?.usesCamera) return;
    if (this.connections.length > 0) return;
    const runId = this.runId;
    vision
      .loadConnections(model)
      .then((connections) => {
        if (runId === this.runId && model === this.sessionModel) this.connections = connections;
      })
      .catch(() => undefined);
  }

  private finishSpeedrun(seq: SequencerState, ts: number): void {
    const timeMs = Math.round(ts - (this.speedrunStartedAt ?? seq.startedAtMs));
    const entry: SpeedrunEntry = {
      timeMs,
      model: this.sessionModel ?? 'face',
      at: new Date().toISOString(),
    };
    const { rank } = addToLeaderboard(entry);
    this.lastSpeedrun = { entry, rank };
    this.cleanup();
    const seconds = this.t.seconds(timeMs);
    this.notice = { message: this.t.speedrunDone(seconds, rank) };
    this.setState('success');
    this.emit('grimix-speedrun', { timeMs, steps: [...seq.steps], rank });
  }

  private async share(): Promise<void> {
    const run = this.lastSpeedrun;
    if (!run) return;
    const ok = await copyText(this.t.shareText(this.t.seconds(run.entry.timeMs)));
    this.refs.share.textContent = ok ? this.t.shareCopied : this.t.shareFailed;
    setTimeout(() => {
      this.refs.share.textContent = this.t.share;
    }, 2000);
  }

  /** Same as the "Use alternative" button: stops everything and fires `grimix-fallback` with `user-choice`. */
  useAlternative(): void {
    this.fallback('user-choice');
  }

  private fallback(reason: GrimixFallbackReason): void {
    this.runId++;
    this.cleanup();
    // The alternative replaces this captcha: a token from an earlier solve must not stay in the form.
    this._token = null;
    this.syncForm();
    const t = this.t;
    const message = {
      unsupported: t.fallbackUnsupported,
      'permission-denied': t.fallbackPermission,
      'no-camera': t.fallbackNoCamera,
      'user-choice': t.fallbackUserChoice,
    }[reason];
    this.notice = { message };
    this.setState('fallback');
    this.emit('grimix-fallback', { reason });
  }

  /** Error state with retry button + `grimix-error`. */
  private fail(code: string, technical: string, message: string): void {
    this.runId++;
    this.cleanup();
    this.notice = { message };
    this.setState('error');
    this.emit('grimix-error', { code, message: technical });
  }

  private handleCameraError(error: unknown): void {
    if (error instanceof UnsupportedError) return this.fallback('unsupported');
    const name = (error as { name?: unknown } | null)?.name;
    switch (name) {
      case 'AbortError':
        return;
      case 'NotAllowedError':
      case 'PermissionDeniedError':
      case 'SecurityError':
        return this.fallback('permission-denied');
      case 'NotFoundError':
      case 'DevicesNotFoundError':
      case 'OverconstrainedError':
        return this.fallback('no-camera');
      default:
        this.fail('camera', errorMessage(error), this.t.errorCamera);
    }
  }

  private handleApiError(error: unknown): void {
    if ((error as { name?: unknown } | null)?.name === 'AbortError') return;
    const t = this.t;
    if (error instanceof ApiRequestError) {
      if (error.status === 422) {
        this.fail(error.code, error.message, pick(t.failed));
      } else if (error.status === 429) {
        this.fail(error.code, error.message, t.errorRateLimited);
      } else if (error.status === 0 && error.code === 'network') {
        this.fail('network', error.message, t.errorNetwork);
      } else if (error.status === 404 || error.status === 409) {
        this.fail(error.code, error.message, t.expired);
      } else {
        this.fail(error.code, error.message, t.errorGeneric);
      }
      return;
    }
    this.fail('internal', errorMessage(error), t.errorGeneric);
  }

  /** Stops frames, model, camera and timers. Keeps token and state. */
  private cleanup(): void {
    this.abort?.abort();
    this.abort = null;
    this.clearExpiryTimer();
    this.session?.close();
    this.session = null;
    this.sessionModel = null;
    this.activeDriver?.setTarget?.(null);
    this.activeDriver?.release();
    this.activeDriver = null;
    this.seq = null;
    this.stats = null;
    this.connections = [];
    this.bars.setPose(null, null);
    clearCanvas(this.refs.canvas);
  }

  // ---------- Form ----------

  private needsToken(): boolean {
    return this.mode !== 'speedrun' && !this._token;
  }

  private syncForm(): void {
    const needsToken = this.needsToken();
    if (this.internals) {
      // A FormData value is submitted under our own name, so the `name` attribute is optional
      // (browsers only read the content attribute for plain string values).
      let value: FormData | null = null;
      if (this._token) {
        value = new FormData();
        value.append(this.name, this._token);
      }
      this.internals.setFormValue(value, this._token);
      if (needsToken) {
        this.internals.setValidity({ customError: true }, this.t.validationMissing, this.refs.box);
      } else {
        this.internals.setValidity({});
      }
      return;
    }
    // Fallback without ElementInternals: hidden input in the light DOM.
    if (!this.hiddenInput) {
      this.hiddenInput = document.createElement('input');
      this.hiddenInput.type = 'hidden';
      this.append(this.hiddenInput);
    }
    this.hiddenInput.name = this.name;
    this.hiddenInput.value = this._token ?? '';
  }

  private readonly onFallbackSubmit = (event: Event): void => {
    if (event.target !== this.formForFallback || !this.needsToken()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.refs.box.focus();
    this.notice ??= { message: this.t.validationMissing };
    this.render();
  };

  private readonly onFallbackReset = (event: Event): void => {
    if (event.target === this.formForFallback) this.reset();
  };

  private attachFallbackForm(): void {
    if (this.internals) return;
    this.formForFallback = this.closest('form');
    // Capture on the document runs before the page's own submit handlers.
    this.ownerDocument.addEventListener('submit', this.onFallbackSubmit, true);
    this.ownerDocument.addEventListener('reset', this.onFallbackReset, true);
  }

  private detachFallbackForm(): void {
    this.ownerDocument.removeEventListener('submit', this.onFallbackSubmit, true);
    this.ownerDocument.removeEventListener('reset', this.onFallbackReset, true);
    this.formForFallback = null;
  }

  // ---------- Rendering ----------

  private setState(state: WidgetState): void {
    const changed = state !== this._state;
    this._state = state;
    this.render();
    if (changed) this.emit('grimix-state', { state });
  }

  private emit<K extends keyof GrimixCaptchaEventMap>(
    type: K,
    detail: GrimixCaptchaEventMap[K],
  ): void {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }

  private drawDebug(signals: FrameSignals | null, seq: SequencerState | null): void {
    const vision = this.vision;
    if (!vision) return;
    if (this.activeDriver?.usesCamera) {
      drawLandmarks(this.refs.canvas, this.refs.video, signals, this.connections);
    }
    const target = seq ? vision.currentStep(seq) : null;
    const evaluation = target
      ? vision.evaluatePose(target, signals, seq?.config.thresholds ?? vision.DEFAULT_THRESHOLDS)
      : null;
    this.bars.update(signals, evaluation);
  }

  private renderProgress(): void {
    const { progress, progressBar } = this.refs;
    const p = this.loadProgress;
    progress.classList.toggle('indeterminate', p === null);
    progressBar.style.width = p === null ? '' : `${Math.round(p * 100)}%`;
    if (this._state === 'loading-model' && !this.notice) {
      this.setText(
        this.refs.message,
        p === null ? this.t.loadingModel : this.t.loadingModelProgress(Math.round(p * 100)),
      );
    }
  }

  /** Per-frame updates: ring, hint, timer. */
  private renderFrame(): void {
    const seq = this.seq;
    const r = this.refs;
    const p = this._state === 'step-done' ? 1 : (seq?.stepProgress ?? 0);
    r.ring.style.setProperty('--p', p.toFixed(3));
    const noDetection = seq?.noDetection === true && ACTIVE_STATES.has(this._state);
    r.hint.hidden = !noDetection;
    if (noDetection) this.setText(r.hint, this.t.noDetection);
    this.announce(noDetection ? this.t.noDetection : null);
    if (this.speedrunStartedAt !== null && seq && this.activeDriver) {
      r.timer.hidden = false;
      r.timer.textContent = `${this.t.seconds(this.activeDriver.now() - this.speedrunStartedAt)} s`;
    }
  }

  private render(): void {
    const r = this.refs;
    if (!r) return;
    const t = this.t;
    const state = this._state;
    const speedrun = this.mode === 'speedrun';
    const seq = this.seq;
    const target = seq && this.vision ? this.vision.currentStep(seq) : null;
    const lang = this.uiLang;

    r.box.className = `box state-${state}`;
    r.box.dataset.state = state;
    this.setText(r.title, speedrun ? t.speedrunTitle : t.title);
    this.setText(r.sub, speedrun ? t.speedrunIntro : t.intro);
    this.setText(r.note, t.privacyNote);
    this.setText(r.brandSub, t.brandSub);
    r.head.hidden = !speedrun;
    r.video.setAttribute('aria-label', t.cameraLabel);

    const running = BUSY_STATES.has(state);
    const usesCamera = this.activeDriver?.usesCamera ?? !this.isMockConfigured();
    r.stage.hidden = !running;
    r.video.hidden = !usesCamera;
    r.mock.hidden = usesCamera;
    this.setText(r.mockTitle, t.mockTitle);
    this.setText(r.mockHint, t.mockHint);
    r.canvas.hidden = !this.debug || !usesCamera;
    r.bars.hidden = !this.debug || !ACTIVE_STATES.has(state);
    r.timer.hidden = !(speedrun && ACTIVE_STATES.has(state));

    // Task line: icon/ring + message + detail.
    let message = '';
    let detail = '';
    let icon: IconName | null = null;
    if (ACTIVE_STATES.has(state) && target && seq) {
      icon = modelForChallenge(target);
      message = state === 'step-done' ? this.stepDoneText : poseLabel(target, lang);
      detail =
        state === 'holding'
          ? `${t.hold} · ${t.stepOf(seq.currentIndex + 1, seq.steps.length)}`
          : t.stepOf(seq.currentIndex + 1, seq.steps.length);
      if (state === 'step-done') {
        icon = 'check';
        detail = `${poseLabel(target, lang)} · ${t.stepOf(seq.currentIndex + 1, seq.steps.length)}`;
      }
    } else {
      switch (state) {
        case 'idle':
          message = this.notice?.message ?? '';
          break;
        case 'requesting-camera':
          icon = 'camera';
          message = t.requestingCamera;
          break;
        case 'loading-model':
          icon = 'model';
          message =
            this.notice?.message ??
            (this.loadProgress === null
              ? t.loadingModel
              : t.loadingModelProgress(Math.round(this.loadProgress * 100)));
          break;
        case 'verifying':
          icon = 'verify';
          message = t.verifying;
          break;
        case 'success':
          icon = speedrun ? 'flag' : 'check';
          message = this.notice?.message ?? '';
          break;
        case 'error':
          icon = 'alert';
          message = this.notice?.message ?? t.errorGeneric;
          break;
        case 'fallback':
          icon = 'fallback';
          message = this.notice?.message ?? '';
          break;
      }
    }
    // In captcha mode success is shown compactly in the bar (check + "Verified").
    r.task.hidden = !message || (state === 'success' && !speedrun);
    setIcon(r.icon, icon);
    r.ring.hidden = !icon;
    r.ring.classList.toggle('done', state === 'step-done' || state === 'success');
    this.setText(r.message, message);
    this.setText(r.detail, detail);
    if (!ACTIVE_STATES.has(state)) r.ring.style.setProperty('--p', '0');
    this.announce(message ? (detail ? `${message}. ${detail}` : message) : null);

    r.progress.hidden = !(
      state === 'requesting-camera' ||
      state === 'loading-model' ||
      state === 'verifying'
    );
    if (state === 'loading-model') this.renderProgress();
    else {
      r.progress.classList.add('indeterminate');
      r.progressBar.style.width = '';
    }

    // Buttons.
    r.start.hidden = running || (state === 'success' && !speedrun);
    this.setText(
      r.startLabel,
      state === 'idle'
        ? speedrun
          ? t.speedrunStart
          : t.start
        : state === 'success'
          ? t.speedrunAgain
          : t.retry,
    );
    // Where the start button was, the bar shows a spinner (busy) or a check (verified).
    r.status.hidden = !r.start.hidden;
    r.status.classList.toggle('ok', state === 'success');
    this.setText(
      r.statusText,
      state === 'success' ? t.verified : state === 'verifying' ? t.verifying : t.inProgress,
    );
    r.share.hidden = !(speedrun && state === 'success' && this.lastSpeedrun);
    if (!r.share.hidden) this.setText(r.share, t.share);
    this.setText(r.alt, t.alternative);
    r.alt.hidden = state === 'success' && !speedrun;

    // Speedrun leaderboard.
    r.leaderboard.hidden = !speedrun || running;
    if (!r.leaderboard.hidden) this.renderLeaderboard();

    if (ACTIVE_STATES.has(state)) this.renderFrame();
    else r.hint.hidden = true;

    r.body.hidden =
      r.stage.hidden && r.task.hidden && r.progress.hidden && r.bars.hidden && r.leaderboard.hidden;
  }

  private renderLeaderboard(): void {
    const t = this.t;
    this.setText(this.refs.boardTitle, t.speedrunLeaderboard);
    const entries = readLeaderboard();
    const latest = this.lastSpeedrun?.entry;
    if (entries.length === 0) {
      const li = document.createElement('li');
      li.textContent = t.speedrunEmpty;
      this.refs.board.replaceChildren(li);
      return;
    }
    this.refs.board.replaceChildren(
      ...entries.map((e) => {
        const li = document.createElement('li');
        li.textContent = `${t.seconds(e.timeMs)} s · ${e.model === 'face' ? t.modelFace : t.modelHand}`;
        if (latest && e.at === latest.at && e.timeMs === latest.timeMs) li.className = 'new';
        return li;
      }),
    );
  }

  private isMockConfigured(): boolean {
    if (this.explicitDriver) return !this.explicitDriver.usesCamera;
    return this.getAttribute('driver') === 'mock';
  }

  private setText(el: HTMLElement, text: string): void {
    if (el.textContent !== text) el.textContent = text;
  }

  /** Updates the polite live region only when the text actually changes. */
  private announce(text: string | null): void {
    if (text === null || text === this.lastLive) return;
    this.lastLive = text;
    this.refs.live.textContent = text;
  }
}

function tryAttachInternals(el: HTMLElement): ElementInternals | null {
  try {
    return typeof el.attachInternals === 'function' ? el.attachInternals() : null;
  } catch {
    return null;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

declare global {
  interface HTMLElementTagNameMap {
    'grimix-captcha': GrimixCaptcha;
  }
  interface HTMLElementEventMap {
    'grimix-verified': CustomEvent<GrimixCaptchaEventMap['grimix-verified']>;
    'grimix-error': CustomEvent<GrimixCaptchaEventMap['grimix-error']>;
    'grimix-fallback': CustomEvent<GrimixCaptchaEventMap['grimix-fallback']>;
    'grimix-stats': CustomEvent<GrimixCaptchaEventMap['grimix-stats']>;
    'grimix-request': CustomEvent<GrimixCaptchaEventMap['grimix-request']>;
    'grimix-speedrun': CustomEvent<GrimixCaptchaEventMap['grimix-speedrun']>;
    'grimix-state': CustomEvent<GrimixCaptchaEventMap['grimix-state']>;
  }
}
