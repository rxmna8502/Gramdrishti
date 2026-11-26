import { NextRequest, NextResponse } from 'next/server';
import {
  clearAuthCookies,
  forwardClientHeaders,
  requireAdminSession,
  setAuthCookies,
} from '../../../lib/admin-auth';

const CORE_BACKEND_URL = process.env.CORE_BACKEND_URL || 'http://core-backend:8080';
const AI_INFERENCE_URL = process.env.AI_INFERENCE_SERVICE_URL || 'http://ai-inference-service:8101';
const RAG_SERVICE_URL = process.env.RAG_SERVICE_URL || 'http://rag-service:8102';
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const QDRANT_URL = process.env.QDRANT_URL || 'http://qdrant:6333';
const MAILPIT_URL = process.env.MAILPIT_URL || 'http://mailpit:8025';
const WEB_PORTAL_URL = process.env.WEB_PORTAL_URL || 'http://web-portal:3000';

interface AuditCheck {
  id: string;
  subsystem: string;
  component: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  latencyMs: number;
  message: string;
}

export async function POST(req?: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) {
    const denied = NextResponse.json({ error: auth.error }, { status: auth.status });
    if (auth.status === 401) clearAuthCookies(denied);
    return denied;
  }

  const startAll = Date.now();
  const checks: AuditCheck[] = [];

  const runCheck = async (
    id: string,
    subsystem: string,
    component: string,
    fn: () => Promise<{ status: 'PASS' | 'WARN' | 'FAIL'; message: string }>,
  ) => {
    const start = Date.now();
    try {
      const res = await fn();
      checks.push({
        id,
        subsystem,
        component,
        status: res.status,
        latencyMs: Date.now() - start,
        message: res.message,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      checks.push({
        id,
        subsystem,
        component,
        status: 'FAIL',
        latencyMs: Date.now() - start,
        message: `Probe failed: ${msg}`,
      });
    }
  };

  await Promise.all([
    // 1. Spring Boot Actuator
    runCheck('actuator', 'Core Backend', 'Actuator Health', async () => {
      const res = await fetch(`${CORE_BACKEND_URL}/actuator/health`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === 'UP') {
        return { status: 'PASS', message: 'Spring Boot 21 system actuator is UP' };
      }
      return { status: 'WARN', message: `Actuator returned status ${data.status || res.status}` };
    }),

    // 2. Relational Grievance Store
    runCheck('grievances', 'Data Layer', 'PostgreSQL Grievances', async () => {
      const res = await fetch(`${CORE_BACKEND_URL}/api/v1/grievances`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        const count = data.data?.content?.length || 0;
        return {
          status: 'PASS',
          message: `PostgreSQL connection verified (${count} active grievances)`,
        };
      }
      return { status: 'FAIL', message: `Grievances API returned HTTP ${res.status}` };
    }),

    // 3. Work Orders Engine
    runCheck('work-orders', 'Data Layer', 'Work Orders Engine', async () => {
      const res = await fetch(`${CORE_BACKEND_URL}/api/v1/work-orders`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        const count = data.data?.content?.length || 0;
        return {
          status: 'PASS',
          message: `Work order store verified (${count} active engineering work orders)`,
        };
      }
      return { status: 'FAIL', message: `Work orders API returned HTTP ${res.status}` };
    }),

    // 4. Security & Identity
    runCheck('identity', 'Security & Auth', 'Email Challenge Service', async () => {
      const res = await fetch(`${CORE_BACKEND_URL}/api/v1/auth/email/capabilities`, {
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        return {
          status: 'PASS',
          message: `Email passwordless challenge active (Registration: ${data.data?.registrationEnabled})`,
        };
      }
      return { status: 'FAIL', message: `Identity capabilities probe returned HTTP ${res.status}` };
    }),

    // 5. AI Inference Service
    runCheck('ai-inference', 'AI Inference', 'FastAPI Sovereign Proxy', async () => {
      const res = await fetch(`${AI_INFERENCE_URL}/health/ready`, { cache: 'no-store' });
      if (res.ok) {
        return { status: 'PASS', message: 'AI inference proxy service online' };
      }
      return { status: 'FAIL', message: `AI proxy returned HTTP ${res.status}` };
    }),

    // 6. Sovereign Ollama Models
    runCheck('ollama-models', 'Sovereign AI', 'Ollama Model Repository', async () => {
      const res = await fetch(`${OLLAMA_URL}/api/tags`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      const names = (data.models || []).map((m: { name: string }) => m.name);
      const hasQwen = names.some((n: string) => n.includes('qwen'));
      const hasMoon = names.some((n: string) => n.includes('moondream'));
      if (hasQwen && hasMoon) {
        return { status: 'PASS', message: `Loaded: ${names.join(', ')}` };
      }
      return { status: 'WARN', message: `Partial models loaded: ${names.join(', ')}` };
    }),

    // 7. Vector RAG FastEmbed
    runCheck('rag-service', 'Vector RAG', 'FastEmbed Semantic Engine', async () => {
      const res = await fetch(`${RAG_SERVICE_URL}/health/ready`, { cache: 'no-store' });
      if (res.ok) {
        return { status: 'PASS', message: 'FastEmbed semantic engine ready' };
      }
      return { status: 'FAIL', message: `RAG service returned HTTP ${res.status}` };
    }),

    // 8. Qdrant Vector Store
    runCheck('qdrant', 'Vector RAG', 'Qdrant Vector DB', async () => {
      const res = await fetch(`${QDRANT_URL}/collections`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      const collections = (data.result?.collections || []).map((c: { name: string }) => c.name);
      if (res.ok) {
        return { status: 'PASS', message: `Collections verified: ${collections.join(', ')}` };
      }
      return { status: 'FAIL', message: `Qdrant returned HTTP ${res.status}` };
    }),

    // 9. Web Portal Edge Health
    runCheck('web-portal', 'Web Portal', 'Next.js Edge Health', async () => {
      const res = await fetch(`${WEB_PORTAL_URL}/api/health`, { cache: 'no-store' });
      if (res.ok) {
        return { status: 'PASS', message: 'Web Portal edge runtime healthy (HTTP 200)' };
      }
      return { status: 'FAIL', message: `Web portal returned HTTP ${res.status}` };
    }),

    // 10. Notifications Spool
    runCheck('notifications', 'Notifications', 'Mailpit Spool Gateway', async () => {
      const res = await fetch(`${MAILPIT_URL}/api/v1/messages`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return {
          status: 'PASS',
          message: `Mailpit event spool connected (${data.total ?? 0} messages)`,
        };
      }
      return { status: 'WARN', message: `Mailpit returned HTTP ${res.status}` };
    }),
  ]);

  const passCount = checks.filter((c) => c.status === 'PASS').length;
  const warnCount = checks.filter((c) => c.status === 'WARN').length;
  const failCount = checks.filter((c) => c.status === 'FAIL').length;

  await fetch(`${CORE_BACKEND_URL}/api/v1/admin/activity/portal-event`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${auth.accessToken}`,
      ...forwardClientHeaders(req),
    },
    body: JSON.stringify({
      eventType: 'ADMIN_DIAGNOSTIC_AUDIT',
      outcome: failCount === 0 ? 'SUCCESS' : 'FAILURE',
      details: `passed=${passCount}; warned=${warnCount}; failed=${failCount}`,
    }),
    cache: 'no-store',
  }).catch(() => {});

  const res = NextResponse.json({
    platform: 'GramDristi',
    tagline: 'Insight Beyond the Obvious.',
    summary: {
      total: checks.length,
      passed: passCount,
      warned: warnCount,
      failed: failCount,
      operationalStatus: failCount === 0 ? '100% OPERATIONAL' : 'DEGRADED',
      totalExecutionTimeMs: Date.now() - startAll,
    },
    checks,
    timestamp: new Date().toISOString(),
  });
  if (auth.refreshedTokens) setAuthCookies(res, auth.refreshedTokens);
  return res;
}
