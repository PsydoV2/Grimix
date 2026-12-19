'use client';

/**
 * The live demo: <grimix-captcha> in a pretend sign-up form, the demo controls and the stats panel.
 *
 * The widget is imported dynamically in useEffect, so it never runs during the static render
 * (the HTML only contains the empty custom element tag) and stays out of the initial JS bundle.
 * It is served as a static ESM file from /grimix/ (copied by scripts/copy-widget.mjs) rather than
 * bundled – see docs/DECISIONS.md (WP4).
 */
import type {
  GrimixEventDetailMap,
  GrimixFallbackReason,
  GrimixRequestDetail,
  GrimixSpeedrunDetail,
  GrimixStatsDetail,
  WidgetMode,
  WidgetState,
} from '@grimix/shared';
import type { GrimixCaptcha, SpeedrunEntry } from '@grimix/widget';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { API_URL } from '@/lib/config';
import { useLang } from './LangProvider';
import { Leaderboard } from './Leaderboard';
import { StatsPanel, type RequestLogEntry } from './StatsPanel';

type WidgetModule = typeof import('@grimix/widget');

const WIDGET_URL = '/grimix/grimix-captcha.js';

function loadWidget(): Promise<WidgetModule> {
  // Not bundled: resolved by the browser at runtime from our own origin. The cast gives the
  // runtime module the types of the workspace package it was copied from.
  return import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ WIDGET_URL
  ) as Promise<WidgetModule>;
}

const MAX_LOG_ENTRIES = 8;
/** Token is only meaningful in these states; anything else means a new run started. */
const KEEP_TOKEN_STATES: ReadonlySet<WidgetState> = new Set(['success']);

function hasMockParam(): boolean {
  try {
    return new URLSearchParams(window.location.search).has('mock');
  } catch {
    return false;
  }
}

export function GrimixDemo() {
  const { lang, t } = useLang();
  const widgetRef = useRef<GrimixCaptcha | null>(null);
  const moduleRef = useRef<WidgetModule | null>(null);
  const logId = useRef(0);
  const ids = useId();

  const [loaded, setLoaded] = useState(false);
  const [mock, setMock] = useState(false);
  const [debug, setDebug] = useState(false);
  const [mode, setMode] = useState<WidgetMode>('captcha');
  const [state, setState] = useState<WidgetState>('idle');
  const [stats, setStats] = useState<GrimixStatsDetail | null>(null);
  const [videoBytes, setVideoBytes] = useState(0);
  const [requests, setRequests] = useState<RequestLogEntry[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [fallback, setFallback] = useState<GrimixFallbackReason | null>(null);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [board, setBoard] = useState<SpeedrunEntry[]>([]);
  const [lastRun, setLastRun] = useState<GrimixSpeedrunDetail | null>(null);

  // Load the widget on the client only; ?mock switches to the keyboard driver (used by E2E).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the URL after hydration
    if (hasMockParam()) setMock(true);
    let cancelled = false;
    loadWidget()
      .then((mod) => {
        if (cancelled) return;
        moduleRef.current = mod;
        setBoard(mod.readLeaderboard());
        setLoaded(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Widget events -> page state.
  useEffect(() => {
    const el = widgetRef.current;
    if (!el) return;
    const on = <K extends keyof GrimixEventDetailMap>(
      type: K,
      handler: (detail: GrimixEventDetailMap[K]) => void,
    ) => {
      const listener = (event: Event) =>
        handler((event as CustomEvent<GrimixEventDetailMap[K]>).detail);
      el.addEventListener(type, listener);
      return () => el.removeEventListener(type, listener);
    };
    const offs = [
      on('grimix-stats', (detail) => {
        setStats(detail);
        setVideoBytes((total) => total + detail.videoBytesSent);
      }),
      on('grimix-request', (detail: GrimixRequestDetail) => {
        const entry: RequestLogEntry = { ...detail, id: ++logId.current, at: new Date() };
        setRequests((list) => [entry, ...list].slice(0, MAX_LOG_ENTRIES));
      }),
      on('grimix-verified', (detail) => setToken(detail.token)),
      on('grimix-fallback', (detail) => setFallback(detail.reason)),
      on('grimix-state', ({ state: next }) => {
        setState(next);
        if (!KEEP_TOKEN_STATES.has(next)) setToken(null);
        if (next !== 'fallback') setFallback(null);
      }),
      on('grimix-speedrun', (detail) => {
        setLastRun(detail);
        setBoard(moduleRef.current?.readLeaderboard() ?? []);
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  // Attributes that change at runtime are set imperatively: React 19 would assign `driver` as a
  // property once the element is defined, but the property expects a driver object.
  useEffect(() => {
    widgetRef.current?.toggleAttribute('debug', debug);
  }, [debug]);
  useEffect(() => {
    widgetRef.current?.setAttribute('mode', mode);
  }, [mode]);
  useEffect(() => {
    const el = widgetRef.current;
    if (!el) return;
    if (mock) el.setAttribute('driver', 'mock');
    else el.removeAttribute('driver');
  }, [mock]);

  const clearRun = useCallback(() => {
    setToken(null);
    setSubmitted(null);
    setFallback(null);
    setStats(null);
  }, []);

  const chooseMode = (next: WidgetMode) => {
    if (next === mode) return;
    clearRun();
    setMode(next);
  };

  const chooseInput = (keyboard: boolean) => {
    if (keyboard === mock) return;
    clearRun();
    setMock(keyboard);
  };

  const testWithoutCamera = () => {
    // Same path as the widget's own "use alternative" button, so `grimix-fallback` fires.
    const widget = widgetRef.current;
    if (widget) widget.useAlternative();
    else setFallback('user-choice');
  };

  const startKeyboardDemo = () => {
    clearRun();
    setMock(true);
    // Wait for the attribute effect, then start right away.
    requestAnimationFrame(() => void widgetRef.current?.start?.());
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('grimix-token');
    setSubmitted(typeof value === 'string' && value ? value : token);
  };

  const startOver = (form: HTMLFormElement | null) => {
    setSubmitted(null);
    form?.reset(); // resets the widget too (formResetCallback)
  };

  const speedrun = mode === 'speedrun';
  const formRef = useRef<HTMLFormElement | null>(null);

  return (
    <>
      <section className="demo" id="demo" aria-labelledby={`${ids}-demo`}>
        <h2 className="visually-hidden" id={`${ids}-demo`}>
          {t.demo.label}
        </h2>

        <div className="card">
          <div className="card__bar" role="group" aria-label={t.demo.controls}>
            <div className="segmented" role="radiogroup" aria-label={t.demo.mode}>
              {(['captcha', 'speedrun'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  className="segmented__option"
                  onClick={() => chooseMode(value)}
                >
                  {value === 'captcha' ? t.demo.captcha : t.demo.speedrun}
                </button>
              ))}
            </div>
            <div className="card__tools">
              <div className="segmented" role="radiogroup" aria-label={t.demo.input}>
                {([false, true] as const).map((keyboard) => (
                  <button
                    key={String(keyboard)}
                    type="button"
                    role="radio"
                    aria-checked={mock === keyboard}
                    className="segmented__option"
                    onClick={() => chooseInput(keyboard)}
                  >
                    {keyboard ? t.demo.keyboard : t.demo.camera}
                  </button>
                ))}
              </div>
              <label className="switch" title={t.demo.aiVisionHint}>
                <input
                  type="checkbox"
                  role="switch"
                  checked={debug}
                  onChange={(event) => setDebug(event.target.checked)}
                  aria-describedby={`${ids}-ai-hint`}
                />
                <span className="switch__track" aria-hidden="true" />
                <span>{t.demo.aiVision}</span>
              </label>
              <span className="visually-hidden" id={`${ids}-ai-hint`}>
                {t.demo.aiVisionHint}
              </span>
            </div>
          </div>

          <form
            className="card__body signup"
            ref={formRef}
            onSubmit={onSubmit}
            noValidate={speedrun}
          >
            {speedrun ? (
              <p className="hint">{t.demo.speedrunHint}</p>
            ) : (
              <>
                <p className="signup__legend">{t.form.legend}</p>
                <label className="field">
                  <span>{t.form.email}</span>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder={t.form.emailPlaceholder}
                  />
                </label>
              </>
            )}
            <grimix-captcha ref={widgetRef} api-url={API_URL} assets-base="/" lang={lang} />
            {!speedrun && (
              <>
                <p className={`lock${token ? ' lock--open' : ''}`} aria-live="polite">
                  {token ? t.form.unlocked : t.form.locked}
                </p>
                <button type="submit" className="button button--primary">
                  {t.form.submit}
                </button>
              </>
            )}
          </form>

          {!loaded && <p className="hint hint--loading">{t.demo.loading}</p>}

          {fallback && (
            <div className="notice" role="status">
              <h3>{t.fallback.title}</h3>
              <p>{t.fallback.body}</p>
              <button type="button" className="button" onClick={startKeyboardDemo}>
                {t.fallback.keyboardCta}
              </button>
            </div>
          )}

          {submitted !== null && !speedrun && (
            <div className="notice notice--ok" role="status">
              <h3>{t.form.sentTitle}</h3>
              <p>{t.form.sentToken}</p>
              <code className="token" data-testid="grimix-token">
                {submitted}
              </code>
              <p>{t.form.sentBackend}</p>
              <button type="button" className="button" onClick={() => startOver(formRef.current)}>
                {t.form.again}
              </button>
            </div>
          )}

          {speedrun && <Leaderboard entries={board} lastRun={lastRun} />}
        </div>

        <p className="demo__foot">
          <span>{t.demo.noCameraLead}</span>{' '}
          <button type="button" className="textbutton" onClick={testWithoutCamera}>
            {t.demo.noCamera}
          </button>
        </p>
      </section>

      <StatsPanel
        stats={stats}
        videoBytes={videoBytes}
        requests={requests}
        mock={mock}
        state={state}
      />
    </>
  );
}
