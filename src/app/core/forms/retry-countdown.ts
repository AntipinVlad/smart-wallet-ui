import { DestroyRef, computed, inject, signal, type Signal } from '@angular/core';
import { TICK_MS } from './forms.constants';

export interface RetryCountdown {
  remaining: Signal<number>;
  active: Signal<boolean>;
  start(seconds: number): void;
}

/** Counts down whole seconds (e.g. a 429 `retryAfter`). Needs an injection context. */
export function createRetryCountdown(): RetryCountdown {
  const remaining = signal(0);
  let timer: ReturnType<typeof setInterval> | undefined;

  function stop(): void {
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  inject(DestroyRef).onDestroy(stop);

  return {
    remaining: remaining.asReadonly(),
    active: computed(() => remaining() > 0),
    start(seconds: number): void {
      stop();
      remaining.set(Math.max(0, seconds));
      if (seconds <= 0) {
        return;
      }
      timer = setInterval(() => {
        remaining.update((value) => value - 1);
        if (remaining() <= 0) {
          stop();
        }
      }, TICK_MS);
    },
  };
}
