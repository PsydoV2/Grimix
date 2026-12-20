'use client';

/** The static content sections of the landing page (all copy from the i18n dictionary). */
import type { Lang } from '@grimix/shared';
import { useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { GITHUB_URL } from '@/lib/config';
import { SNIPPETS, type SnippetId } from '@/lib/snippets';
import { FlowDiagram } from './FlowDiagram';
import { useLang } from './LangProvider';

export function Header() {
  const { lang, t, setLang } = useLang();
  return (
    <header className="topbar">
      <a className="skip" href="#demo">
        {t.nav.skip}
      </a>
      <a className="wordmark" href="#top" aria-label="Grimix">
        <span aria-hidden="true">grimix</span>
      </a>
      <nav className="topbar__nav" aria-label={t.nav.language}>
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
        <a className="topbar__link" href={GITHUB_URL} rel="noopener noreferrer">
          {t.nav.github}
        </a>
      </nav>
    </header>
  );
}

export function Hero() {
  const { t } = useLang();
  return (
    <div className="hero">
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
            <button type="button" className="codepanel__copy" onClick={() => void onCopy()}>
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
        <a href={`${GITHUB_URL}#quickstart`} rel="noopener noreferrer">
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
        <a href={`${GITHUB_URL}/tree/main/tools/bypass-demo`} rel="noopener noreferrer">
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
      <p className="footer__made">{t.footer.madeBy}</p>
      <p>
        <a href={GITHUB_URL} rel="noopener noreferrer">
          {t.footer.source}
        </a>{' '}
        {t.footer.license}
      </p>
      <p>{t.footer.credits}</p>
      <p>{t.footer.privacy}</p>
    </footer>
  );
}
