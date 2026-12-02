import { Injectable, type OnModuleDestroy } from '@nestjs/common';

interface Window {
  count: number;
  resetAt: number;
}

export interface HitResult {
  allowed: boolean;
  /** Milliseconds until the window resets. */
  retryAfterMs: number;
}

const SWEEP_INTERVAL_MS = 60_000;

/**
 * Fixed-window counters in memory. Fine for a single API instance (spec §9); counters reset when
 * the API restarts.
 */
@Injectable()
export class RateLimitStore implements OnModuleDestroy {
  private readonly windows = new Map<string, Window>();
  private readonly sweeper = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS).unref();

  hit(key: string, limit: number, windowMs: number, now = Date.now()): HitResult {
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + windowMs };
      this.windows.set(key, window);
    }
    window.count += 1;
    return { allowed: window.count <= limit, retryAfterMs: window.resetAt - now };
  }

  reset(): void {
    this.windows.clear();
  }

  private sweep(now = Date.now()): void {
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }

  onModuleDestroy(): void {
    clearInterval(this.sweeper);
  }
}
