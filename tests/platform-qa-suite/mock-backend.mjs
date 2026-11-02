/**
 * Synthetic Backend Mock for Platform QA & Load Testing
 * Provides isolated, in-memory endpoints matching the core-backend API contract.
 * Uses zero external dependencies (Node.js standard library only).
 */
import http from 'node:http';

const PORT = 8080;

const profile = {
  id: 'synthetic-user-qa',
  username: 'field.officer',
  email: 'field.officer@example.test',
  fullName: 'Field Officer QA',
  organizationId: 'e2e-organization',
  organizationCode: 'LOCAL-01',
  roles: ['FIELD_SURVEYOR'],
  permissions: [
    'SURVEY_READ',
    'SURVEY_WRITE',
    'EVIDENCE_READ',
    'RECOMMENDATION_READ',
    'REPORT_READ',
  ],
};

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const path = url.pathname;

  // Auth: login
  if (path === '/api/v1/auth/login' && req.method === 'POST') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        data: {
          accessToken: 'synthetic-jwt-access-token',
          refreshToken: 'synthetic-jwt-refresh-token',
          expiresIn: 3600,
          accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    );
    return;
  }

  // Auth: refresh
  if (path === '/api/v1/auth/refresh' && req.method === 'POST') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        data: {
          accessToken: 'synthetic-refreshed-access-token',
          refreshToken: 'synthetic-jwt-refresh-token',
          expiresIn: 3600,
          accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    );
    return;
  }

  // User Profile: me
  if (path === '/api/v1/users/me' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: profile }));
    return;
  }

  // Auth: Email capabilities
  if (path === '/api/v1/auth/email/capabilities' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: { emailDeliveryConfigured: true } }));
    return;
  }

  // Auth: Logout
  if (path === '/api/v1/auth/logout' && req.method === 'POST') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: { status: 'logged_out' } }));
    return;
  }

  // Actuator health readiness
  if (path === '/actuator/health/readiness' || path === '/actuator/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'UP' }));
    return;
  }

  // Platform deployment status
  if (path === '/api/v1/platform/deployment-status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'DEPLOYED', environment: 'qa-synthetic' }));
    return;
  }

  // Fallback
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Endpoint not found', path }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Synthetic QA Backend Mock listening on http://0.0.0.0:${PORT}`);
});
