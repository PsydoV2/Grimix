import { resolveApiUrl } from './csp';

/** Grimix API base URL, inlined by Next at build time. */
export const API_URL = resolveApiUrl(process.env.NEXT_PUBLIC_GRIMIX_API_URL);

export const GITHUB_URL = 'https://github.com/PsydoV2/grimix';
