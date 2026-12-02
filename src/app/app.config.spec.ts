import { FetchBackend, HttpBackend, HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus, Component, NgZone, input, ɵNoopNgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { RouterTestingHarness } from '@angular/router/testing';
import { TRANSLOCO_CONFIG, TranslocoService } from '@jsverse/transloco';
import { Router } from '@angular/router';
import { Actions } from '@ngrx/effects';
import { getRouterSelectors } from '@ngrx/router-store';
import { Store } from '@ngrx/store';
import { StoreDevtools } from '@ngrx/store-devtools';
import { firstValueFrom } from 'rxjs';
import en from '../../public/i18n/en.json';
import uk from '../../public/i18n/uk.json';
import { appConfig } from './app.config';
import { ApiError } from './core/api/api-error';
import { SessionStore } from './core/auth/session.store';
import { THEME_STORAGE_KEY } from './core/layout/theme.service';

describe('appConfig', () => {
  describe('change detection', () => {
    it('runs zoneless without zone.js loaded', () => {
      TestBed.configureTestingModule({ providers: appConfig.providers });

      expect(globalThis).not.toHaveProperty('Zone');
      expect(TestBed.inject(NgZone)).toBeInstanceOf(ɵNoopNgZone);
    });
  });

  describe('state management', () => {
    beforeEach(() => TestBed.configureTestingModule({ providers: appConfig.providers }));

    it('provides the root NgRx store', () => {
      expect(TestBed.inject(Store)).toBeInstanceOf(Store);
    });

    it('provides the root effects actions stream', () => {
      expect(TestBed.inject(Actions)).toBeInstanceOf(Actions);
    });

    it('connects store devtools', () => {
      expect(TestBed.inject(StoreDevtools)).toBeInstanceOf(StoreDevtools);
    });

    it('keeps the current router url in the store', async () => {
      TestBed.configureTestingModule({ providers: [provideHttpClientTesting()] });
      const httpTesting = TestBed.inject(HttpTestingController);
      const done = TestBed.inject(ApplicationInitStatus).donePromise;
      const me = await vi.waitFor(() => httpTesting.expectOne('/api/v1/users/me'));
      me.flush({ id: 1, login: 'alice', timezone: 'Europe/Kyiv', language: 'en' });
      await done;
      const { selectUrl } = getRouterSelectors();
      const url = TestBed.inject(Store).selectSignal(selectUrl);

      await TestBed.inject(Router).navigateByUrl('/?tab=history');

      expect(url()).toBe('/?tab=history');
    });
  });

  describe('http client', () => {
    it('uses the fetch API as http backend', () => {
      TestBed.configureTestingModule({ providers: appConfig.providers });

      expect(TestBed.inject(HttpBackend)).toBeInstanceOf(FetchBackend);
    });
  });

  describe('error interceptor', () => {
    it('turns failed /api/ requests into ApiError', async () => {
      TestBed.configureTestingModule({
        providers: [...appConfig.providers, provideHttpClientTesting()],
      });
      const httpTesting = TestBed.inject(HttpTestingController);
      const result = firstValueFrom(TestBed.inject(HttpClient).get('/api/v1/wallets')).then(
        () => undefined,
        (e: unknown) => e,
      );

      httpTesting
        .expectOne('/api/v1/wallets')
        .flush(
          { error: { code: 'WALLET_NOT_FOUND', message: 'nope' } },
          { status: 404, statusText: 'Not Found' },
        );

      const error = await result;
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).code).toBe('WALLET_NOT_FOUND');
    });
  });

  describe('auth interceptor', () => {
    it('refreshes the session and retries a 401 API request', async () => {
      TestBed.configureTestingModule({
        providers: [...appConfig.providers, provideHttpClientTesting()],
      });
      const httpTesting = TestBed.inject(HttpTestingController);
      const result = firstValueFrom(TestBed.inject(HttpClient).get('/api/v1/wallets'));

      httpTesting
        .expectOne('/api/v1/wallets')
        .flush(
          { error: { code: 'NOT_AUTHENTICATED', message: 'no' } },
          { status: 401, statusText: 'Unauthorized' },
        );
      const refresh = await vi.waitFor(() => httpTesting.expectOne('/api/v1/auth/refresh'));
      refresh.flush(null, { status: 204, statusText: 'No Content' });
      const retry = await vi.waitFor(() => httpTesting.expectOne('/api/v1/wallets'));
      retry.flush({ items: [] });

      expect(await result).toEqual({ items: [] });
    });
  });

  describe('i18n', () => {
    let httpTesting: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [...appConfig.providers, provideHttpClientTesting()],
      });
      httpTesting = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpTesting.match('/api/v1/users/me');
      httpTesting.verify();
    });

    it('supports en and uk with en as default and fallback language', () => {
      const config = TestBed.inject(TRANSLOCO_CONFIG);

      expect(config.availableLangs).toEqual(['en', 'uk']);
      expect(config.defaultLang).toBe('en');
      expect(config.fallbackLang).toBe('en');
      expect(config.reRenderOnLangChange).toBe(true);
    });

    it.each(['en', 'uk'])('loads %s translations from /i18n/<lang>.json', async (lang) => {
      const translation = firstValueFrom(TestBed.inject(TranslocoService).load(lang));

      httpTesting.expectOne(`/i18n/${lang}.json`).flush({ greeting: lang });

      expect(await translation).toEqual({ greeting: lang });
    });

    it('keeps the same keys in every translation file', () => {
      expect(collectKeys(uk)).toEqual(collectKeys(en));
    });
  });

  describe('router', () => {
    @Component({ template: '' })
    class ProbePage {
      readonly q = input<string>();
    }

    afterEach(() => {
      Reflect.deleteProperty(document, 'startViewTransition');
    });

    it('binds query params to component inputs', async () => {
      TestBed.configureTestingModule({ providers: appConfig.providers });
      TestBed.inject(Router).resetConfig([{ path: 'probe', component: ProbePage }]);
      const harness = await RouterTestingHarness.create();

      const page = await harness.navigateByUrl('/probe?q=hello', ProbePage);

      expect(page.q()).toBe('hello');
    });

    it('runs navigations inside a view transition', async () => {
      const startViewTransition = vi.fn((update: () => unknown) => {
        const done = Promise.resolve(update()).then(() => undefined);
        return {
          ready: Promise.resolve(),
          finished: done,
          updateCallbackDone: done,
          skipTransition: () => undefined,
        };
      });
      Object.defineProperty(document, 'startViewTransition', {
        value: startViewTransition,
        configurable: true,
      });
      TestBed.configureTestingModule({ providers: appConfig.providers });
      const router = TestBed.inject(Router);
      router.resetConfig([{ path: 'probe', component: ProbePage }]);

      await router.navigateByUrl('/probe');

      expect(startViewTransition).toHaveBeenCalled();
    });
  });

  describe('icons', () => {
    it('uses Material Symbols Outlined as the default icon font set', () => {
      TestBed.configureTestingModule({ providers: appConfig.providers });

      expect(TestBed.inject(MatIconRegistry).getDefaultFontSetClass()).toEqual([
        'material-symbols-outlined',
      ]);
    });
  });

  describe('shell translations', () => {
    const NAV_KEYS = ['label', 'dashboard', 'wallets', 'operations', 'analytics', 'settings'];
    const dictionaries: Record<string, Record<string, Record<string, unknown> | undefined>> = {
      en,
      uk,
    };

    it.each(['en', 'uk'])('%s has non-empty nav.* labels', (lang) => {
      const nav = dictionaries[lang]['nav'];

      for (const key of NAV_KEYS) {
        expect(nav?.[key], `nav.${key}`).toEqual(expect.any(String));
        expect(nav?.[key], `nav.${key}`).not.toBe('');
      }
    });

    it.each(['en', 'uk'])('%s has common.appName and no other common.* keys', (lang) => {
      const common = dictionaries[lang]['common'];

      expect(common?.['appName']).toEqual(expect.any(String));
      expect(Object.keys(common ?? {})).toEqual(['appName']);
    });
  });

  describe('session restore', () => {
    let httpTesting: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [...appConfig.providers, provideHttpClientTesting()],
      });
      httpTesting = TestBed.inject(HttpTestingController);
    });

    it('waits for GET /users/me before the app is initialised and authenticates on 200', async () => {
      const user = { id: 1, login: 'alice', timezone: 'Europe/Kyiv', language: 'en' };
      let initialised = false;
      const done = TestBed.inject(ApplicationInitStatus).donePromise.then(() => {
        initialised = true;
      });
      const req = httpTesting.expectOne('/api/v1/users/me');
      expect(initialised).toBe(false);

      req.flush(user);
      await done;

      const session = TestBed.inject(SessionStore);
      expect(session.status()).toBe('authenticated');
      expect(session.user()).toEqual(user);
    });

    it('boots anonymous when GET /users/me answers 401', async () => {
      const done = TestBed.inject(ApplicationInitStatus).donePromise;
      const unauthorized = { status: 401, statusText: 'Unauthorized' };
      httpTesting
        .expectOne('/api/v1/users/me')
        .flush({ error: { code: 'NOT_AUTHENTICATED', message: 'no' } }, unauthorized);
      const refresh = await vi.waitFor(() => httpTesting.expectOne('/api/v1/auth/refresh'));
      refresh.flush({ error: { code: 'INVALID_REFRESH_TOKEN', message: 'no' } }, unauthorized);

      await done;

      expect(TestBed.inject(SessionStore).status()).toBe('anonymous');
    });
  });

  describe('language sync', () => {
    it('switches the active language to the restored user language', async () => {
      TestBed.configureTestingModule({
        providers: [...appConfig.providers, provideHttpClientTesting()],
      });
      const httpTesting = TestBed.inject(HttpTestingController);
      const done = TestBed.inject(ApplicationInitStatus).donePromise;
      httpTesting
        .expectOne('/api/v1/users/me')
        .flush({ id: 1, login: 'alice', timezone: 'Europe/Kyiv', language: 'uk' });
      await done;
      TestBed.tick();

      expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('uk');
    });
  });

  describe('theme', () => {
    afterEach(() => {
      localStorage.clear();
      document.documentElement.style.colorScheme = '';
    });

    it('applies the stored theme mode on <html> at app initialisation', async () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'dark');
      TestBed.configureTestingModule({
        providers: [...appConfig.providers, provideHttpClientTesting()],
      });
      const done = TestBed.inject(ApplicationInitStatus).donePromise;
      const httpTesting = TestBed.inject(HttpTestingController);
      const unauthorized = { status: 401, statusText: 'Unauthorized' };
      httpTesting.expectOne('/api/v1/users/me').flush(null, unauthorized);
      const refresh = await vi.waitFor(() => httpTesting.expectOne('/api/v1/auth/refresh'));
      refresh.flush(null, unauthorized);
      await done;
      expect(document.documentElement.style.colorScheme).toBe('dark');
    });
  });
});

function collectKeys(translation: object, prefix = ''): string[] {
  return Object.entries(translation)
    .flatMap(([key, value]) =>
      typeof value === 'object' && value !== null
        ? collectKeys(value, `${prefix}${key}.`)
        : [`${prefix}${key}`],
    )
    .sort();
}
