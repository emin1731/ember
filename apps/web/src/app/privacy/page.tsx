import type { Metadata } from 'next';
import { connection } from 'next/server';
import { PrivacyPolicy } from '@/components/privacy/privacy-policy';

export const metadata: Metadata = { title: 'Privacy · Ember' };

/** Public (spec §8.1, §9). The contact address is read at request time, not baked into the build. */
export default async function PrivacyPage() {
  await connection();
  return <PrivacyPolicy contactEmail={process.env.PRIVACY_CONTACT_EMAIL?.trim() || null} />;
}
