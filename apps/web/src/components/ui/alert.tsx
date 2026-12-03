import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactNode } from 'react';

type Tone = 'error' | 'success' | 'info';

const TONES: Record<Tone, { className: string; Icon: typeof Info }> = {
  error: { className: 'bg-red-50 text-red-900 ring-1 ring-danger/20', Icon: CircleAlert },
  success: { className: 'bg-success text-success-ink', Icon: CircleCheck },
  info: { className: 'bg-surface text-ink ring-1 ring-line', Icon: Info },
};

export function Alert({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const { className, Icon } = TONES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex gap-2 rounded-2xl p-3.5 text-sm ${className}`}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
