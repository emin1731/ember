'use client';

import { X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ToastCloseReason = 'timeout' | 'action' | 'dismiss';

export interface ToastOptions {
  message: string;
  tone?: 'info' | 'success' | 'error';
  action?: { label: string; onClick: () => void };
  /** Default 4 s. */
  durationMs?: number;
  /** Called once, however the toast goes away (M4's undo relies on this). */
  onClose?: (reason: ToastCloseReason) => void;
}

interface ToastItem extends ToastOptions {
  id: number;
}

interface ToastApi {
  show: (toast: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast needs a <ToastProvider>');
  return api;
}

const TONES = {
  info: 'bg-ink text-white',
  success: 'bg-ink text-white',
  error: 'bg-danger text-white',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const byId = useRef(new Map<number, ToastItem>());

  const close = useCallback((id: number, reason: ToastCloseReason) => {
    const toast = byId.current.get(id);
    if (!toast) return;
    byId.current.delete(id);
    setToasts((list) => list.filter((t) => t.id !== id));
    toast.onClose?.(reason);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show: (options) => {
        const toast = { ...options, id: nextId.current++ };
        byId.current.set(toast.id, toast);
        setToasts((list) => [...list, toast]);
        return toast.id;
      },
      dismiss: (id) => close(id, 'dismiss'),
    }),
    [close],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6"
      >
        {toasts.map((toast) => (
          <ToastView key={toast.id} toast={toast} onClose={close} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({
  toast,
  onClose,
}: {
  toast: ToastItem;
  onClose: (id: number, reason: ToastCloseReason) => void;
}) {
  const { id, durationMs = 4_000 } = toast;
  useEffect(() => {
    const timer = setTimeout(() => onClose(id, 'timeout'), durationMs);
    return () => clearTimeout(timer);
  }, [id, durationMs, onClose]);

  return (
    <div
      className={`pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-full py-1.5 pl-5 pr-1.5 text-sm shadow-[0_20px_40px_-16px_rgb(17_20_19/0.5)] ${TONES[toast.tone ?? 'info']}`}
    >
      <span className="flex-1">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action!.onClick();
            onClose(id, 'action');
          }}
          className="min-h-11 rounded-full px-3 font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => onClose(id, 'dismiss')}
        className="flex size-11 items-center justify-center rounded-full opacity-80 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-white"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
