import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { SessionStore } from '../../../core/auth/session.store';
import { errorInterceptor } from '../../../core/http/error.interceptor';
import {
  StubPage,
  label,
  liveRegion,
  provideTestTransloco,
} from '../../auth/testing/auth-test-helpers';
import { SettingsPageComponent } from './settings-page.component';

const LOGOUT_URL = '/api/v1/auth/logout';
const user = { id: 7, login: 'alice', timezone: 'Europe/Kyiv', language: 'en' } as const;

describe('SettingsPageComponent logout', () => {
  let httpTesting: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;

  const logoutButton = () => screen.getByRole('button', { name: label('auth.logout') });

  function nextLogout(): Promise<TestRequest> {
    return vi.waitFor(() => httpTesting.expectOne(LOGOUT_URL));
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'settings', component: SettingsPageComponent },
          { path: 'login', component: StubPage },
        ]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTestTransloco(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    const store = TestBed.inject(SessionStore);
    store.restore().subscribe();
    (await vi.waitFor(() => httpTesting.expectOne('/api/v1/users/me'))).flush(user);
    await vi.waitFor(() => expect(store.status()).toBe('authenticated'));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/settings', SettingsPageComponent);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('keeps the settings heading as the single h1', () => {
    const headings = screen.getAllByRole('heading', { level: 1 });

    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent(label('nav.settings'));
  });

  it('renders a labelled logout button and an empty polite live region', () => {
    expect(logoutButton()).toBeEnabled();
    expect(liveRegion()).toBeEmptyDOMElement();
  });

  it('POSTs /auth/logout when the button is clicked', async () => {
    await userEvent.setup().click(logoutButton());

    const request = await nextLogout();
    expect(request.request.method).toBe('POST');
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('disables the button while the request is in flight', async () => {
    await userEvent.setup().click(logoutButton());
    const request = await nextLogout();

    await vi.waitFor(() => expect(logoutButton()).toBeDisabled());
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('sends a single request when the button is clicked again while loading', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    await user.click(logoutButton());
    const request = await nextLogout();
    await vi.waitFor(() => expect(logoutButton()).toBeDisabled());

    await user.click(logoutButton());

    httpTesting.expectNone(LOGOUT_URL);
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('navigates to /login and ends the session on success', async () => {
    await userEvent.setup().click(logoutButton());
    (await nextLogout()).flush(null, { status: 204, statusText: 'No Content' });

    await vi.waitFor(() => expect(router.url).toBe('/login'));
    expect(TestBed.inject(SessionStore).status()).toBe('anonymous');
  });

  describe('failure', () => {
    async function failLogout(
      code: string,
      status: number,
      headers: Record<string, string> = {},
    ): Promise<void> {
      await userEvent.setup().click(logoutButton());
      (await nextLogout()).flush(
        { error: { code, message: 'Backend message' } },
        { status, statusText: 'Error', headers },
      );
    }

    it('stays on /settings and keeps the session', async () => {
      await failLogout('INTERNAL_ERROR', 500);

      await vi.waitFor(() => expect(logoutButton()).toBeEnabled());
      expect(router.url).toBe('/settings');
      expect(TestBed.inject(SessionStore).status()).toBe('authenticated');
    });

    it('shows the translated error in the polite live region', async () => {
      await failLogout('INTERNAL_ERROR', 500);

      await vi.waitFor(() =>
        expect(liveRegion()).toHaveTextContent(label('errors.INTERNAL_ERROR')),
      );
      expect(screen.queryByText('Backend message')).toBeNull();
    });

    it('shows the request id of a 5xx error through interpolation', async () => {
      await failLogout('INTERNAL_ERROR', 500, { 'X-Request-ID': 'req-55' });

      await vi.waitFor(() =>
        expect(liveRegion()).toHaveTextContent(label('auth.requestId', { requestId: 'req-55' })),
      );
    });

    it('allows retrying after a failure', async () => {
      await failLogout('INTERNAL_ERROR', 500);
      await vi.waitFor(() => expect(logoutButton()).toBeEnabled());

      await userEvent.setup().click(logoutButton());

      (await nextLogout()).flush(null, { status: 204, statusText: 'No Content' });
      await vi.waitFor(() => expect(router.url).toBe('/login'));
    });

    it('clears the previous error when logout is attempted again', async () => {
      await failLogout('INTERNAL_ERROR', 500);
      await vi.waitFor(() => expect(liveRegion()).not.toBeEmptyDOMElement());

      await userEvent.setup().click(logoutButton());

      await vi.waitFor(() => expect(liveRegion()).toBeEmptyDOMElement());
      (await nextLogout()).flush(null, { status: 204, statusText: 'No Content' });
    });

    it('does not show a previous failed-logout error when the page is opened again', async () => {
      await failLogout('INTERNAL_ERROR', 500);
      await vi.waitFor(() => expect(liveRegion()).not.toBeEmptyDOMElement());
      await harness.navigateByUrl('/login');

      await harness.navigateByUrl('/settings', SettingsPageComponent);

      expect(TestBed.inject(SessionStore).error()).toBeNull();
      expect(liveRegion()).toBeEmptyDOMElement();
    });
  });
});
