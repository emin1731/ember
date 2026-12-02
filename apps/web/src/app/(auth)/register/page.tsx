import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { RegisterForm } from '@/components/auth/register-form';
import { TextLink } from '@/components/ui/text-link';

export const metadata: Metadata = { title: 'Create account · Ember' };

export default function RegisterPage() {
  return (
    <AuthCard
      title="Create your account"
      footer={
        <p>
          Already have an account? <TextLink href="/login">Log in</TextLink>
        </p>
      }
    >
      <RegisterForm />
    </AuthCard>
  );
}
