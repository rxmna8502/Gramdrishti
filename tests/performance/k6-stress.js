/*
 * GramDristi Sovereign Platform - Production k6 Stress Test
 * Tagline: Insight Beyond the Obvious.
 * Purpose: Simulates high concurrent load on civic grievance intake and real-time telemetry.
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<2500'],
  },
};

const SECTORS = ['water', 'energy', 'irrigation', 'roads'];

export default function () {
  const baseUrl = __ENV.BASE_URL || 'http://localhost:8080';
  const sector = SECTORS[Math.floor(Math.random() * SECTORS.length)];

  const payload = JSON.stringify({
    citizenName: `Citizen ${__VU}-${__ITER}`,
    citizenPhone: `94401${String(10000 + (__VU * 10) + __ITER).slice(-5)}`,
    village: 'Vemulawada',
    ward: 'Ward 02',
    district: 'Rajanna Sircilla',
    category: sector,
    infraTitle: `Civic Asset ${sector.toUpperCase()}`,
    description: `Stress load test report VU ${__VU} iteration ${__ITER}`,
    latitude: 18.4721,
    longitude: 78.8682,
    priority: 'Normal',
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
  };

  const res = http.post(`${baseUrl}/api/v1/grievances`, payload, params);

  check(res, {
    'grievance created successfully': (r) => r.status === 200 || r.status === 201,
  });

  sleep(0.5);
}
