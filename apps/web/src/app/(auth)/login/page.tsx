import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { LoginForm } from '@/components/auth/login-form';
import { Alert } from '@/components/ui/alert';
import { TextLink } from '@/components/ui/text-link';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Log in · Ember' };

const NOTICES: Record<string, string> = {
  verified: 'Your email is confirmed. Log in to start using Ember.',
  reset: 'Your password has been changed. Log in with your new password.',
  'logged-out': 'You have been logged out.',
  deleted: 'Your account and all its data have been deleted.',
};

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const notice = NOTICES[param(params.notice) ?? ''];

  return (
    <AuthCard
      title="Log in"
      footer={
        <div className="flex flex-col gap-2">
          <TextLink
            href="/forgot-password"
            className="inline-flex min-h-11 items-center self-start"
          >
            Forgot your password?
          </TextLink>
          <p>
            New to Ember? <TextLink href="/register">Create an account</TextLink>
          </p>
        </div>
      }
    >
      {notice && (
        <div className="mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      )}
      <LoginForm next={param(params.next)} />
    </AuthCard>
  );
}
