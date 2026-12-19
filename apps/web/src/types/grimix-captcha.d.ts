/**
 * Typed JSX for the <grimix-captcha> custom element (React 19 passes unknown props on custom
 * elements as attributes or properties). Only the static attributes are set via JSX; `debug`,
 * `mode` and `driver` are toggled imperatively (see GrimixDemo.tsx).
 */
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type GrimixCaptchaAttributes = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  'api-url'?: string;
  name?: string;
  lang?: 'en' | 'de';
  debug?: boolean;
  mode?: 'captcha' | 'speedrun';
  'assets-base'?: string;
  driver?: 'mock';
};

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'grimix-captcha': GrimixCaptchaAttributes;
    }
  }
}
