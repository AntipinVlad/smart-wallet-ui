import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Translation, TranslocoLoader, provideTransloco } from '@jsverse/transloco';
import { screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { BehaviorSubject, Observable, map, of } from 'rxjs';
import en from '../../../../../public/i18n/en.json';
import { routes } from '../../../app.routes';
import { createFakeSession } from '../../../features/auth/testing/auth-test-helpers';
import { SessionStore } from '../../auth/session.store';
import { NAV_COMPACT_QUERY, NAV_EXPANDED_QUERY, NAV_MEDIUM_QUERY } from './shell.component';

function authenticatedSession(): ReturnType<typeof createFakeSession> {
  const session = createFakeSession();
  session.status.set('authenticated');
  return session;
}

class FakeBreakpointObserver {
  private readonly active = new BehaviorSubject<ReadonlySet<string>>(new Set());

  matchOnly(...queries: string[]): void {
    this.active.next(new Set(queries));
  }

  observe(value: string | readonly string[]): Observable<BreakpointState> {
    const queries = typeof value === 'string' ? [value] : [...value];
    return this.active.pipe(
      map((active) => ({
        matches: queries.some((query) => active.has(query)),
        breakpoints: Object.fromEntries(queries.map((query) => [query, active.has(query)])),
      })),
    );
  }

  isMatched(value: string | readonly string[]): boolean {
    const queries = typeof value === 'string' ? [value] : [...value];
    return queries.some((query) => this.active.value.has(query));
  }
}

class EnglishLoader implements TranslocoLoader {
  getTranslation(): Observable<Translation> {
    return of(en as Translation);
  }
}

function label(key: string): string {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      en,
    );
  if (typeof value !== 'string') {
    throw new Error(`Missing en translation: ${key}`);
  }
  return value;
}

const NAV_ITEMS = [
  { key: 'nav.dashboard', url: '/' },
  { key: 'nav.wallets', url: '/wallets' },
  { key: 'nav.operations', url: '/operations' },
  { key: 'nav.analytics', url: '/analytics' },
  { key: 'nav.settings', url: '/settings' },
] as const;

const MODE_QUERY = {
  bottom: NAV_COMPACT_QUERY,
  rail: NAV_MEDIUM_QUERY,
  extended: NAV_EXPANDED_QUERY,
} as const;

describe('ShellComponent', () => {
  let breakpoints: FakeBreakpointObserver;
  let harness: RouterTestingHarness;

  async function open(url: string): Promise<void> {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
  }

  function navigation(): HTMLElement {
    return screen.getByRole('navigation', { name: label('nav.label') });
  }

  beforeEach(async () => {
    breakpoints = new FakeBreakpointObserver();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideTransloco({
          config: { availableLangs: ['en'], defaultLang: 'en', prodMode: true },
          loader: EnglishLoader,
        }),
        { provide: BreakpointObserver, useValue: breakpoints },
        { provide: SessionStore, useValue: authenticatedSession() },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  describe('breakpoint queries', () => {
    it('defines the compact, medium and expanded queries', () => {
      expect(NAV_COMPACT_QUERY).toBe('(max-width: 599.98px)');
      expect(NAV_MEDIUM_QUERY).toBe('(min-width: 600px) and (max-width: 1239.98px)');
      expect(NAV_EXPANDED_QUERY).toBe('(min-width: 1240px)');
    });
  });

  describe('navigation modes', () => {
    it('shows the bottom bar when no query matches', async () => {
      await open('/');

      expect(navigation()).toHaveAttribute('data-nav-mode', 'bottom');
    });

    it.each(['bottom', 'rail', 'extended'] as const)(
      'shows the %s navigation for its viewport query',
      async (mode) => {
        breakpoints.matchOnly(MODE_QUERY[mode]);
        await open('/');

        expect(navigation()).toHaveAttribute('data-nav-mode', mode);
      },
    );

    it.each(['bottom', 'rail', 'extended'] as const)(
      'renders a single navigation landmark in %s mode',
      async (mode) => {
        breakpoints.matchOnly(MODE_QUERY[mode]);
        await open('/');

        expect(screen.getAllByRole('navigation')).toHaveLength(1);
      },
    );

    it('switches the mode when the viewport changes', async () => {
      breakpoints.matchOnly(NAV_COMPACT_QUERY);
      await open('/');

      breakpoints.matchOnly(NAV_EXPANDED_QUERY);
      await harness.fixture.whenStable();

      expect(navigation()).toHaveAttribute('data-nav-mode', 'extended');
    });

    it('shows the app name only in the extended rail', async () => {
      breakpoints.matchOnly(NAV_MEDIUM_QUERY);
      await open('/');
      expect(within(navigation()).queryByText(label('common.appName'))).toBeNull();

      breakpoints.matchOnly(NAV_EXPANDED_QUERY);
      await harness.fixture.whenStable();
      expect(within(navigation()).getByText(label('common.appName'))).toBeVisible();
    });

    it.each(['bottom', 'extended'] as const)(
      'shows item labels as text in %s mode',
      async (mode) => {
        breakpoints.matchOnly(MODE_QUERY[mode]);
        await open('/');

        for (const { key } of NAV_ITEMS) {
          expect(within(navigation()).getByText(label(key))).toBeVisible();
        }
      },
    );

    it('keeps item labels accessible but not visible text in the rail', async () => {
      breakpoints.matchOnly(NAV_MEDIUM_QUERY);
      await open('/');

      for (const { key } of NAV_ITEMS) {
        expect(within(navigation()).getByRole('link', { name: label(key) })).toBeInTheDocument();
        expect(within(navigation()).queryByText(label(key))).toBeNull();
      }
    });
  });

  describe('navigation items', () => {
    it.each(['bottom', 'rail', 'extended'] as const)(
      'lists the five destinations with an icon in %s mode',
      async (mode) => {
        breakpoints.matchOnly(MODE_QUERY[mode]);
        await open('/');

        const links = within(navigation()).getAllByRole('link');
        expect(links.map((link) => link.getAttribute('href'))).toEqual(
          NAV_ITEMS.map((item) => item.url),
        );
        for (const link of links) {
          expect(link.querySelector('mat-icon')).not.toBeNull();
        }
      },
    );
  });

  describe('active item', () => {
    function current(): string[] {
      return within(navigation())
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
        .map((link) => link.getAttribute('href') ?? '');
    }

    it('marks only Dashboard on the root url', async () => {
      await open('/');

      expect(current()).toEqual(['/']);
    });

    it.each(NAV_ITEMS.slice(1))('marks only $key on $url', async ({ url }) => {
      await open(url);

      expect(current()).toEqual([url]);
    });

    it('keeps a feature item active when the url has a query string', async () => {
      await open('/operations?wallet_id=1');

      expect(current()).toEqual(['/operations']);
    });
  });

  describe('pages', () => {
    it.each(NAV_ITEMS)('renders the translated $key as the page heading', async ({ key, url }) => {
      await open(url);

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(label(key));
    });

    it('renders the page inside the main landmark', async () => {
      await open('/wallets');

      expect(within(screen.getByRole('main')).getByRole('heading', { level: 1 })).toHaveTextContent(
        label('nav.wallets'),
      );
    });

    it('navigates and updates the heading when a nav item is clicked', async () => {
      await open('/');
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(label('nav.dashboard'));

      await userEvent.click(
        within(navigation()).getByRole('link', { name: label('nav.analytics') }),
      );

      expect(
        await screen.findByRole('heading', { level: 1, name: label('nav.analytics') }),
      ).toBeInTheDocument();
    });
  });
});
