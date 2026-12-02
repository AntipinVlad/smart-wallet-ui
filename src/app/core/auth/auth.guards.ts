import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { map } from 'rxjs';
import { whenStatusKnown } from './auth.helpers';
import { sanitizeReturnUrl } from './return-url';

export const authGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const returnUrl = sanitizeReturnUrl(state.url);
  return whenStatusKnown().pipe(
    map((status) =>
      status === 'authenticated'
        ? true
        : router.createUrlTree(['/login'], { queryParams: { returnUrl } }),
    ),
  );
};

export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return whenStatusKnown().pipe(
    map((status) => (status === 'anonymous' ? true : router.createUrlTree(['/']))),
  );
};
