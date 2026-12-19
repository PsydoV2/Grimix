import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hashInlineScripts, processHtml, tightenCsp } from '../scripts/csp-hashes.mjs';
import { DEFAULT_API_URL, apiOrigin, buildCsp, resolveApiUrl } from '../src/lib/csp';

describe('buildCsp', () => {
  it('allows only self plus the API origin for connections', () => {
    const csp = buildCsp('https://grimix.example.com/api');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self' https://grimix.example.com;");
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/'unsafe-eval'/);
  });
  it('drops an unusable API URL instead of widening the policy', () => {
    expect(buildCsp('not a url')).toContain("connect-src 'self';");
    expect(apiOrigin('javascript:alert(1)')).toBeNull();
    expect(apiOrigin('http://localhost:3001/api')).toBe('http://localhost:3001');
  });
  it('defaults the API URL', () => {
    expect(resolveApiUrl(undefined)).toBe(DEFAULT_API_URL);
    expect(resolveApiUrl('  ')).toBe(DEFAULT_API_URL);
    expect(resolveApiUrl('https://x.test/api')).toBe('https://x.test/api');
  });
});

describe('csp-hashes post-build step', () => {
  const sha = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

  it('hashes inline scripts only', () => {
    const html =
      '<script src="/a.js"></script><script>self.x=1</script><script id="y">go()</script>';
    expect(hashInlineScripts(html)).toEqual([sha('self.x=1'), sha('go()')]);
  });

  it("replaces 'unsafe-inline' in script-src only", () => {
    const policy =
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'";
    expect(tightenCsp(policy, ["'sha256-abc'"])).toBe(
      "script-src 'self' 'wasm-unsafe-eval' 'sha256-abc'; style-src 'self' 'unsafe-inline'",
    );
  });

  it('rewrites the meta tag and moves it before all scripts', () => {
    const html =
      '<html><head><meta charSet="utf-8"/><script src="/x.js"></script>' +
      '<meta http-equiv="Content-Security-Policy" content="script-src &#x27;self&#x27; &#x27;unsafe-inline&#x27;"/>' +
      '</head><body><script>boot()</script></body></html>';
    const result = processHtml(html);
    expect(result.changed).toBe(true);
    expect(result.html).toContain(
      `<meta charSet="utf-8"/><meta http-equiv="Content-Security-Policy" content="script-src 'self' ${sha('boot()')}"/><script src="/x.js">`,
    );
    expect(result.html.match(/Content-Security-Policy/g)).toHaveLength(1);
  });
});
