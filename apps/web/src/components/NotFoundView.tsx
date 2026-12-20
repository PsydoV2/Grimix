'use client';

/** Branded 404: same frame as the landing page, a short message and a way back. */
import { LangProvider, useLang } from './LangProvider';
import { Footer, Header } from './Sections';

function NotFoundContent() {
  const { t } = useLang();
  return (
    <main className="lost" id="content">
      <p className="lost__code" aria-hidden="true">
        404
      </p>
      <h1>{t.notFound.title}</h1>
      <p>{t.notFound.body}</p>
      <a className="button button--primary" href="/">
        {t.notFound.home}
      </a>
    </main>
  );
}

export function NotFoundView() {
  return (
    <LangProvider title={() => '404 – Grimix'}>
      <div className="page">
        <Header home={false} />
        <NotFoundContent />
        <Footer />
      </div>
    </LangProvider>
  );
}
