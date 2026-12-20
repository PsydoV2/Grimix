import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata: Metadata = {
  title: `${LEGAL.en.privacy.title} – Grimix`,
  description: 'Privacy policy of the Grimix landing page.',
};

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
