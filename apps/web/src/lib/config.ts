import { resolveApiUrl } from './csp';

/** Grimix API base URL, inlined by Next at build time. */
export const API_URL = resolveApiUrl(process.env.NEXT_PUBLIC_GRIMIX_API_URL);

export const GITHUB_URL = 'https://github.com/PsydoV2/grimix';

/**
 * Public origin of the landing page (`NEXT_PUBLIC_SITE_URL`, inlined at build time). Social
 * previews need absolute URLs, so the Open Graph image is resolved against it.
 */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'http://localhost:3000';

/** The launch video and its still, which doubles as poster frame and Open Graph image. */
export const LAUNCH_VIDEO = '/media/grimix-in-23-seconds.mp4';
export const LAUNCH_IMAGE = { url: '/media/grimix-og.jpg', width: 1920, height: 1080 } as const;
