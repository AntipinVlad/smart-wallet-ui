import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { filter, take } from 'rxjs';
import { AUTH_PATH, LAST_CONTROL_OR_SPACE_CODE } from './auth.constants';
import { SessionStore } from './session.store';

export function isAuthEndpoint(url: string): boolean {
  return url.startsWith(AUTH_PATH);
}

export function isUnsafeRaw(url: string): boolean {
  const first = url.charCodeAt(0);
  return (
    first !== '/'.charCodeAt(0) ||
    url.charAt(1) === '/' ||
    url.includes('\\') ||
    first <= LAST_CONTROL_OR_SPACE_CODE
  );
}

/** Emits the first session status that is not `unknown`. Needs an injection context. */
export function whenStatusKnown() {
  const store = inject(SessionStore);
  return toObservable(store.status).pipe(
    filter((status) => status !== 'unknown'),
    take(1),
  );
}
