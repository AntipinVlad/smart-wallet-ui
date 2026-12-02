import {
  HttpContext,
  HttpErrorResponse,
  HttpStatusCode,
  type HttpInterceptorFn,
} from '@angular/common/http';
import { Injector, inject, runInInjectionContext } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, share, switchMap, throwError } from 'rxjs';
import { isApiRequest } from '../api/api.helpers';
import { AuthApi } from '../api/auth.api';
import { IS_RETRY } from './auth.constants';
import { isAuthEndpoint } from './auth.helpers';
import { sanitizeReturnUrl } from './return-url';
import { SessionStore } from './session.store';

let sharedRefresh: Observable<void> | null = null;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionStore);
  const authApi = inject(AuthApi);
  const router = inject(Router);
  const injector = inject(Injector);

  function startRefresh(): Observable<void> {
    return authApi.refresh().pipe(
      catchError((refreshError: unknown) => {
        const wasAuthenticated = session.status() === 'authenticated';
        const target = router.getCurrentNavigation()?.finalUrl ?? router.url;
        const returnUrl = runInInjectionContext(injector, () =>
          sanitizeReturnUrl(typeof target === 'string' ? target : router.serializeUrl(target)),
        );
        if (wasAuthenticated) {
          session.reset();
          void router.navigate(['/login'], returnUrl === '/' ? {} : { queryParams: { returnUrl } });
        }
        return throwError(() => refreshError);
      }),
      finalize(() => {
        sharedRefresh = null;
      }),
      share(),
    );
  }

  return next(req).pipe(
    catchError((error: unknown) => {
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== HttpStatusCode.Unauthorized ||
        !isApiRequest(req.url) ||
        isAuthEndpoint(req.url) ||
        req.context.get(IS_RETRY) ||
        session.status() === 'anonymous'
      ) {
        return throwError(() => error);
      }
      sharedRefresh ??= startRefresh();
      return sharedRefresh.pipe(
        catchError(() => throwError(() => error)),
        switchMap(() => next(req.clone({ context: new HttpContext().set(IS_RETRY, true) }))),
      );
    }),
  );
};
