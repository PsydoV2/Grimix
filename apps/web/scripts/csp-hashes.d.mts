export function hashInlineScripts(html: string): string[];
export function tightenCsp(policy: string, hashes: string[]): string;
export function processHtml(html: string): { html: string; hashes: number; changed: boolean };
