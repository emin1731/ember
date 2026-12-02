import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactNode } from 'react';

type Tone = 'error' | 'success' | 'info';

const TONES: Record<Tone, { className: string; Icon: typeof Info }> = {
  error: { className: 'border-danger/30 bg-red-50 text-red-900', Icon: CircleAlert },
  success: { className: 'border-green-600/30 bg-green-50 text-green-900', Icon: CircleCheck },
  info: { className: 'border-line bg-surface-muted text-ink', Icon: Info },
};

export function Alert({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const { className, Icon } = TONES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex gap-2 rounded-lg border p-3 text-sm ${className}`}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
