import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { provideRouter, withComponentInputBinding, withViewTransitions } from '@angular/router';
import { routes } from './app.routes';
import { SessionStore } from './core/auth/session.store';
import { API_INTERCEPTORS } from './core/http/http.config';
import { provideI18n } from './core/i18n/i18n.config';
import { provideLanguageSync } from './core/i18n/language-sync';
import { provideTheme } from './core/layout/theme.service';
import { provideAppState } from './core/state/state.config';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding(), withViewTransitions()),
    provideAppInitializer(() => {
      inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-outlined');
    }),
    provideAppInitializer(() => inject(SessionStore).restore()),
    provideHttpClient(withInterceptors(API_INTERCEPTORS)),
    provideAppState(),
    provideI18n(),
    provideLanguageSync(),
    provideTheme(),
  ],
};
