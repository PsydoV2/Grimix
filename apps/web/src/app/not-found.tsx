import type { Metadata } from 'next';
import { NotFoundView } from '@/components/NotFoundView';

export const metadata: Metadata = { title: '404 – Grimix' };

export default function NotFound() {
  return <NotFoundView />;
}
