'use client';

import { useState } from 'react';
import { DeleteAccountForm } from '@/components/auth/delete-account-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DownloadButton } from '@/components/ui/download-button';
import { TextLink } from '@/components/ui/text-link';
import { useMe } from '@/lib/api/queries';
import { ChangeEmailForm } from './change-email-form';
import { ChangePasswordForm } from './change-password-form';
import { ProfileForm } from './profile-form';
import { SessionsSection } from './sessions-section';

export function SettingsPage() {
  const { data: me } = useMe();
  const [showDelete, setShowDelete] = useState(false);
  // The (app) layout only renders once /me has loaded.
  if (!me) return null;

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
      <h1 className="font-display text-5xl uppercase leading-[0.9] tracking-wide sm:text-6xl">
        Settings
      </h1>
      <Card title="Profile">
        <ProfileForm me={me} />
      </Card>
      <Card title="Email">
        <ChangeEmailForm me={me} />
      </Card>
      <Card title="Password" description="Changing it logs you out on your other devices.">
        <ChangePasswordForm />
      </Card>
      <Card title="Sessions" description="Log out on this device, or on every device at once.">
        <SessionsSection />
      </Card>
      <Card
        title="Your data"
        description={
          <>
            Download everything Ember stores about you as a JSON file: your profile, foods, recipes,
            log and goals. See also <TextLink href="/privacy">Privacy</TextLink>.
          </>
        }
      >
        <DownloadButton path="/account/export">Export my data</DownloadButton>
      </Card>
      <Card title="Delete account" tone="danger">
        {showDelete ? (
          <DeleteAccountForm />
        ) : (
          <Button variant="secondary" onClick={() => setShowDelete(true)}>
            Delete my account…
          </Button>
        )}
      </Card>
    </main>
  );
}
