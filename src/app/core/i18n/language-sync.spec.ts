import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { SessionStore } from '../auth/session.store';
import type { Language } from '../api/models/common/common.enums';
import type { UserResponse } from '../api/models/user/user.interfaces';
import { provideI18n } from './i18n.config';
import { provideLanguageSync } from './language-sync';

function userWith(language: Language): UserResponse {
  return { id: 1, login: 'alice', timezone: 'Europe/Kyiv', language };
}

describe('language sync', () => {
  let httpTesting: HttpTestingController;

  function setup(browserLanguage: string): {
    store: InstanceType<typeof SessionStore>;
    transloco: TranslocoService;
  } {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(browserLanguage);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideLanguageSync(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    return { store: TestBed.inject(SessionStore), transloco: TestBed.inject(TranslocoService) };
  }

  async function restoreAs(
    store: InstanceType<typeof SessionStore>,
    user: UserResponse | null,
  ): Promise<void> {
    store.restore().subscribe();
    const req = httpTesting.expectOne('/api/v1/users/me');
    if (user) {
      req.flush(user);
    } else {
      req.flush(null, { status: 401, statusText: 'Unauthorized' });
    }
    await vi.waitFor(() => expect(store.status()).not.toBe('unknown'));
    TestBed.tick();
  }

  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['uk-UA', 'uk'],
    ['uk', 'uk'],
    ['en-US', 'en'],
    ['de-DE', 'en'],
  ])('uses the browser language %s -> %s before login', (browser, expected) => {
    const { transloco } = setup(browser);

    TestBed.tick();

    expect(transloco.getActiveLang()).toBe(expected);
  });

  it('keeps the browser language while the session is anonymous', async () => {
    const { store, transloco } = setup('uk-UA');

    await restoreAs(store, null);

    expect(store.status()).toBe('anonymous');
    expect(transloco.getActiveLang()).toBe('uk');
  });

  it('switches to the user language when the session becomes authenticated', async () => {
    const { store, transloco } = setup('en-US');

    await restoreAs(store, userWith('uk'));

    expect(store.status()).toBe('authenticated');
    expect(transloco.getActiveLang()).toBe('uk');
  });

  it('prefers the user language over a different browser language', async () => {
    const { store, transloco } = setup('uk-UA');

    await restoreAs(store, userWith('en'));

    expect(transloco.getActiveLang()).toBe('en');
  });

  it('keeps the current language after logout', async () => {
    const { store, transloco } = setup('en-US');
    await restoreAs(store, userWith('uk'));

    store.reset();
    TestBed.tick();

    expect(store.status()).toBe('anonymous');
    expect(transloco.getActiveLang()).toBe('uk');
  });
});
