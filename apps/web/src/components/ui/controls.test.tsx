import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { ProgressBar } from './progress-bar';
import { SegmentedControl } from './segmented-control';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ProgressBar', () => {
  it('exposes its value and turns black over the maximum (the accent is already red-orange)', () => {
    const { rerender } = render(<ProgressBar label="Protein" value={75} max={150} />);
    const bar = screen.getByRole('progressbar', { name: 'Protein' });
    expect(bar.getAttribute('aria-valuenow')).toBe('75');
    expect((bar.firstChild as HTMLElement).style.width).toBe('50%');

    rerender(<ProgressBar label="Protein" value={180} max={150} />);
    expect((bar.firstChild as HTMLElement).style.width).toBe('100%');
    expect((bar.firstChild as HTMLElement).className).toContain('bg-ink');
  });
});

describe('SegmentedControl', () => {
  it('is a group of radios', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="Show"
        value="FOOD"
        onChange={onChange}
        options={[
          { value: 'FOOD', label: 'Foods' },
          { value: 'ARCHIVED', label: 'Archived' },
        ]}
      />,
    );
    expect(screen.getByRole('group', { name: 'Show' })).toBeTruthy();
    expect((screen.getByRole('radio', { name: 'Foods' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Archived' }));
    expect(onChange).toHaveBeenCalledWith('ARCHIVED');
  });
});

describe('useDebouncedValue', () => {
  it('updates only after the value stops changing', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 200), {
      initialProps: { value: 'e' },
    });
    rerender({ value: 'eg' });
    act(() => vi.advanceTimersByTime(150));
    rerender({ value: 'egg' });
    act(() => vi.advanceTimersByTime(150));
    expect(result.current).toBe('e');
    act(() => vi.advanceTimersByTime(50));
    expect(result.current).toBe('egg');
  });
});
