/*
 * k6 Smoke Test Scenario (1 Virtual User, Baseline Sanity Check)
 * Verifies core web-portal and backend synthetic endpoints before escalating load.
 */
import http from 'k6/http';
import { check, group, sleep } from 'k6';

export const options = {
  vus: 1,
  duration: '20s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<300', 'p(99)<600'],
    checks: ['rate>0.99'],
  },
};

const WEB_BASE = __ENV.WEB_BASE || 'http://host.docker.internal:3000';
const API_BASE = __ENV.API_BASE || 'http://host.docker.internal:8080';

export default function () {
  // Journey 1: Health Telemetry Probe
  group('01_Health_Probe', () => {
    const res = http.get(`${WEB_BASE}/api/health`);
    check(res, {
      'web health status 200': (r) => r.status === 200,
      'web health json payload': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body.service === 'web-portal' && body.status === 'ok';
        } catch {
          return false;
        }
      },
    });

    const apiRes = http.get(`${API_BASE}/actuator/health/readiness`);
    check(apiRes, {
      'api readiness status 200': (r) => r.status === 200,
      'api readiness status UP': (r) => {
        try {
          return JSON.parse(r.body).status === 'UP';
        } catch {
          return false;
        }
      },
    });
  });

  sleep(1);

  // Journey 2: Public Overview Landing Page
  group('02_Public_Overview', () => {
    const res = http.get(`${WEB_BASE}/`);
    check(res, {
      'landing status 200': (r) => r.status === 200,
      'landing contains brand title': (r) => r.body.includes('GramDrishti'),
      'landing contains decision CTA': (r) => r.body.includes('Enter decision workspace'),
    });
  });

  sleep(1);

  // Journey 3: Civic Sign-in Route
  group('03_Signin_Route', () => {
    const res = http.get(`${WEB_BASE}/signin`);
    check(res, {
      'signin status 200': (r) => r.status === 200,
      'signin contains civic access shell': (r) =>
        r.body.includes('Verifying civic access') ||
        r.body.includes('Sign in to GramDrishti.') ||
        r.body.includes('Account sign in'),
      'signin contains brand lockup': (r) => r.body.includes('GramDrishti'),
    });
  });

  sleep(1);

  // Journey 4: Synthetic Authentication Flow
  group('04_Synthetic_Auth', () => {
    const loginPayload = JSON.stringify({
      email: 'field.officer@example.test',
      password: 'test-password',
    });
    const loginRes = http.post(`${API_BASE}/api/v1/auth/login`, loginPayload, {
      headers: { 'Content-Type': 'application/json' },
    });

    let token = null;
    check(loginRes, {
      'login status 200': (r) => r.status === 200,
      'login returns accessToken': (r) => {
        try {
          const body = JSON.parse(r.body);
          token = body.data?.accessToken;
          return Boolean(token);
        } catch {
          return false;
        }
      },
    });

    if (token) {
      const meRes = http.get(`${API_BASE}/api/v1/users/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      check(meRes, {
        'profile status 200': (r) => r.status === 200,
        'profile has valid role': (r) => {
          try {
            const body = JSON.parse(r.body);
            return body.data?.roles?.includes('FIELD_SURVEYOR');
          } catch {
            return false;
          }
        },
      });
    }
  });

  sleep(1);

  // Journey 5: Error & Recovery Contract
  group('05_Error_Recovery', () => {
    const notFoundRes = http.get(`${WEB_BASE}/_not-found`, {
      responseCallback: http.expectedStatuses(200, 404),
    });
    check(notFoundRes, {
      'not-found status 200 or 404': (r) => r.status === 200 || r.status === 404,
    });
  });

  sleep(1);
}
