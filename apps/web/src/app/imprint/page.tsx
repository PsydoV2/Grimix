import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata: Metadata = {
  title: `${LEGAL.en.imprint.title} – Grimix`,
  description: 'Imprint of the Grimix landing page.',
};

export default function ImprintPage() {
  return <LegalPage kind="imprint" />;
}
