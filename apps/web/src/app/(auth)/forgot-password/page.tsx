import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { TextLink } from '@/components/ui/text-link';

export const metadata: Metadata = { title: 'Reset password · Ember' };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Forgot your password?"
      description="Enter your email and we'll send you a link to choose a new one."
      footer={<TextLink href="/login">Back to log in</TextLink>}
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
