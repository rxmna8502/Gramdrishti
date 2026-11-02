'use client';

import { FormEvent, useEffect, useState } from 'react';
import { BrandLockup, PRODUCT_BRAND } from './brand';

type Session = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  accessTokenExpiresAt: string;
};
type Challenge = {
  challengeId: string;
  expiresAt: string;
  resendAfterSeconds: number;
  message: string;
};
type Mode = 'password' | 'email' | 'register';

export function AccountAccess({
  apiBase,
  onAuthenticated,
}: Readonly<{
  apiBase: string;
  onAuthenticated: (session: Session) => Promise<void>;
}>) {
  const [mode, setMode] = useState<Mode>('password');
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [registrationEnabled, setRegistrationEnabled] = useState(false);
  const [localInbox, setLocalInbox] = useState(false);
  const [capabilitiesLoaded, setCapabilitiesLoaded] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [organizationCode, setOrganizationCode] = useState('');
  const [challenge, setChallenge] = useState<Challenge>();
  const [code, setCode] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${apiBase}/api/v1/auth/email/capabilities`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('unavailable');
        const body = await response.json();
        setEmailEnabled(body.data.emailCodeEnabled === true);
        setRegistrationEnabled(body.data.registrationEnabled === true);
        setLocalInbox(body.data.localInbox === true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setEmailEnabled(false);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCapabilitiesLoaded(true);
      });
    if (new URLSearchParams(window.location.search).get('reason') === 'session-expired') {
      setNotice('Your session has ended. Sign in again to continue.');
    }
    return () => controller.abort();
  }, [apiBase]);

  useEffect(() => {
    const tick = () => setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [resendAt]);

  async function post<T>(path: string, payload: unknown): Promise<T> {
    const response = await fetch(`${apiBase}/api/v1/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(body.message ?? 'Unable to reach account services. Try again.');
    return body.data;
  }

  async function requestCode() {
    const result = await post<Challenge>(
      `email/${mode === 'register' ? 'register' : 'login'}`,
      mode === 'register'
        ? {
          email: email.trim(),
          username: username.trim(),
          fullName: fullName.trim(),
          password,
          organizationCode: organizationCode.trim(),
        }
        : { email: email.trim() },
    );
    setChallenge(result);
    setCode('');
    setResendAt(Date.now() + result.resendAfterSeconds * 1000);
    setNotice(result.message);
  }

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Request failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await perform(async () => {
      if (challenge) {
        await onAuthenticated(
          await post<Session>('email/verify', { challengeId: challenge.challengeId, code }),
        );
        setPassword('');
        setCode('');
      } else if (mode === 'password') {
        await onAuthenticated(await post<Session>('login', { email: email.trim(), password }));
        setPassword('');
      } else {
        await requestCode();
      }
    });
  }

  function changeMode(next: Mode) {
    setMode(next);
    setChallenge(undefined);
    setCode('');
    setPassword('');
    setError('');
    setNotice('');
  }

  return (
    <main className="civicSignInPage">
      <header className="civicSignInHeader">
        <a className="civicWordmark" href="/" aria-label={PRODUCT_BRAND.name}>
          <BrandLockup />
        </a>
        <a href="/">Public overview</a>
      </header>
      <section className="civicSignInContent">
        <div className="civicSignInContext">
          <p className="civicKicker">Your civic workspace</p>
          <h1>
            {mode === 'register'
              ? 'Start with a verified account.'
              : `Sign in to ${PRODUCT_BRAND.name}.`}
          </h1>
          <p>Bring field observations, supporting evidence, and reviewed decisions together.</p>
          <img
            className="accountFieldImage"
            src="/images/rural-field-evidence-hero.png"
            alt="Field inspection in a rural agricultural landscape"
            width="560"
            height="280"
          />
        </div>
        <form className="civicSignInForm" onSubmit={submit} aria-busy={busy}>
          <div>
            <p className="eyebrow">{challenge ? 'Email verification' : 'Secure access'}</p>
            <h2>
              {challenge
                ? 'Check your inbox'
                : mode === 'register'
                  ? 'Create an account'
                  : 'Account sign in'}
            </h2>
            <p>
              {challenge
                ? `Enter the six-digit code sent to ${email}.`
                : mode === 'register'
                  ? 'Use your work email and organization code.'
                  : 'Welcome back. Continue where you left off.'}
            </p>
          </div>
          {!challenge && (
            <div className="authModeSwitch" aria-label="Sign-in method">
              <button
                type="button"
                aria-pressed={mode === 'password'}
                onClick={() => changeMode('password')}
                disabled={busy}
              >
                Password
              </button>
              <button
                type="button"
                aria-pressed={mode === 'email'}
                onClick={() => changeMode('email')}
                disabled={busy || !emailEnabled}
              >
                Email code
              </button>
              <button
                type="button"
                aria-pressed={mode === 'register'}
                onClick={() => changeMode('register')}
                disabled={busy || !registrationEnabled}
              >
                Register
              </button>
            </div>
          )}
          {error && (
            <div className="civicAuthMessage error" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="civicAuthMessage" role="status">
              {notice}
            </div>
          )}
          {localInbox && mode !== 'password' && (
            <p className="authAvailability">
              Local development: codes arrive in the{' '}
              <a href="http://localhost:8025" target="_blank" rel="noreferrer">
                test inbox
              </a>
              , not your personal mailbox.
            </p>
          )}
          <fieldset disabled={busy} className="accountFields">
            {challenge ? (
              <>
                <label htmlFor="verification-code">Verification code</label>
                <input
                  id="verification-code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                  aria-describedby="code-expiry"
                />
                <small id="code-expiry">
                  Expires at {new Date(challenge.expiresAt).toLocaleTimeString()}. Five incorrect
                  attempts will lock this code.
                </small>
              </>
            ) : (
              <>
                {mode === 'register' && (
                  <>
                    <label htmlFor="full-name">Full name</label>
                    <input
                      id="full-name"
                      autoComplete="name"
                      required
                      maxLength={180}
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                    />
                    <label htmlFor="username">Username</label>
                    <input
                      id="username"
                      autoComplete="username"
                      required
                      maxLength={80}
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                    />
                  </>
                )}
                <label htmlFor="civic-signin-email">Email</label>
                <input
                  id="civic-signin-email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
                {mode !== 'email' && (
                  <>
                    <label htmlFor="civic-signin-password">Password</label>
                    <input
                      id="civic-signin-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      required
                      minLength={mode === 'register' ? 12 : undefined}
                      maxLength={128}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                    <label className="passwordVisibility">
                      <input
                        type="checkbox"
                        checked={showPassword}
                        onChange={(event) => setShowPassword(event.target.checked)}
                      />{' '}
                      Show password
                    </label>
                    {mode === 'register' && <small>Use at least 12 characters.</small>}
                  </>
                )}
                {mode === 'register' && (
                  <>
                    <label htmlFor="organization-code">Organization code</label>
                    <input
                      id="organization-code"
                      required
                      maxLength={120}
                      value={organizationCode}
                      onChange={(event) => setOrganizationCode(event.target.value)}
                    />
                    <small>
                      Ask your administrator for this code. New accounts receive field access;
                      additional permissions need administrator approval.
                    </small>
                  </>
                )}
              </>
            )}
            <button type="submit">
              {busy
                ? 'Please wait...'
                : challenge
                  ? 'Verify and continue'
                  : mode === 'password'
                    ? 'Sign in securely'
                    : 'Send verification code'}
            </button>
          </fieldset>
          {challenge && (
            <div className="authCodeActions">
              <button
                type="button"
                disabled={busy || seconds > 0}
                onClick={() => void perform(requestCode)}
              >
                {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setChallenge(undefined);
                  setCode('');
                  setNotice('');
                  setError('');
                }}
              >
                Change details
              </button>
            </div>
          )}
          {capabilitiesLoaded && !emailEnabled && (
            <p className="authAvailability">
              Email sign-in and registration are not available on this server. You can still use
              your existing password.
            </p>
          )}
        </form>
      </section>
    </main>
  );
}
