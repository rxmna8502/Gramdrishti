// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccountAccess } from '../src/app/components/account-access';

const token = {
  accessToken: 'test-access',
  refreshToken: 'test-refresh',
  expiresIn: 900,
  accessTokenExpiresAt: '2026-09-15T12:00:00Z',
};
function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(status === 200 ? { data } : { message: data }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal('React', React);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock
    .mockReset()
    .mockResolvedValue(response({ emailCodeEnabled: true, registrationEnabled: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function ready(onAuthenticated = vi.fn().mockResolvedValue(undefined)) {
  render(<AccountAccess apiBase="http://backend.test" onAuthenticated={onAuthenticated} />);
  await waitFor(() =>
    expect((screen.getByRole('button', { name: 'Email code' }) as HTMLButtonElement).disabled).toBe(
      false,
    ),
  );
  return onAuthenticated;
}

describe('account access', () => {
  it('signs in with password without attempting automatic registration', async () => {
    const accepted = await ready();
    fetchMock.mockResolvedValue(response(token));
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'reviewer@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'test-only-password' },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Sign in securely' }).closest('form')!);
    await waitFor(() => expect(accepted).toHaveBeenCalledWith(token));
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/register'))).toBe(false);
  });
  it('does not turn failed login into registration', async () => {
    const accepted = await ready();
    fetchMock.mockResolvedValue(response('Invalid email or password', 401));
    fireEvent.submit(screen.getByRole('button', { name: 'Sign in securely' }).closest('form')!);
    await screen.findByRole('alert');
    expect(accepted).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/register'))).toBe(false);
  });
  it('requires an explicit code before creating a signed-in session', async () => {
    const accepted = await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Email code' }));
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'reviewer@example.test' },
    });
    fetchMock.mockResolvedValue(
      response({
        challengeId: 'challenge-test',
        expiresAt: '2026-09-15T12:00:00Z',
        resendAfterSeconds: 60,
        message: 'Code sent.',
      }),
    );
    fireEvent.submit(
      screen.getByRole('button', { name: 'Send verification code' }).closest('form')!,
    );
    await screen.findByLabelText('Verification code');
    expect(accepted).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: /Resend in/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    fetchMock.mockResolvedValue(response(token));
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '123456' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Verify and continue' }).closest('form')!);
    await waitFor(() => expect(accepted).toHaveBeenCalledWith(token));
    const last = fetchMock.mock.calls.at(-1)!;
    expect(last[0]).toBe('http://backend.test/api/v1/auth/email/verify');
    expect(JSON.parse(last[1].body)).toEqual({ challengeId: 'challenge-test', code: '123456' });
  });
  it('registers through the verification endpoint without requesting a privileged role', async () => {
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    for (const [label, value] of [
      ['Full name', 'Field User'],
      ['Username', 'field.user'],
      ['Email', 'field@example.test'],
      ['Password', 'long-test-password'],
      ['Organization code', 'LOCAL-01'],
    ]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fetchMock.mockResolvedValue(
      response({
        challengeId: 'registration-test',
        expiresAt: '2026-09-15T12:00:00Z',
        resendAfterSeconds: 60,
        message: 'Code sent.',
      }),
    );
    fireEvent.submit(
      screen.getByRole('button', { name: 'Send verification code' }).closest('form')!,
    );
    await screen.findByLabelText('Verification code');
    const last = fetchMock.mock.calls.at(-1)!;
    expect(last[0]).toContain('/auth/email/register');
    expect(JSON.parse(last[1].body)).not.toHaveProperty('roles');
  });
  it('leaves password login available when email delivery is not configured', async () => {
    fetchMock.mockResolvedValue(response({ emailCodeEnabled: false, registrationEnabled: false }));
    render(<AccountAccess apiBase="http://backend.test" onAuthenticated={vi.fn()} />);
    await screen.findByText(/Email sign-in and registration are not available/);
    expect((screen.getByRole('button', { name: 'Register' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByRole('button', { name: 'Sign in securely' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });
  it('keeps email sign-in available when registration is disabled', async () => {
    fetchMock.mockResolvedValue(response({ emailCodeEnabled: true, registrationEnabled: false }));
    render(<AccountAccess apiBase="http://backend.test" onAuthenticated={vi.fn()} />);
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Email code' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    expect((screen.getByRole('button', { name: 'Register' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
