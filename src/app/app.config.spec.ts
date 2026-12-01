import { FetchBackend, HttpBackend } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NgZone, ɵNoopNgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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

  describe('i18n', () => {
    let httpTesting: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [...appConfig.providers, provideHttpClientTesting()],
      });
      httpTesting = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpTesting.verify());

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
