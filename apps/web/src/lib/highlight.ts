/**
 * Build-time syntax highlighting for the Quickstart snippets (Shiki). Only imported by the page's
 * server component, so it runs during `next build` and ships as plain HTML: no highlighter JS in
 * the browser. Colours come from CSS variables (`--shiki-*` in globals.css), so the code follows
 * the page's dark/light theme and accent.
 */
import { createHighlighter, createJavaScriptRegexEngine, type Highlighter } from 'shiki';
import { createCssVariablesTheme } from 'shiki/core';
import { SNIPPETS, type SnippetId } from './snippets';

const THEME = createCssVariablesTheme({
  name: 'grimix',
  variablePrefix: '--shiki-',
  fontStyle: true,
});

let highlighter: Promise<Highlighter> | undefined;

function getHighlighter(): Promise<Highlighter> {
  // JS regex engine instead of Oniguruma: no WASM to load during the build.
  highlighter ??= createHighlighter({
    themes: [THEME],
    langs: ['html', 'tsx', 'ts', 'yaml'],
    engine: createJavaScriptRegexEngine(),
  });
  return highlighter;
}

/** Highlighted HTML (`<pre class="shiki">…`) per snippet id. */
export async function highlightSnippets(): Promise<Record<SnippetId, string>> {
  const h = await getHighlighter();
  const entries = SNIPPETS.map(
    (snippet) =>
      [snippet.id, h.codeToHtml(snippet.code, { lang: snippet.lang, theme: 'grimix' })] as const,
  );
  return Object.fromEntries(entries) as Record<SnippetId, string>;
}
