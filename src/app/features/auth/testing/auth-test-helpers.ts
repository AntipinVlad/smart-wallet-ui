import { Component, signal } from '@angular/core';
import { Translation, TranslocoLoader, provideTransloco } from '@jsverse/transloco';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';
import en from '../../../../../public/i18n/en.json';
import { ApiError, type ApiErrorInit } from '../../../core/api/api-error';
import type { LoginRequest } from '../../../core/api/models/auth/auth.interfaces';
import type { UserCreateRequest } from '../../../core/api/models/user/user.interfaces';
import type { SessionStatus } from '../../../core/auth/session.store';

/** Routable stand-in for pages the auth pages navigate to. */
@Component({ template: '' })
export class StubPage {}

class EnglishLoader implements TranslocoLoader {
  getTranslation(): Observable<Translation> {
    return of(en as Translation);
  }
}

/** English texts for both languages, so a component test can switch the active language freely. */
export function provideTestTransloco() {
  return provideTransloco({
    config: { availableLangs: ['en', 'uk'], defaultLang: 'en', prodMode: true },
    loader: EnglishLoader,
  });
}

/** Resolves an `en.json` key, interpolating `{{ name }}` placeholders. Throws on a missing key. */
export function label(key: string, params: Record<string, string | number> = {}): string {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      en,
    );
  if (typeof value !== 'string') {
    throw new Error(`Missing en translation: ${key}`);
  }
  return value.replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, name: string) =>
    String(params[name] ?? ''),
  );
}

interface LoginInput {
  credentials: LoginRequest;
  returnUrl: string;
}

/**
 * Stand-in for the SessionStore as the auth pages see it. The store methods are fire-and-forget
 * (rxMethod); pages observe the outcome through the `error` and `isLoading` signals, which a test
 * drives directly.
 */
export function createFakeSession() {
  return {
    status: signal<SessionStatus>('anonymous'),
    error: signal<ApiError | null>(null),
    isLoading: signal(false),
    login: vi.fn<(input: LoginInput) => void>(),
    register: vi.fn<(body: UserCreateRequest) => void>(),
    logout: vi.fn<() => void>(),
    clearRequest: vi.fn<() => void>(),
  };
}

export function apiError(init: Partial<ApiErrorInit> & Pick<ApiErrorInit, 'code'>): ApiError {
  return new ApiError({
    status: 400,
    message: 'Backend message',
    details: [],
    retryAfter: null,
    requestId: null,
    ...init,
  });
}

/** The polite live region that carries form-level errors (mat-error elements excluded). */
export function liveRegion(root: ParentNode = document): HTMLElement {
  const region = root.querySelector<HTMLElement>('[aria-live="polite"]:not(mat-error)');
  if (!region) {
    throw new Error('No aria-live="polite" region found');
  }
  return region;
}
