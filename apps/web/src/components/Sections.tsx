'use client';

/** The static content sections of the landing page (all copy from the i18n dictionary). */
import type { Lang } from '@grimix/shared';
import { useState } from 'react';
import { GITHUB_URL } from '@/lib/config';
import { DOCKER_SNIPPET, HTML_SNIPPET, REACT_SNIPPET } from '@/lib/snippets';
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

function CodeBlock({ title, code, note }: { title: string; code: string; note?: string }) {
  const { t } = useLang();
  const [copy, setCopy] = useState<CopyState>('idle');
  const onCopy = async () => {
    setCopy((await copyToClipboard(code)) ? 'copied' : 'failed');
    window.setTimeout(() => setCopy('idle'), 2000);
  };
  return (
    <figure className="code">
      <figcaption>
        <h3>{title}</h3>
        <button type="button" className="button button--small" onClick={() => void onCopy()}>
          <span aria-live="polite">
            {copy === 'copied'
              ? t.quick.copied
              : copy === 'failed'
                ? t.quick.copyFailed
                : t.quick.copy}
          </span>
        </button>
      </figcaption>
      {note && <p className="code__note">{note}</p>}
      <pre tabIndex={0}>
        <code>{code}</code>
      </pre>
    </figure>
  );
}

export function Quickstart() {
  const { t } = useLang();
  return (
    <section className="section quick" id="quickstart" aria-labelledby="quick-title">
      <div className="section__intro">
        <h2 id="quick-title">{t.quick.title}</h2>
        <p>{t.quick.intro}</p>
      </div>
      <div className="quick__grid">
        <CodeBlock title={t.quick.html} code={HTML_SNIPPET} />
        <CodeBlock title={t.quick.react} code={REACT_SNIPPET} />
        <CodeBlock title={t.quick.docker} code={DOCKER_SNIPPET} note={t.quick.dockerNote} />
      </div>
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
