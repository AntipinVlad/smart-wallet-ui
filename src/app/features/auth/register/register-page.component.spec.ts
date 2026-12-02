import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoService } from '@jsverse/transloco';
import { screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import type { ApiError } from '../../../core/api/api-error';
import { SessionStore } from '../../../core/auth/session.store';
import {
  StubPage,
  apiError,
  createFakeSession,
  label,
  liveRegion,
  provideTestTransloco,
} from '../testing/auth-test-helpers';
import { RegisterPageComponent } from './register-page.component';

const ZONES = ['Europe/Kyiv', 'Europe/London', 'America/New_York', 'Asia/Tokyo'];
const RESOLVED_ZONE = 'Europe/Kyiv';
const VALID = { login: 'alice', password: 'secret-pass' };

describe('RegisterPageComponent', () => {
  let session: ReturnType<typeof createFakeSession>;
  let harness: RouterTestingHarness;
  let router: Router;

  /** The next store.register call ends in `error`, as the real store would publish it. */
  function failWith(error: ApiError): void {
    session.register.mockImplementation(() => {
      session.isLoading.set(false);
      session.error.set(error);
    });
  }

  function mockZones(supported: string[], resolved: string): void {
    vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue(supported);
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      locale: 'en-US',
      calendar: 'gregory',
      numberingSystem: 'latn',
      timeZone: resolved,
    });
  }

  async function open(options: { lang?: string; user?: ReturnType<typeof userEvent.setup> } = {}) {
    if (options.lang) {
      TestBed.inject(TranslocoService).setActiveLang(options.lang);
    }
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/register', RegisterPageComponent);
    return options.user ?? userEvent.setup();
  }

  const byStart = (key: string) => new RegExp(`^${label(key)}`);
  const loginInput = () => screen.getByRole('textbox', { name: byStart('auth.loginLabel') });
  const passwordInput = () => screen.getByLabelText(byStart('auth.passwordLabel'));
  const timezoneInput = () => screen.getByRole('combobox', { name: byStart('auth.timezoneLabel') });
  const languageSelect = () =>
    screen.getByRole('combobox', { name: byStart('auth.languageLabel') });
  const submitButton = () => screen.getByRole('button', { name: label('auth.createAccount') });

  async function fillValid(user: ReturnType<typeof userEvent.setup>) {
    await user.type(loginInput(), VALID.login);
    await user.type(passwordInput(), VALID.password);
  }

  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    await fillValid(user);
    await user.click(submitButton());
  }

  beforeEach(() => {
    mockZones(ZONES, RESOLVED_ZONE);
    session = createFakeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'register', component: RegisterPageComponent },
          { path: 'login', component: StubPage },
          { path: '', component: StubPage },
        ]),
        provideTestTransloco(),
        { provide: SessionStore, useValue: session },
      ],
    });
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('layout and accessibility', () => {
    it('renders a single h1 with the translated title', async () => {
      await open();

      const headings = screen.getAllByRole('heading', { level: 1 });
      expect(headings).toHaveLength(1);
      expect(headings[0]).toHaveTextContent(label('auth.registerTitle'));
    });

    it('labels every input', async () => {
      await open();

      expect(loginInput()).toBeInTheDocument();
      expect(passwordInput()).toBeInTheDocument();
      expect(timezoneInput()).toBeInTheDocument();
      expect(languageSelect()).toBeInTheDocument();
    });

    it('links to the login page', async () => {
      await open();

      expect(screen.getByRole('link', { name: label('auth.toLogin') })).toHaveAttribute(
        'href',
        '/login',
      );
    });

    it('renders an always-present polite live region for form-level errors', async () => {
      await open();

      expect(liveRegion()).toBeEmptyDOMElement();
    });

    it('offers a password visibility toggle with an accessible name', async () => {
      const user = await open();

      await user.click(screen.getByRole('button', { name: label('auth.showPassword') }));

      expect(passwordInput()).toHaveAttribute('type', 'text');
      expect(screen.getByRole('button', { name: label('auth.hidePassword') })).toBeInTheDocument();
    });
  });

  describe('timezone', () => {
    it('defaults to the browser time zone', async () => {
      await open();

      expect(timezoneInput()).toHaveValue(RESOLVED_ZONE);
    });

    it('adds UTC to the options and uses it when the resolved zone is not in the list', async () => {
      mockZones(ZONES, 'Etc/Unlisted');
      const user = await open();

      expect(timezoneInput()).toHaveValue('UTC');
      await user.clear(timezoneInput());
      await user.click(timezoneInput());
      expect(await screen.findByRole('option', { name: 'UTC' })).toBeInTheDocument();
    });

    it('does not duplicate UTC when the list already contains it', async () => {
      mockZones([...ZONES, 'UTC'], 'UTC');
      const user = await open();

      await user.clear(timezoneInput());
      await user.click(timezoneInput());

      expect(await screen.findAllByRole('option', { name: 'UTC' })).toHaveLength(1);
    });

    it('lists the supported zones in an autocomplete panel', async () => {
      const user = await open();

      await user.clear(timezoneInput());
      await user.click(timezoneInput());

      const options = await screen.findAllByRole('option');
      expect(options.map((option) => option.textContent?.trim())).toEqual(
        expect.arrayContaining(ZONES),
      );
    });

    it('filters the options while typing', async () => {
      const user = await open();

      await user.clear(timezoneInput());
      await user.type(timezoneInput(), 'Lon');

      expect(await screen.findByRole('option', { name: 'Europe/London' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Europe/Kyiv' })).toBeNull();
    });

    it('submits the zone chosen from the options', async () => {
      const user = await open();
      await fillValid(user);

      await user.clear(timezoneInput());
      await user.click(timezoneInput());
      await user.click(await screen.findByRole('option', { name: 'Asia/Tokyo' }));
      await user.click(submitButton());

      await vi.waitFor(() =>
        expect(session.register).toHaveBeenCalledWith(
          expect.objectContaining({ timezone: 'Asia/Tokyo' }),
        ),
      );
    });

    it('requires a value', async () => {
      const user = await open();
      await fillValid(user);
      await user.clear(timezoneInput());

      await user.click(submitButton());

      expect(await screen.findByText(label('auth.errors.timezoneRequired'))).toBeInTheDocument();
      expect(session.register).not.toHaveBeenCalled();
    });

    it('rejects a value that is not in the option list', async () => {
      const user = await open();
      await fillValid(user);
      await user.clear(timezoneInput());
      await user.type(timezoneInput(), 'Mars/Olympus');

      await user.click(submitButton());

      expect(await screen.findByText(label('auth.errors.timezoneInvalid'))).toBeInTheDocument();
      expect(session.register).not.toHaveBeenCalled();
    });
  });

  describe('language', () => {
    it('defaults to the active Transloco language (en)', async () => {
      const user = await open();
      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(session.register).toHaveBeenCalledWith(expect.objectContaining({ language: 'en' })),
      );
    });

    it('defaults to the active Transloco language (uk)', async () => {
      const user = await open({ lang: 'uk' });
      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(session.register).toHaveBeenCalledWith(expect.objectContaining({ language: 'uk' })),
      );
    });

    it('offers exactly uk and en', async () => {
      const user = await open();

      await user.click(languageSelect());

      const options = await screen.findAllByRole('option');
      expect(options.map((option) => option.textContent?.trim()).sort()).toEqual(
        [label('auth.languages.en'), label('auth.languages.uk')].sort(),
      );
    });

    it('submits the chosen language', async () => {
      const user = await open();
      await fillValid(user);

      await user.click(languageSelect());
      await user.click(await screen.findByRole('option', { name: label('auth.languages.uk') }));
      await user.click(submitButton());

      await vi.waitFor(() =>
        expect(session.register).toHaveBeenCalledWith(expect.objectContaining({ language: 'uk' })),
      );
    });
  });

  describe('client validation', () => {
    it('shows required errors and does not call the store', async () => {
      const user = await open();

      await user.click(submitButton());

      expect(await screen.findByText(label('auth.errors.loginRequired'))).toBeInTheDocument();
      expect(screen.getByText(label('auth.errors.passwordRequired'))).toBeInTheDocument();
      expect(session.register).not.toHaveBeenCalled();
    });

    it('moves focus to the first invalid field on a failed submit', async () => {
      const user = await open();

      await user.click(submitButton());

      await vi.waitFor(() => expect(loginInput()).toHaveFocus());
    });

    it('focuses the password when only the password is invalid', async () => {
      const user = await open();
      await user.type(loginInput(), VALID.login);

      await user.click(submitButton());

      await vi.waitFor(() => expect(passwordInput()).toHaveFocus());
    });

    it('rejects a login longer than 127 characters', async () => {
      const user = await open();
      await user.click(loginInput());
      await user.paste('a'.repeat(128));
      await user.type(passwordInput(), VALID.password);

      await user.click(submitButton());

      expect(await screen.findByText(label('auth.errors.loginMaxLength'))).toBeInTheDocument();
      expect(session.register).not.toHaveBeenCalled();
    });

    it('rejects a password shorter than 8 characters', async () => {
      const user = await open();
      await user.type(loginInput(), VALID.login);
      await user.type(passwordInput(), '1234567');

      await user.click(submitButton());

      expect(await screen.findByText(label('auth.errors.passwordMinLength'))).toBeInTheDocument();
      expect(session.register).not.toHaveBeenCalled();
    });

    it('accepts a password of exactly 8 characters', async () => {
      const user = await open();
      await user.type(loginInput(), VALID.login);
      await user.type(passwordInput(), '12345678');

      await user.click(submitButton());

      await vi.waitFor(() => expect(session.register).toHaveBeenCalledTimes(1));
    });

    it('rejects a password longer than 128 characters', async () => {
      const user = await open();
      await user.type(loginInput(), VALID.login);
      await user.click(passwordInput());
      await user.paste('p'.repeat(129));

      await user.click(submitButton());

      expect(await screen.findByText(label('auth.errors.passwordMaxLength'))).toBeInTheDocument();
      expect(session.register).not.toHaveBeenCalled();
    });
  });

  describe('submitting', () => {
    it('calls SessionStore.register with login, password, timezone and language', async () => {
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(session.register).toHaveBeenCalledWith({
          login: VALID.login,
          password: VALID.password,
          timezone: RESOLVED_ZONE,
          language: 'en',
        }),
      );
    });

    it('clears a stale request state of the store when the page is opened', async () => {
      await open();

      expect(session.clearRequest).toHaveBeenCalled();
    });

    it('disables the submit button while the store is loading', async () => {
      const user = await open();
      await fillValid(user);

      session.isLoading.set(true);

      await vi.waitFor(() => expect(submitButton()).toBeDisabled());
      session.isLoading.set(false);
      await vi.waitFor(() => expect(submitButton()).toBeEnabled());
    });

    it('does not call the store when the disabled button is clicked while loading', async () => {
      const user = await open({ user: userEvent.setup({ pointerEventsCheck: 0 }) });
      await fillValid(user);
      session.isLoading.set(true);
      await vi.waitFor(() => expect(submitButton()).toBeDisabled());

      await user.click(submitButton());

      expect(session.register).not.toHaveBeenCalled();
    });

    it('stays on the page and keeps the button enabled after a failure', async () => {
      failWith(apiError({ code: 'INTERNAL_ERROR', status: 500 }));
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() => expect(liveRegion()).not.toBeEmptyDOMElement());
      expect(submitButton()).toBeEnabled();
      expect(router.url).toBe('/register');
    });
  });

  describe('server errors', () => {
    it('maps USER_ALREADY_EXISTS to the login field', async () => {
      failWith(apiError({ code: 'USER_ALREADY_EXISTS', status: 409 }));
      const user = await open();

      await fillAndSubmit(user);

      expect(await screen.findByText(label('errors.USER_ALREADY_EXISTS'))).toBeInTheDocument();
      expect(loginInput()).toBeInvalid();
      expect(liveRegion()).toBeEmptyDOMElement();
    });

    it('clears the USER_ALREADY_EXISTS field error when the login is edited', async () => {
      failWith(apiError({ code: 'USER_ALREADY_EXISTS', status: 409 }));
      const user = await open();
      await fillAndSubmit(user);
      await screen.findByText(label('errors.USER_ALREADY_EXISTS'));

      await user.type(loginInput(), '2');

      await vi.waitFor(() =>
        expect(screen.queryByText(label('errors.USER_ALREADY_EXISTS'))).toBeNull(),
      );
    });

    it('clears the USER_ALREADY_EXISTS field error when the form is submitted again', async () => {
      failWith(apiError({ code: 'USER_ALREADY_EXISTS', status: 409 }));
      const user = await open();
      await fillAndSubmit(user);
      await screen.findByText(label('errors.USER_ALREADY_EXISTS'));
      session.register.mockImplementationOnce(() => {
        session.error.set(null);
        session.isLoading.set(true);
      });

      await user.click(submitButton());

      await vi.waitFor(() =>
        expect(screen.queryByText(label('errors.USER_ALREADY_EXISTS'))).toBeNull(),
      );
    });

    it('maps a VALIDATION_ERROR detail onto the password field', async () => {
      failWith(
        apiError({
          code: 'VALIDATION_ERROR',
          status: 422,
          details: [{ field: 'body.password', message: 'Password is too common' }],
        }),
      );
      const user = await open();

      await fillAndSubmit(user);

      expect(await screen.findByText('Password is too common')).toBeInTheDocument();
      expect(passwordInput()).toBeInvalid();
    });

    it('shows other errors in the live region with a translated message', async () => {
      failWith(apiError({ code: 'INTERNAL_ERROR', status: 500, requestId: 'req-7' }));
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(liveRegion()).toHaveTextContent(label('errors.INTERNAL_ERROR')),
      );
      expect(liveRegion()).toHaveTextContent(label('auth.requestId', { requestId: 'req-7' }));
    });

    it('never shows the raw message of a network error', async () => {
      failWith(
        apiError({ code: 'NETWORK_ERROR', status: 0, message: 'Http failure: 0 Unknown Error' }),
      );
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() => expect(liveRegion()).toHaveTextContent(label('errors.NETWORK_ERROR')));
      expect(screen.queryByText(/Http failure/)).toBeNull();
    });
  });

  describe('rate limit countdown', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('shows the remaining seconds and keeps submit disabled until zero', async () => {
      failWith(apiError({ code: 'RATE_LIMIT_EXCEEDED', status: 429, retryAfter: 2 }));
      const user = await open({ user: userEvent.setup({ delay: null }) });
      await fillAndSubmit(user);
      await vi.advanceTimersByTimeAsync(0);
      harness.detectChanges();

      expect(liveRegion()).toHaveTextContent(label('auth.rateLimited', { seconds: 2 }));
      expect(submitButton()).toBeDisabled();

      await vi.advanceTimersByTimeAsync(2000);
      harness.detectChanges();

      expect(submitButton()).toBeEnabled();
    });
  });
});
