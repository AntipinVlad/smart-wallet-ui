import { DOCUMENT } from '@angular/common';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { THEME_STORAGE_KEY, ThemeService, provideTheme } from './theme.service';

describe('ThemeService', () => {
  let html: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    html = TestBed.inject(DOCUMENT).documentElement;
    html.style.colorScheme = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    html.style.colorScheme = '';
  });

  it('uses sw.theme as the storage key', () => {
    expect(THEME_STORAGE_KEY).toBe('sw.theme');
  });

  describe('defaults', () => {
    it('starts in system mode when nothing is stored', () => {
      expect(TestBed.inject(ThemeService).mode()).toBe('system');
    });

    it('falls back to system mode for an invalid stored value', () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'purple');

      expect(TestBed.inject(ThemeService).mode()).toBe('system');
    });
  });

  describe('setMode', () => {
    it.each([
      ['light', 'light'],
      ['dark', 'dark'],
      ['system', 'light dark'],
    ] as const)('applies color-scheme for %s mode', (mode, scheme) => {
      const service = TestBed.inject(ThemeService);

      service.setMode(mode);

      expect(service.mode()).toBe(mode);
      expect(html.style.colorScheme).toBe(scheme);
    });

    it.each(['light', 'dark', 'system'] as const)('persists %s mode', (mode) => {
      TestBed.inject(ThemeService).setMode(mode);

      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(mode);
    });
  });

  describe('restoring', () => {
    it.each([
      ['light', 'light'],
      ['dark', 'dark'],
      ['system', 'light dark'],
    ] as const)('restores and applies stored %s mode on creation', (stored, scheme) => {
      localStorage.setItem(THEME_STORAGE_KEY, stored);

      const service = TestBed.inject(ThemeService);

      expect(service.mode()).toBe(stored);
      expect(html.style.colorScheme).toBe(scheme);
    });
  });

  describe('storage failures', () => {
    it('does not throw when the localStorage accessor throws', () => {
      vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError');
      });

      const service = TestBed.inject(ThemeService);
      expect(service.mode()).toBe('system');

      expect(() => service.setMode('dark')).not.toThrow();
      expect(service.mode()).toBe('dark');
      expect(html.style.colorScheme).toBe('dark');
    });

    it('defaults to system and does not throw when getItem throws', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('read failed');
      });

      const service = TestBed.inject(ThemeService);

      expect(service.mode()).toBe('system');
      expect(html.style.colorScheme).toBe('light dark');
    });

    it('still applies the mode when setItem throws', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('quota', 'QuotaExceededError');
      });
      const service = TestBed.inject(ThemeService);

      expect(() => service.setMode('light')).not.toThrow();
      expect(service.mode()).toBe('light');
      expect(html.style.colorScheme).toBe('light');
    });
  });
});

describe('provideTheme', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.style.colorScheme = '';
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.style.colorScheme = '';
  });

  it('applies the stored mode on <html> during app initialisation', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    TestBed.configureTestingModule({ providers: [provideTheme()] });

    await TestBed.inject(ApplicationInitStatus).donePromise;

    expect(TestBed.inject(DOCUMENT).documentElement.style.colorScheme).toBe('dark');
  });
});
