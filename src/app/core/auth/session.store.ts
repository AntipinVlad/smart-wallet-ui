import { ErrorHandler, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { EMPTY, Observable, catchError, exhaustMap, map, pipe, switchMap, tap } from 'rxjs';
import { ApiError } from '../api/api-error';
import { AuthApi } from '../api/auth.api';
import type { LoginRequest } from '../api/models/auth/auth.interfaces';
import type { UserCreateRequest, UserResponse } from '../api/models/user/user.interfaces';
import { UsersApi } from '../api/users.api';

export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous';

type RequestStatus = 'idle' | 'loading' | 'success' | 'error';

interface SessionState {
  user: UserResponse | null;
  status: SessionStatus;
  requestStatus: RequestStatus;
  error: ApiError | null;
}

interface LoginInput {
  credentials: LoginRequest;
  returnUrl: string;
}

const initialState: SessionState = {
  user: null,
  status: 'unknown',
  requestStatus: 'idle',
  error: null,
};

export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ status, requestStatus }) => ({
    isAuthenticated: computed(() => status() === 'authenticated'),
    isLoading: computed(() => requestStatus() === 'loading'),
  })),
  withMethods((store) => {
    const authApi = inject(AuthApi);
    const usersApi = inject(UsersApi);
    const router = inject(Router);
    const errorHandler = inject(ErrorHandler);

    const startRequest = (): void => patchState(store, { requestStatus: 'loading', error: null });

    const failRequest = (error: unknown): Observable<never> => {
      if (!(error instanceof ApiError)) {
        errorHandler.handleError(error);
      }
      patchState(store, {
        requestStatus: 'error',
        error: error instanceof ApiError ? error : null,
      });
      return EMPTY;
    };

    const loadUser = (): Observable<UserResponse> =>
      usersApi
        .me()
        .pipe(
          tap((user) =>
            patchState(store, { user, status: 'authenticated', requestStatus: 'success' }),
          ),
        );

    const signIn = (credentials: LoginRequest): Observable<UserResponse> =>
      authApi.login(credentials).pipe(switchMap(loadUser));

    const reset = (): void =>
      patchState(store, { user: null, status: 'anonymous', requestStatus: 'idle', error: null });

    return {
      restore: (): Observable<void> =>
        usersApi.me().pipe(
          tap((user) => patchState(store, { user, status: 'authenticated' })),
          map(() => undefined),
          catchError(() => {
            patchState(store, { user: null, status: 'anonymous' });
            return EMPTY;
          }),
        ),
      login: rxMethod<LoginInput>(
        pipe(
          exhaustMap(({ credentials, returnUrl }) => {
            startRequest();
            return signIn(credentials).pipe(
              tap(() => void router.navigateByUrl(returnUrl)),
              catchError(failRequest),
            );
          }),
        ),
      ),
      register: rxMethod<UserCreateRequest>(
        pipe(
          exhaustMap((body) => {
            startRequest();
            return usersApi.create(body).pipe(
              switchMap(() => signIn({ login: body.login, password: body.password })),
              tap(() => void router.navigateByUrl('/')),
              catchError(failRequest),
            );
          }),
        ),
      ),
      logout: rxMethod<void>(
        pipe(
          exhaustMap(() => {
            startRequest();
            return authApi.logout().pipe(
              tap(() => {
                reset();
                void router.navigateByUrl('/login');
              }),
              catchError(failRequest),
            );
          }),
        ),
      ),
      reset,
      clearRequest: (): void => patchState(store, { requestStatus: 'idle', error: null }),
    };
  }),
);
