#!/usr/bin/env node
/**
 * Post-build step for the static export: tightens the CSP <meta> in every HTML file.
 *
 * - Replaces the `'unsafe-inline'` placeholder in `script-src` with the SHA-256 hashes of the
 *   page's inline scripts (Next's bootstrap / RSC payload), so only those exact scripts run.
 * - Moves the CSP <meta> to the top of <head>, before any script, so it applies to all of them.
 *
 * Usage: node scripts/csp-hashes.mjs <outDir>
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const META_RE = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"\s*\/?>/i;
const INLINE_SCRIPT_RE = /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;

const decode = (s) =>
  s
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
const encode = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

export function hashInlineScripts(html) {
  const hashes = new Set();
  for (const match of html.matchAll(INLINE_SCRIPT_RE)) {
    const body = match[1] ?? '';
    if (body.length === 0) continue;
    hashes.add(`'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`);
  }
  return [...hashes];
}

export function tightenCsp(policy, hashes) {
  return policy
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((directive) => {
      if (!directive.startsWith('script-src ')) return directive;
      const values = directive
        .split(/\s+/)
        .slice(1)
        .filter((v) => v !== "'unsafe-inline'");
      return ['script-src', ...values, ...hashes].join(' ');
    })
    .join('; ');
}

export function processHtml(html) {
  const meta = html.match(META_RE);
  if (!meta) return { html, hashes: 0, changed: false };
  const hashes = hashInlineScripts(html);
  const policy = tightenCsp(decode(meta[1] ?? ''), hashes);
  const tag = `<meta http-equiv="Content-Security-Policy" content="${encode(policy)}"/>`;
  let out = html.replace(META_RE, '');
  // Right after <meta charset> (which must stay first), otherwise right after <head>.
  const charset = out.match(/<meta charSet="utf-8"\s*\/?>/i);
  if (charset && charset.index !== undefined) {
    const at = charset.index + charset[0].length;
    out = out.slice(0, at) + tag + out.slice(at);
  } else {
    out = out.replace(/<head[^>]*>/i, (head) => head + tag);
  }
  return { html: out, hashes: hashes.length, changed: true };
}

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name.endsWith('.html')) yield path;
  }
}

async function main() {
  const outDir = resolve(process.cwd(), process.argv[2] ?? 'out');
  let files = 0;
  for await (const file of htmlFiles(outDir)) {
    const result = processHtml(await readFile(file, 'utf8'));
    if (!result.changed) continue;
    await writeFile(file, result.html);
    files++;
    console.log(`[csp] ${file.slice(outDir.length + 1)}: ${result.hashes} inline script hashes`);
  }
  if (files === 0) {
    console.error('[csp] no HTML file with a CSP <meta> found');
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error('[csp]', error);
    process.exit(1);
  });
}
