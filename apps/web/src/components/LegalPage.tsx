'use client';

/** Imprint and privacy policy: same header and footer as the landing page, text from legal.ts. */
import { LEGAL } from '@/lib/legal';
import { LangProvider, useLang } from './LangProvider';
import { Footer, Header } from './Sections';

type Kind = 'imprint' | 'privacy';

function LegalContent({ kind }: { kind: Kind }) {
  const { lang } = useLang();
  const legal = LEGAL[lang];
  const doc = legal[kind];
  return (
    <main className="legal" id="content">
      <a className="legal__back" href="/">
        ← {legal.back}
      </a>
      <h1>{doc.title}</h1>
      {legal.translationNote && <p className="legal__note">{legal.translationNote}</p>}
      {doc.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.lines && (
            <p>
              {section.lines.map((line, i) => (
                <span key={line} className="legal__line">
                  {line}
                  {i < section.lines!.length - 1 && <br />}
                </span>
              ))}
            </p>
          )}
          {section.paragraphs?.map((text, i) => {
            const withEmail = section.email && i === section.paragraphs!.length - 1;
            return (
              <p key={text}>
                {text}
                {withEmail && (
                  <>
                    {' '}
                    <a href={`mailto:${section.email}`}>{section.email}</a>
                  </>
                )}
              </p>
            );
          })}
          {section.list && (
            <ul>
              {section.list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p className="legal__updated">{legal.updated}</p>
    </main>
  );
}

export function LegalPage({ kind }: { kind: Kind }) {
  return (
    <LangProvider title={(lang) => `${LEGAL[lang][kind].title} – Grimix`}>
      <div className="page">
        <Header home={false} />
        <LegalContent kind={kind} />
        <Footer />
      </div>
    </LangProvider>
  );
}
