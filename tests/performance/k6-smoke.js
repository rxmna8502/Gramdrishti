/*
 * GramDristi Sovereign Platform - Lightweight Smoke Test
 * Tagline: Insight Beyond the Obvious.
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

export default function () {
  const baseUrl = __ENV.BASE_URL || 'http://localhost:8080';

  const healthRes = http.get(`${baseUrl}/actuator/health/readiness`);
  check(healthRes, {
    'actuator readiness UP': (r) => r.status === 200,
  });

  const telemRes = http.get(`${baseUrl}/api/v1/telemetry/subscribers`);
  check(telemRes, {
    'telemetry subscribers active': (r) => r.status === 200,
  });

  sleep(1);
}
