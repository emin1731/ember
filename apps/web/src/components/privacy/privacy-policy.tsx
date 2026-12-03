import { LIMITS } from '@ember/shared';
import { Flame } from 'lucide-react';
import type { ReactNode } from 'react';
import { TextLink } from '@/components/ui/text-link';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** What Ember stores, who processes it, how long it is kept, and how to export or delete it. */
export function PrivacyPolicy({ contactEmail }: { contactEmail: string | null }) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-ink text-white shadow-raised">
          <Flame aria-hidden className="size-5" />
        </span>
        <span className="font-display text-2xl uppercase tracking-wide">Ember</span>
      </div>
      <h1 className="font-display text-5xl uppercase leading-[0.9] tracking-wide sm:text-6xl">
        Privacy
      </h1>
      <p className="mt-2 text-ink-muted">
        Ember stores only what it needs to track your food, and nothing is sold or shared for
        advertising.
      </p>

      <div className="mt-8 flex flex-col gap-8 rounded-[var(--radius-card)] bg-card p-6 leading-relaxed shadow-card sm:p-8 [&_ul]:list-disc [&_ul]:pl-5">
        <Section title="What is stored">
          <ul>
            <li>
              <strong>Your account:</strong> email address, display name and timezone. Your password
              is stored only as a one-way hash.
            </li>
            <li>
              <strong>Your food data:</strong> the foods and recipes you create, what you log, and
              your goals.
            </li>
            <li>
              <strong>A session cookie</strong> that keeps you logged in for up to{' '}
              {LIMITS.auth.sessionDays} days. It is the only cookie Ember sets.
            </li>
          </ul>
          <p>There is no analytics, no advertising and no third-party scripts.</p>
        </Section>

        <Section title="Server logs">
          <p>
            To keep the service secure and fix errors, the server logs each request: time, address
            requested, result, IP address and browser type. Logs never contain passwords, cookies or
            what you send to Ember. They are rotated by size and overwritten automatically.
          </p>
        </Section>

        <Section title="Who processes it">
          <ul>
            <li>
              <strong>Contabo</strong> hosts the servers in the EU. Daily backups are encrypted on
              the server before they are copied to off-site object storage.
            </li>
            <li>
              <strong>Our email provider</strong> sends account emails (confirming your address,
              resetting your password). It receives your email address and the message.
            </li>
          </ul>
        </Section>

        <Section title="How long it is kept">
          <ul>
            <li>Your data is kept while you have an account.</li>
            <li>
              Deleting your account removes all of it immediately. Backups age out after 14 days.
            </li>
            <li>
              Accounts whose email address is never confirmed are deleted after{' '}
              {LIMITS.auth.unverifiedAccountDays} days.
            </li>
          </ul>
        </Section>

        <Section title="Export or delete your data">
          <p>
            In <TextLink href="/settings">Settings</TextLink> you can download everything Ember
            stores about you (“Export my data”), correct your name and email address, and delete
            your account.
          </p>
        </Section>

        {contactEmail && (
          <Section title="Contact">
            <p>
              Questions or requests:{' '}
              <a
                href={`mailto:${contactEmail}`}
                className="font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
              >
                {contactEmail}
              </a>
            </p>
          </Section>
        )}
      </div>

      <p className="mt-10 text-sm">
        <TextLink href="/">Back to Ember</TextLink>
      </p>
    </main>
  );
}
