import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast, type ToastOptions } from './toast';

function Trigger(options: ToastOptions) {
  const toast = useToast();
  return <button onClick={() => toast.show(options)}>Show</button>;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const renderToast = (options: ToastOptions) =>
  render(
    <ToastProvider>
      <Trigger {...options} />
    </ToastProvider>,
  );

describe('Toast', () => {
  it('announces a message and closes itself after the duration', () => {
    const onClose = vi.fn();
    renderToast({ message: 'Food saved', durationMs: 3_000, onClose });
    fireEvent.click(screen.getByText('Show'));
    expect(screen.getByRole('status').textContent).toContain('Food saved');

    act(() => vi.advanceTimersByTime(2_999));
    expect(screen.queryByText('Food saved')).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByText('Food saved')).toBeNull();
    expect(onClose).toHaveBeenCalledWith('timeout');
  });

  it('runs its action and reports how it closed, once', () => {
    const onUndo = vi.fn();
    const onClose = vi.fn();
    renderToast({ message: 'Entry deleted', action: { label: 'Undo', onClick: onUndo }, onClose });
    fireEvent.click(screen.getByText('Show'));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    act(() => vi.advanceTimersByTime(10_000));
    expect(onUndo).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledWith('action');
  });

  it('can be dismissed', () => {
    const onClose = vi.fn();
    renderToast({ message: 'Hello', onClose });
    fireEvent.click(screen.getByText('Show'));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onClose).toHaveBeenCalledWith('dismiss');
  });
});
