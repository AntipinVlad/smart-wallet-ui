import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import type { ApiError } from '../../../core/api/api-error';
import type { ErrorCode } from '../../../core/api/models/error/error.enums';
import { SessionStore } from '../../../core/auth/session.store';
import {
  StubPage,
  apiError,
  createFakeSession,
  label,
  liveRegion,
  provideTestTransloco,
} from '../testing/auth-test-helpers';
import { LoginPageComponent } from './login-page.component';

const CREDENTIALS = { login: 'alice', password: 'secret-pass' };
const VALIDATION_LOGIN_ERROR = apiError({
  code: 'VALIDATION_ERROR',
  status: 422,
  details: [{ field: 'body.login', message: 'Login is not allowed' }],
});

describe('LoginPageComponent', () => {
  let session: ReturnType<typeof createFakeSession>;
  let harness: RouterTestingHarness;
  let router: Router;

  /** The next store.login call ends in `error`, as the real store would publish it. */
  function failWith(error: ApiError): void {
    session.login.mockImplementation(() => {
      session.isLoading.set(false);
      session.error.set(error);
    });
  }

  /** The next store.login call starts a new request: loading, previous error cleared. */
  function startLoadingOnNextCall(): void {
    session.login.mockImplementationOnce(() => {
      session.error.set(null);
      session.isLoading.set(true);
    });
  }

  async function open(url = '/login', user = userEvent.setup()) {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, LoginPageComponent);
    return user;
  }

  const loginInput = () =>
    screen.getByRole('textbox', { name: new RegExp(`^${label('auth.loginLabel')}`) });
  const passwordInput = () => screen.getByLabelText(new RegExp(`^${label('auth.passwordLabel')}`));
  const submitButton = () => screen.getByRole('button', { name: label('auth.signIn') });

  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    await user.type(loginInput(), CREDENTIALS.login);
    await user.type(passwordInput(), CREDENTIALS.password);
    await user.click(submitButton());
  }

  beforeEach(() => {
    session = createFakeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'login', component: LoginPageComponent },
            { path: 'register', component: StubPage },
            { path: 'wallets', component: StubPage },
            { path: '', component: StubPage },
          ],
          withComponentInputBinding(),
        ),
        provideTestTransloco(),
        { provide: SessionStore, useValue: session },
      ],
    });
    router = TestBed.inject(Router);
  });

  describe('layout and accessibility', () => {
    it('renders a single h1 with the translated title', async () => {
      await open();

      const headings = screen.getAllByRole('heading', { level: 1 });
      expect(headings).toHaveLength(1);
      expect(headings[0]).toHaveTextContent(label('auth.loginTitle'));
    });

    it('labels the login and password inputs', async () => {
      await open();

      expect(loginInput()).toBeInTheDocument();
      expect(passwordInput()).toBeInTheDocument();
    });

    it('hides the password by default', async () => {
      await open();

      expect(passwordInput()).toHaveAttribute('type', 'password');
    });

    it('links to the registration page', async () => {
      await open();

      expect(screen.getByRole('link', { name: label('auth.toRegister') })).toHaveAttribute(
        'href',
        '/register',
      );
    });

    it('renders an always-present polite live region for form-level errors', async () => {
      await open();

      expect(liveRegion()).toBeEmptyDOMElement();
    });
  });

  describe('password visibility toggle', () => {
    it('reveals the password and swaps the accessible name', async () => {
      const user = await open();

      await user.click(screen.getByRole('button', { name: label('auth.showPassword') }));

      expect(passwordInput()).toHaveAttribute('type', 'text');
      expect(screen.getByRole('button', { name: label('auth.hidePassword') })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: label('auth.showPassword') })).toBeNull();
    });

    it('hides the password again on the second click', async () => {
      const user = await open();

      await user.click(screen.getByRole('button', { name: label('auth.showPassword') }));
      await user.click(screen.getByRole('button', { name: label('auth.hidePassword') }));

      expect(passwordInput()).toHaveAttribute('type', 'password');
    });

    it('does not submit the form', async () => {
      const user = await open();

      await user.click(screen.getByRole('button', { name: label('auth.showPassword') }));

      expect(session.login).not.toHaveBeenCalled();
    });
  });

  describe('client validation', () => {
    it('shows required errors for both fields and does not call the store', async () => {
      const user = await open();

      await user.click(submitButton());

      expect(await screen.findByText(label('auth.errors.loginRequired'))).toBeInTheDocument();
      expect(screen.getByText(label('auth.errors.passwordRequired'))).toBeInTheDocument();
      expect(session.login).not.toHaveBeenCalled();
    });

    it('moves focus to the first invalid field on a failed submit', async () => {
      const user = await open();

      await user.click(submitButton());

      await vi.waitFor(() => expect(loginInput()).toHaveFocus());
    });

    it('focuses the password when only the password is invalid', async () => {
      const user = await open();
      await user.type(loginInput(), CREDENTIALS.login);

      await user.click(submitButton());

      await vi.waitFor(() => expect(passwordInput()).toHaveFocus());
    });

    it('rejects a login longer than 127 characters', async () => {
      const user = await open();
      await user.click(loginInput());
      await user.paste('a'.repeat(128));
      await user.type(passwordInput(), CREDENTIALS.password);

      await user.click(submitButton());

      expect(await screen.findByText(label('auth.errors.loginMaxLength'))).toBeInTheDocument();
      expect(session.login).not.toHaveBeenCalled();
    });

    it('accepts a login of exactly 127 characters', async () => {
      const user = await open();
      await user.click(loginInput());
      await user.paste('a'.repeat(127));
      await user.type(passwordInput(), CREDENTIALS.password);

      await user.click(submitButton());

      await vi.waitFor(() => expect(session.login).toHaveBeenCalledTimes(1));
    });

    it('marks an invalid field as invalid for assistive technology', async () => {
      const user = await open();

      await user.click(submitButton());

      await vi.waitFor(() => expect(loginInput()).toBeInvalid());
    });
  });

  describe('submitting', () => {
    it('calls SessionStore.login with the entered credentials and the home url by default', async () => {
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(session.login).toHaveBeenCalledWith({ credentials: CREDENTIALS, returnUrl: '/' }),
      );
    });

    it('clears a stale request state of the store when the page is opened', async () => {
      await open();

      expect(session.clearRequest).toHaveBeenCalled();
    });

    it('does not call the store while the form is invalid', async () => {
      const user = await open();
      await user.type(loginInput(), CREDENTIALS.login);

      await user.click(submitButton());

      expect(session.login).not.toHaveBeenCalled();
    });

    it('disables the submit button while the store is loading', async () => {
      const user = await open();
      await user.type(loginInput(), CREDENTIALS.login);
      await user.type(passwordInput(), CREDENTIALS.password);

      session.isLoading.set(true);

      await vi.waitFor(() => expect(submitButton()).toBeDisabled());
      session.isLoading.set(false);
      await vi.waitFor(() => expect(submitButton()).toBeEnabled());
    });

    it('does not call the store again when the disabled button is clicked while loading', async () => {
      const user = await open('/login', userEvent.setup({ pointerEventsCheck: 0 }));
      await user.type(loginInput(), CREDENTIALS.login);
      await user.type(passwordInput(), CREDENTIALS.password);
      session.isLoading.set(true);
      await vi.waitFor(() => expect(submitButton()).toBeDisabled());

      await user.click(submitButton());

      expect(session.login).not.toHaveBeenCalled();
    });

    it('passes a safe returnUrl query parameter to the store', async () => {
      const user = await open('/login?returnUrl=%2Fwallets');

      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(session.login).toHaveBeenCalledWith({
          credentials: CREDENTIALS,
          returnUrl: '/wallets',
        }),
      );
    });

    it.each([
      ['an absolute external url', 'https://evil.example/steal'],
      ['a protocol-relative url', '//evil.example'],
      ['an auth page (redirect loop)', '/login'],
    ])('passes the home url to the store when returnUrl points to %s', async (_name, returnUrl) => {
      const user = await open(`/login?returnUrl=${encodeURIComponent(returnUrl)}`);

      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(session.login).toHaveBeenCalledWith({ credentials: CREDENTIALS, returnUrl: '/' }),
      );
    });

    it('stays on the login page and keeps the button enabled after a failure', async () => {
      failWith(apiError({ code: 'INVALID_CREDENTIALS', status: 401 }));
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() => expect(liveRegion()).not.toBeEmptyDOMElement());
      expect(submitButton()).toBeEnabled();
      expect(router.url).toBe('/login');
    });
  });

  describe('server errors', () => {
    it('shows INVALID_CREDENTIALS from store.error() as a translated form-level message', async () => {
      failWith(apiError({ code: 'INVALID_CREDENTIALS', status: 401 }));
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(liveRegion()).toHaveTextContent(label('errors.INVALID_CREDENTIALS')),
      );
      expect(screen.queryByText('Backend message')).toBeNull();
    });

    it('shows a translated message instead of the raw one for a network error', async () => {
      failWith(
        apiError({ code: 'NETWORK_ERROR', status: 0, message: 'Http failure: 0 Unknown Error' }),
      );
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() => expect(liveRegion()).toHaveTextContent(label('errors.NETWORK_ERROR')));
      expect(screen.queryByText(/Http failure/)).toBeNull();
    });

    it('shows the request id of a 5xx error through interpolation', async () => {
      failWith(apiError({ code: 'INTERNAL_ERROR', status: 500, requestId: 'req-123' }));
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(liveRegion()).toHaveTextContent(label('errors.INTERNAL_ERROR')),
      );
      expect(liveRegion()).toHaveTextContent(label('auth.requestId', { requestId: 'req-123' }));
    });

    it('does not show a request id for a 4xx error', async () => {
      failWith(apiError({ code: 'INVALID_CREDENTIALS', status: 401, requestId: 'req-999' }));
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() => expect(liveRegion()).not.toBeEmptyDOMElement());
      expect(liveRegion()).not.toHaveTextContent('req-999');
    });

    it('falls back to the raw message for an unknown error code', async () => {
      failWith(apiError({ code: 'TEAPOT' as ErrorCode, status: 418, message: 'Teapot says no' }));
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() => expect(liveRegion()).toHaveTextContent('Teapot says no'));
    });

    it('maps a VALIDATION_ERROR detail onto its field with the body. prefix stripped', async () => {
      failWith(VALIDATION_LOGIN_ERROR);
      const user = await open();

      await fillAndSubmit(user);

      expect(await screen.findByText('Login is not allowed')).toBeInTheDocument();
      expect(loginInput()).toBeInvalid();
    });

    it('shows a VALIDATION_ERROR for an unknown field as a form-level message', async () => {
      failWith(
        apiError({
          code: 'VALIDATION_ERROR',
          status: 422,
          details: [{ field: 'body.nickname', message: 'nickname unknown' }],
        }),
      );
      const user = await open();

      await fillAndSubmit(user);

      await vi.waitFor(() =>
        expect(liveRegion()).toHaveTextContent(label('errors.VALIDATION_ERROR')),
      );
      expect(loginInput()).toBeValid();
    });

    it('clears a server field error when the user edits that field', async () => {
      failWith(VALIDATION_LOGIN_ERROR);
      const user = await open();
      await fillAndSubmit(user);
      await screen.findByText('Login is not allowed');

      await user.type(loginInput(), 'x');

      await vi.waitFor(() => expect(screen.queryByText('Login is not allowed')).toBeNull());
    });

    it('clears a server field error when the form is submitted again', async () => {
      failWith(VALIDATION_LOGIN_ERROR);
      const user = await open();
      await fillAndSubmit(user);
      await screen.findByText('Login is not allowed');
      startLoadingOnNextCall();

      await user.click(submitButton());

      await vi.waitFor(() => expect(screen.queryByText('Login is not allowed')).toBeNull());
    });

    it('clears the form-level error when the form is submitted again', async () => {
      failWith(apiError({ code: 'INVALID_CREDENTIALS', status: 401 }));
      const user = await open();
      await fillAndSubmit(user);
      await vi.waitFor(() =>
        expect(liveRegion()).toHaveTextContent(label('errors.INVALID_CREDENTIALS')),
      );
      startLoadingOnNextCall();

      await user.click(submitButton());

      await vi.waitFor(() => expect(liveRegion()).toBeEmptyDOMElement());
    });
  });

  describe('rate limit countdown', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    async function settleUi(): Promise<void> {
      await vi.advanceTimersByTimeAsync(0);
      harness.detectChanges();
    }

    async function tick(seconds: number): Promise<void> {
      await vi.advanceTimersByTimeAsync(seconds * 1000);
      harness.detectChanges();
    }

    async function submitRateLimited(retryAfter: number | null) {
      failWith(apiError({ code: 'RATE_LIMIT_EXCEEDED', status: 429, retryAfter }));
      const user = await open('/login', userEvent.setup({ delay: null }));
      await fillAndSubmit(user);
      await settleUi();
    }

    it('shows the remaining seconds and disables submit until it reaches zero', async () => {
      await submitRateLimited(3);

      expect(liveRegion()).toHaveTextContent(label('auth.rateLimited', { seconds: 3 }));
      expect(submitButton()).toBeDisabled();

      await tick(1);
      expect(liveRegion()).toHaveTextContent(label('auth.rateLimited', { seconds: 2 }));
      expect(submitButton()).toBeDisabled();

      await tick(2);
      expect(submitButton()).toBeEnabled();
    });

    it('shows only the generic rate-limit message and keeps submit enabled without retryAfter', async () => {
      await submitRateLimited(null);

      expect(liveRegion()).toHaveTextContent(label('errors.RATE_LIMIT_EXCEEDED'));
      expect(submitButton()).toBeEnabled();
    });

    it('does not call the store while the countdown is active', async () => {
      await submitRateLimited(3);
      session.login.mockClear();

      await userEvent.setup({ delay: null, pointerEventsCheck: 0 }).click(submitButton());
      await settleUi();

      expect(session.login).not.toHaveBeenCalled();
    });

    it('allows submitting again once the countdown finished', async () => {
      await submitRateLimited(2);
      await tick(2);
      session.login.mockReset();

      await userEvent.setup({ delay: null }).click(submitButton());
      await settleUi();

      expect(session.login).toHaveBeenCalledTimes(1);
    });
  });
});
