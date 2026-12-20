'use client';

/** The static content sections of the landing page (all copy from the i18n dictionary). */
import type { Lang } from '@grimix/shared';
import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { GITHUB_URL, IMPRINT_PATH, MAIN_SITE_URL, PRIVACY_PATH } from '@/lib/config';
import { SNIPPETS, type SnippetId } from '@/lib/snippets';
import { FlowDiagram } from './FlowDiagram';
import { useLang } from './LangProvider';

/** Attributes for links that leave the site: new tab, no opener, no referrer. */
const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** In-page sections linked from the header, in page order. */
const NAV_SECTIONS = ['how', 'hood', 'quickstart', 'security'] as const;
type NavSection = (typeof NAV_SECTIONS)[number];

/** The section currently in view (null above the first one), for aria-current in the header. */
function useActiveSection(enabled: boolean): NavSection | null {
  const [active, setActive] = useState<NavSection | null>(null);
  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === 'undefined') return;
    const visible = new Set<NavSection>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.id as NavSection;
          if (entry.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        setActive(NAV_SECTIONS.find((id) => visible.has(id)) ?? null);
      },
      // A section counts as current while it crosses a line ~40 % down the viewport.
      { rootMargin: '-40% 0px -55% 0px' },
    );
    for (const id of NAV_SECTIONS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [enabled]);
  return active;
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className="icon">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
      />
    </svg>
  );
}

/** `home`: on the landing page (in-page anchors); otherwise links lead back to it. */
export function Header({ home = true }: { home?: boolean }) {
  const { lang, t, setLang } = useLang();
  const active = useActiveSection(home);
  const base = home ? '' : '/';
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <a className="skip" href={home ? '#demo' : '#content'}>
          {home ? t.nav.skip : t.nav.skipContent}
        </a>
        <a className="wordmark" href={home ? '#top' : '/'} aria-label="Grimix">
          <span aria-hidden="true">grimix</span>
        </a>
        <nav className="topbar__sections" aria-label={t.nav.sections}>
          {NAV_SECTIONS.map((id) => (
            <a
              key={id}
              href={`${base}#${id}`}
              aria-current={active === id ? 'location' : undefined}
            >
              {t.nav.links[id]}
            </a>
          ))}
        </nav>
        <div className="topbar__tools">
          <div className="langs" role="group" aria-label={t.nav.language}>
            {(['en', 'de'] as const satisfies readonly Lang[]).map((value) => (
              <button
                key={value}
                type="button"
                lang={value}
                aria-pressed={lang === value}
                onClick={() => setLang(value)}
              >
                {value.toUpperCase()}
              </button>
            ))}
          </div>
          <a className="topbar__link" href={GITHUB_URL} {...EXTERNAL}>
            <GitHubIcon />
            <span>{t.nav.github}</span>
          </a>
        </div>
      </div>
    </header>
  );
}

export function Hero() {
  const { t } = useLang();
  return (
    <div className="hero">
      <p className="hero__eyebrow">
        <span className="hero__dot" aria-hidden="true" />
        {t.hero.eyebrow}
      </p>
      <h1 className="hero__title">
        <span className="hero__lead">{t.hero.lead}</span> {t.hero.title}
      </h1>
      <p className="hero__lede">{t.hero.lede}</p>
      <p className="hero__promise">{t.hero.promise}</p>
    </div>
  );
}

export function HowItWorks() {
  const { t } = useLang();
  return (
    <section className="section how" id="how" aria-labelledby="how-title">
      <div className="section__intro">
        <h2 id="how-title">{t.how.title}</h2>
        <p>{t.how.intro}</p>
      </div>
      <div className="how__grid">
        <ol className="steps">
          {t.how.steps.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
        <FlowDiagram />
      </div>
    </section>
  );
}

export function UnderTheHood() {
  const { t } = useLang();
  return (
    <section className="section hood" id="hood" aria-labelledby="hood-title">
      <div className="section__intro">
        <h2 id="hood-title">{t.hood.title}</h2>
        <p>{t.hood.intro}</p>
      </div>
      <dl className="facts">
        {t.hood.facts.map((fact) => (
          <div key={fact.term} className="fact">
            <dt>
              <span className="fact__value">{fact.value}</span>
              <span className="fact__term">{fact.term}</span>
            </dt>
            <dd>{fact.body}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

type CopyState = 'idle' | 'copied' | 'failed';

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Tabbed code panel. `highlighted` is HTML that Shiki produced at build time from our own
 * snippets (see lib/highlight.ts), never user input.
 */
export function Quickstart({ highlighted }: { highlighted: Record<SnippetId, string> }) {
  const { t } = useLang();
  const ids = useId();
  const [active, setActive] = useState<SnippetId>('server');
  const [copy, setCopy] = useState<CopyState>('idle');
  const tabRefs = useRef(new Map<SnippetId, HTMLButtonElement>());
  const snippet = SNIPPETS.find((s) => s.id === active) ?? SNIPPETS[0]!;

  const select = (id: SnippetId, focus = false) => {
    setActive(id);
    setCopy('idle');
    if (focus) tabRefs.current.get(id)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = SNIPPETS.findIndex((s) => s.id === active);
    const last = SNIPPETS.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    select(SNIPPETS[next]!.id, true);
  };

  const onCopy = async () => {
    setCopy((await copyToClipboard(snippet.code)) ? 'copied' : 'failed');
    window.setTimeout(() => setCopy('idle'), 2000);
  };

  return (
    <section className="section quick" id="quickstart" aria-labelledby="quick-title">
      <div className="section__intro">
        <h2 id="quick-title">{t.quick.title}</h2>
        <p>{t.quick.intro}</p>
      </div>
      <ol className="pieces">
        {t.quick.pieces.map((piece) => (
          <li key={piece.title}>
            <h3>{piece.title}</h3>
            <p className="pieces__where">{piece.where}</p>
            <p>{piece.body}</p>
          </li>
        ))}
      </ol>
      <p className="quick__glue">{t.quick.glue}</p>
      <div className="codepanel">
        <div
          className="codepanel__tabs"
          role="tablist"
          aria-label={t.quick.tabs}
          onKeyDown={onKeyDown}
        >
          {SNIPPETS.map((s) => (
            <button
              key={s.id}
              ref={(el) => {
                if (el) tabRefs.current.set(s.id, el);
                else tabRefs.current.delete(s.id);
              }}
              type="button"
              role="tab"
              id={`${ids}-tab-${s.id}`}
              aria-selected={s.id === active}
              aria-controls={`${ids}-panel`}
              tabIndex={s.id === active ? 0 : -1}
              className="codepanel__tab"
              onClick={() => select(s.id)}
            >
              {t.quick.steps[s.id].label}
            </button>
          ))}
        </div>
        <div
          className="codepanel__body"
          role="tabpanel"
          id={`${ids}-panel`}
          aria-labelledby={`${ids}-tab-${active}`}
        >
          <div className="codepanel__head">
            <span className="codepanel__file">
              {snippet.file}
              {snippet.npm && <span className="codepanel__badge">{t.quick.npmSoon}</span>}
            </span>
            <button
              type="button"
              className="codepanel__copy"
              data-state={copy}
              onClick={() => void onCopy()}
            >
              <span aria-live="polite">
                {copy === 'copied'
                  ? t.quick.copied
                  : copy === 'failed'
                    ? t.quick.copyFailed
                    : t.quick.copy}
              </span>
            </button>
          </div>
          <div
            className="codepanel__code"
            // Build-time Shiki output of our own snippets (no user input).
            dangerouslySetInnerHTML={{ __html: highlighted[snippet.id] }}
          />
        </div>
      </div>
      <p className="codepanel__note">{t.quick.steps[snippet.id].note}</p>
      <p className="codepanel__note">
        {t.quick.more}{' '}
        <a href={`${GITHUB_URL}#quickstart`} {...EXTERNAL}>
          {t.quick.moreLink}
        </a>
      </p>
    </section>
  );
}

export function Security() {
  const { t } = useLang();
  return (
    <section className="section security" id="security" aria-labelledby="security-title">
      <div className="section__intro">
        <h2 id="security-title">{t.security.title}</h2>
        <p>{t.security.intro}</p>
      </div>
      <ul className="limits">
        {t.security.items.map((item) => (
          <li key={item.title}>
            <h3>{item.title}</h3>
            <p>{item.body}</p>
          </li>
        ))}
      </ul>
      <p className="security__bypass">
        {t.security.bypass}{' '}
        <a href={`${GITHUB_URL}/tree/main/tools/bypass-demo`} {...EXTERNAL}>
          {t.security.bypassLink}
        </a>
      </p>
      <p className="security__outro">{t.security.outro}</p>
    </section>
  );
}

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="footer">
      <div className="footer__top">
        <a className="wordmark footer__mark" href="/" aria-label="Grimix">
          <span aria-hidden="true">grimix</span>
        </a>
        <nav className="footer__nav" aria-label={t.footer.nav}>
          <a href={IMPRINT_PATH}>{t.footer.imprint}</a>
          <a href={PRIVACY_PATH}>{t.footer.privacy}</a>
          <a href={GITHUB_URL} {...EXTERNAL}>
            {t.footer.source}
          </a>
          <a href={MAIN_SITE_URL} {...EXTERNAL}>
            sfalter.de
          </a>
        </nav>
      </div>
      <div className="footer__meta">
        <p>
          © 2026{' '}
          <a href={MAIN_SITE_URL} {...EXTERNAL}>
            Sebastian Falter
          </a>
          {' · '}
          {t.footer.license}
        </p>
        <p>{t.footer.promise}</p>
        <p>{t.footer.credits}</p>
      </div>
    </footer>
  );
}
