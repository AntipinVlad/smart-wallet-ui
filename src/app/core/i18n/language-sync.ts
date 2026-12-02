import { EnvironmentProviders, effect, inject, provideEnvironmentInitializer } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { SessionStore } from '../auth/session.store';
import { browserLanguage } from './i18n.helpers';

export function provideLanguageSync(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const transloco = inject(TranslocoService);
    const session = inject(SessionStore);

    transloco.setActiveLang(browserLanguage());
    effect(() => {
      const user = session.user();
      if (session.isAuthenticated() && user) {
        transloco.setActiveLang(user.language);
      }
    });
  });
}
