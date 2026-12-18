import { vi } from 'vitest';
import request from 'supertest';
import type { WidgetState } from '@grimix/shared';
import {
  closeDeps,
  createApp,
  createDefaultDeps,
  loadConfig,
  type Clock,
  type AppDeps,
} from '@grimix/server';
import '../src/index.js';
import type { GrimixCaptcha } from '../src/grimix-captcha.js';
import type { GrimixDriver } from '../src/driver.js';

export const SECRET = 'widget-test-secret-0123456789-abcdefgh';
export const API_URL = 'http://grimix.test/api';

/** A server clock that only moves when the test says so. */
export class ManualClock implements Clock {
  constructor(private ms = Date.UTC(2026, 0, 1, 12, 0, 0)) {}
  now(): number {
    return this.ms;
  }
  advance(ms: number): void {
    this.ms += ms;
  }
}

export interface TestServer {
  /** `fetch` replacement that routes requests into the in-process Express app. */
  fetch: ReturnType<typeof vi.fn<typeof fetch>>;
  clock: ManualClock;
  deps: AppDeps;
  verify(token: string): Promise<{ success: boolean; reason?: string; steps?: string[] }>;
  /** Paths requested so far, e.g. `['/api/challenge', '/api/complete']`. */
  paths(): string[];
  close(): Promise<void>;
}

/** The real @grimix/server app, in-process (via supertest), with a manual clock. */
export function createTestServer(
  env: Record<string, string> = {},
  random?: (maxExclusive: number) => number,
): TestServer {
  const config = loadConfig({
    GRIMIX_SECRET: SECRET,
    CORS_ORIGIN: 'http://localhost:5174',
    MIN_SOLVE_MS: '0',
    RATE_LIMIT_PER_MINUTE: '1000',
    ...env,
  });
  const clock = new ManualClock();
  const deps: AppDeps = {
    ...createDefaultDeps(clock),
    logger: { info: () => undefined, error: () => undefined },
    ...(random ? { random } : {}),
  };
  const app = createApp(config, deps);
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    const res = await request(app)
      .post(url.pathname)
      .set('Content-Type', 'application/json')
      .send(String(init?.body ?? ''));
    return new Response(res.text, {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  return {
    fetch: fetchImpl,
    clock,
    deps,
    async verify(token) {
      const res = await request(app)
        .post('/api/verify')
        .set('Authorization', `Bearer ${SECRET}`)
        .send({ token });
      return res.body as { success: boolean; reason?: string; steps?: string[] };
    },
    paths: () => fetchImpl.mock.calls.map(([input]) => new URL(String(input)).pathname),
    close: () => closeDeps(deps),
  };
}

export interface Mounted {
  el: GrimixCaptcha;
  form: HTMLFormElement;
  events: CustomEvent[];
  of<T = unknown>(type: string): T[];
}

const EVENT_TYPES = [
  'grimix-verified',
  'grimix-error',
  'grimix-fallback',
  'grimix-stats',
  'grimix-request',
  'grimix-speedrun',
  'grimix-state',
];

/** Mounts `<form><grimix-captcha></form>` and records all widget events (on `document`). */
export function mount(
  attrs: Record<string, string> = {},
  driver: GrimixDriver | null = null,
): Mounted {
  const form = document.createElement('form');
  const el = document.createElement('grimix-captcha');
  el.setAttribute('api-url', API_URL);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (driver) el.driver = driver;
  el.minCompleteDelayMs = 0;
  form.append(el);
  document.body.append(form);
  const events: CustomEvent[] = [];
  for (const type of EVENT_TYPES) {
    document.addEventListener(type, (e) => events.push(e as CustomEvent));
  }
  return {
    el,
    form,
    events,
    of: <T>(type: string) => events.filter((e) => e.type === type).map((e) => e.detail as T),
  };
}

export function shadow(el: GrimixCaptcha): ShadowRoot {
  if (!el.shadowRoot) throw new Error('no shadow root');
  return el.shadowRoot;
}

export function button(el: GrimixCaptcha, cls: 'start' | 'alt' | 'share'): HTMLButtonElement {
  return shadow(el).querySelector(`button.${cls}`) as HTMLButtonElement;
}

export async function waitForState(
  el: GrimixCaptcha,
  state: WidgetState | WidgetState[],
  timeout = 4000,
): Promise<void> {
  const states = Array.isArray(state) ? state : [state];
  await vi.waitFor(
    () => {
      if (!states.includes(el.state)) throw new Error(`state is ${el.state}`);
    },
    { timeout, interval: 5 },
  );
}

/** Keeps advancing a manual mock driver until the widget reaches one of `states`. */
export async function driveUntil(
  el: GrimixCaptcha,
  advance: (ms: number) => Promise<void>,
  states: WidgetState[],
  timeout = 5000,
): Promise<void> {
  await vi.waitFor(
    async () => {
      if (!states.includes(el.state)) {
        await advance(100);
        throw new Error(`state is ${el.state}`);
      }
    },
    { timeout, interval: 5 },
  );
}

/** Fake MediaStream with spy-able tracks. */
export function fakeStream(): { stream: MediaStream; stops: ReturnType<typeof vi.fn>[] } {
  const stops = [vi.fn(), vi.fn()];
  const tracks = stops.map((stop) => ({ stop, kind: 'video' }));
  // A real MediaStream instance (happy-dom checks the type on `video.srcObject`).
  const stream = Object.assign(Object.create(MediaStream.prototype) as MediaStream, {
    getTracks: () => tracks,
  });
  return { stream, stops };
}

/** Defines `navigator.mediaDevices.getUserMedia` and `isSecureContext` for a test. */
export function installCamera(getUserMedia: () => Promise<MediaStream>, secure = true): void {
  Object.defineProperty(window, 'isSecureContext', { value: secure, configurable: true });
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: vi.fn(getUserMedia) },
    configurable: true,
  });
}

export function uninstallCamera(): void {
  Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
}
