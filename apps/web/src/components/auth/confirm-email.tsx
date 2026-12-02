'use client';

import { Alert } from '@/components/ui/alert';
import { FullPageSpinner } from '@/components/ui/spinner';
import { TextLink } from '@/components/ui/text-link';
import { accountApi } from '@/lib/api/auth';
import { useTokenAction } from './use-token-action';

export function ConfirmEmail({ token }: { token: string }) {
  const confirm = useTokenAction(token, accountApi.confirmEmail);

  if (confirm.isSuccess) {
    return (
      <Alert tone="success">
        Your email address has been changed. Use it from now on to log in.{' '}
        <TextLink href="/">Continue to Ember</TextLink>
      </Alert>
    );
  }
  if (confirm.isError) {
    return (
      <Alert tone="error">
        This link is invalid or has expired, or the address is no longer available. You can start
        again from <TextLink href="/settings">Settings</TextLink>.
      </Alert>
    );
  }
  return <FullPageSpinner label="Confirming your new email" />;
}
