/*
 * k6 Progressive Load Test Scenario (5 -> 10 -> 25 Virtual Users)
 * Evaluates throughput, latency distribution (p50/p95/p99), and system reliability.
 * Conservative local thresholds with early stop condition on sustained errors.
 */
import http from 'k6/http';
import { check, group, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '20s', target: 5 },   // Step 1: 5 concurrent VUs
    { duration: '25s', target: 10 },  // Step 2: 10 concurrent VUs
    { duration: '30s', target: 25 },  // Step 3: 25 concurrent VUs peak
    { duration: '10s', target: 0 },   // Step 4: Graceful ramp-down
  ],
  thresholds: {
    // Early stop condition: abort if error rate exceeds 5% sustained
    http_req_failed: [
      { threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '10s' },
    ],
    // Provisional engineering targets for latency
    http_req_duration: ['p(50)<150', 'p(95)<400', 'p(99)<800'],
    checks: ['rate>0.98'],
  },
};

const WEB_BASE = __ENV.WEB_BASE || 'http://host.docker.internal:3000';
const API_BASE = __ENV.API_BASE || 'http://host.docker.internal:8080';

export default function () {
  // Distribute journeys probabilistically across virtual users
  const rand = Math.random();

  if (rand < 0.40) {
    // 40% Public Discovery & Landing Page
    group('01_Public_Landing', () => {
      const res = http.get(`${WEB_BASE}/`);
      check(res, {
        'landing 200': (r) => r.status === 200,
        'landing brand valid': (r) => r.body.includes('GramDrishti'),
        'landing cta visible': (r) => r.body.includes('Enter decision workspace'),
      });
    });
  } else if (rand < 0.65) {
    // 25% Civic Sign-in Route Inspection
    group('02_Signin_Page', () => {
      const res = http.get(`${WEB_BASE}/signin`);
      check(res, {
        'signin 200': (r) => r.status === 200,
        'signin form header': (r) =>
          r.body.includes('Verifying civic access') ||
          r.body.includes('Sign in to GramDrishti.') ||
          r.body.includes('Account sign in'),
      });
    });
  } else if (rand < 0.85) {
    // 20% Health & Readiness Probe
    group('03_Telemetry_Probes', () => {
      const webHealth = http.get(`${WEB_BASE}/api/health`);
      check(webHealth, {
        'web health 200': (r) => r.status === 200,
        'web health payload ok': (r) => {
          try {
            return JSON.parse(r.body).status === 'ok';
          } catch {
            return false;
          }
        },
      });

      const backendHealth = http.get(`${API_BASE}/actuator/health/readiness`);
      check(backendHealth, {
        'backend readiness 200': (r) => r.status === 200,
        'backend status UP': (r) => {
          try {
            return JSON.parse(r.body).status === 'UP';
          } catch {
            return false;
          }
        },
      });
    });
  } else {
    // 15% Synthetic Authentication and Profile Validation
    group('04_Authentication_Workflow', () => {
      const loginPayload = JSON.stringify({
        email: 'field.officer@example.test',
        password: 'test-password',
      });
      const loginRes = http.post(`${API_BASE}/api/v1/auth/login`, loginPayload, {
        headers: { 'Content-Type': 'application/json' },
      });

      let token = null;
      check(loginRes, {
        'auth login 200': (r) => r.status === 200,
        'auth returns token': (r) => {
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
          'user me 200': (r) => r.status === 200,
          'user me role match': (r) => {
            try {
              return JSON.parse(r.body).data?.roles?.includes('FIELD_SURVEYOR');
            } catch {
              return false;
            }
          },
        });
      }
    });
  }

  // Realistic synthetic user think time (500ms - 1000ms)
  sleep(Math.random() * 0.5 + 0.5);
}
