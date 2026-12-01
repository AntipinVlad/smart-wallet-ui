import { EnvironmentProviders, isDevMode } from '@angular/core';
import { provideEffects } from '@ngrx/effects';
import { provideRouterStore, routerReducer } from '@ngrx/router-store';
import { provideStore } from '@ngrx/store';
import { provideStoreDevtools } from '@ngrx/store-devtools';

const DEVTOOLS_MAX_AGE = 25;

export function provideAppState(): EnvironmentProviders[] {
  return [
    provideStore({ router: routerReducer }),
    provideEffects(),
    provideRouterStore(),
    provideStoreDevtools({
      maxAge: DEVTOOLS_MAX_AGE,
      logOnly: !isDevMode(),
      autoPause: true,
    }),
  ];
}
