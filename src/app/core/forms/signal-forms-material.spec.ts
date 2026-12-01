import { Component, signal } from '@angular/core';
import { email, form, FormField, required } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

const REQUIRED_MESSAGE = 'Email is required';
const EMAIL_MESSAGE = 'Email is invalid';

@Component({
  selector: 'app-signal-form-host',
  imports: [FormField, MatFormFieldModule, MatInputModule],
  template: `
    <mat-form-field>
      <mat-label>Email</mat-label>
      <input matInput [formField]="contactForm.email" />
      @for (error of contactForm.email().errors(); track error.kind) {
        <mat-error>{{ error.message }}</mat-error>
      }
    </mat-form-field>
  `,
})
class SignalFormHost {
  readonly model = signal({ email: '' });
  readonly contactForm = form(this.model, (path) => {
    required(path.email, { message: REQUIRED_MESSAGE });
    email(path.email, { message: EMAIL_MESSAGE });
  });
}

describe('Signal Forms with Angular Material', () => {
  async function setup() {
    const user = userEvent.setup();
    const { fixture } = await render(SignalFormHost);
    const input = screen.getByRole('textbox', { name: 'Email' });
    return { user, input, host: fixture.componentInstance };
  }

  it('writes typed value into the model signal', async () => {
    const { user, input, host } = await setup();

    await user.type(input, 'owner@wallet.test');

    expect(host.model().email).toBe('owner@wallet.test');
    expect(input).toHaveValue('owner@wallet.test');
  });

  it('shows the required error after the field is touched', async () => {
    const { user, input } = await setup();

    await user.click(input);
    await user.tab();

    expect(await screen.findByText(REQUIRED_MESSAGE)).toBeInTheDocument();
  });

  it('marks the material input invalid for a malformed email', async () => {
    const { user, input } = await setup();

    await user.type(input, 'not-an-email');
    await user.tab();

    expect(await screen.findByText(EMAIL_MESSAGE)).toBeInTheDocument();
    expect(input).toBeInvalid();
  });

  it('shows no errors for a valid email', async () => {
    const { user, input } = await setup();

    await user.type(input, 'owner@wallet.test');
    await user.tab();

    expect(screen.queryByText(REQUIRED_MESSAGE)).not.toBeInTheDocument();
    expect(screen.queryByText(EMAIL_MESSAGE)).not.toBeInTheDocument();
    expect(input).toBeValid();
  });
});
