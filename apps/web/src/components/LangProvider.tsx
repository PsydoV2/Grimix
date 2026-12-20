'use client';

import type { Lang } from '@grimix/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { MESSAGES, type Messages } from '@/lib/messages';
import { DEFAULT_LANG, browserStorage, readStoredLang, storeLang } from '@/lib/lang';

interface LangContextValue {
  lang: Lang;
  t: Messages;
  setLang: (lang: Lang) => void;
}

const LangContext = createContext<LangContextValue>({
  lang: DEFAULT_LANG,
  t: MESSAGES[DEFAULT_LANG],
  setLang: () => undefined,
});

export function LangProvider({
  children,
  title,
}: {
  children: ReactNode;
  /** Document title per language; default: the landing page title. */
  title?: (lang: Lang) => string;
}) {
  // The static HTML is English; a stored German choice is applied after hydration.
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);

  useEffect(() => {
    const stored = readStoredLang(browserStorage());
    // Hydration-safe: the server render is always the default language.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- see above
    if (stored && stored !== DEFAULT_LANG) setLangState(stored);
  }, []);

  useEffect(() => {
    const t = MESSAGES[lang];
    document.documentElement.lang = lang;
    if (title) {
      document.title = title(lang);
      return;
    }
    document.title = t.meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.meta.description);
  }, [lang, title]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    storeLang(browserStorage(), next);
  }, []);

  const value = useMemo(() => ({ lang, t: MESSAGES[lang], setLang }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): LangContextValue {
  return useContext(LangContext);
}
