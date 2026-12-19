import type { Metadata, Viewport } from 'next';
import { GeistMono } from 'geist/font/mono';
import { GeistPixelSquare } from 'geist/font/pixel/square';
import { GeistSans } from 'geist/font/sans';
import type { ReactNode } from 'react';
import { API_URL, LAUNCH_IMAGE, SITE_URL } from '@/lib/config';
import { buildCsp } from '@/lib/csp';
import { MESSAGES } from '@/lib/messages';
import './globals.css';

const en = MESSAGES.en;

export const metadata: Metadata = {
  title: en.meta.title,
  description: en.meta.description,
  referrer: 'no-referrer',
  metadataBase: new URL(SITE_URL),
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'Grimix',
    title: en.meta.title,
    description: en.meta.description,
    images: [{ ...LAUNCH_IMAGE, type: 'image/jpeg', alt: en.meta.imageAlt }],
  },
  twitter: {
    card: 'summary_large_image',
    title: en.meta.title,
    description: en.meta.description,
    images: [{ url: LAUNCH_IMAGE.url, alt: en.meta.imageAlt }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#13111c' },
    { media: '(prefers-color-scheme: light)', color: '#f6f5fb' },
  ],
};

// Dev mode (HMR, React refresh) needs eval and other extras, so the CSP is only emitted in builds.
const isProduction = process.env.NODE_ENV === 'production';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} ${GeistPixelSquare.variable}`}
    >
      <head>
        {isProduction && <meta httpEquiv="Content-Security-Policy" content={buildCsp(API_URL)} />}
      </head>
      {/* Browser extensions (e.g. ColorZilla's cz-shortcut-listen) add attributes to <body> before
          hydration; this only silences attribute mismatches on <body> itself, not its children. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
