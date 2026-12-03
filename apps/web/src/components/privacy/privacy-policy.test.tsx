import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PrivacyPolicy } from './privacy-policy';

afterEach(cleanup);

describe('PrivacyPolicy', () => {
  it('covers what is stored, processors, retention, and export and deletion', () => {
    render(<PrivacyPolicy contactEmail={null} />);
    for (const heading of [
      'What is stored',
      'Server logs',
      'Who processes it',
      'How long it is kept',
      'Export or delete your data',
    ]) {
      expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
    }
    expect(screen.getByText(/no analytics/)).toBeTruthy();
    expect(screen.getByText(/Backups age out after 14 days/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
    expect(screen.queryByRole('heading', { name: 'Contact' })).toBeNull();
  });

  it('shows the contact address when one is configured', () => {
    render(<PrivacyPolicy contactEmail="privacy@example.com" />);
    expect(screen.getByRole('heading', { name: 'Contact' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'privacy@example.com' }).getAttribute('href')).toBe(
      'mailto:privacy@example.com',
    );
  });
});
