import { NextRequest, NextResponse } from 'next/server';
import { clearAuthCookies, requireAdminSession, setAuthCookies } from '../../../lib/admin-auth';

const CORE_BACKEND_URL = process.env.CORE_BACKEND_URL || 'http://core-backend:8080';
const AI_INFERENCE_URL = process.env.AI_INFERENCE_SERVICE_URL || 'http://ai-inference-service:8101';
const RAG_SERVICE_URL = process.env.RAG_SERVICE_URL || 'http://rag-service:8102';
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const QDRANT_URL = process.env.QDRANT_URL || 'http://qdrant:6333';
const MAILPIT_URL = process.env.MAILPIT_URL || 'http://mailpit:8025';

interface ServiceProbe {
  name: string;
  url: string;
  status: 'UP' | 'DOWN';
  latencyMs: number;
  details?: unknown;
}

export async function GET(req?: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) {
    const denied = NextResponse.json({ error: auth.error }, { status: auth.status });
    if (auth.status === 401) clearAuthCookies(denied);
    return denied;
  }

  const startTotal = Date.now();
  const authHeaders = { Authorization: `Bearer ${auth.accessToken}` };

  const probe = async (
    name: string,
    url: string,
    useAuth = false,
    timeoutMs = 3000,
  ): Promise<ServiceProbe> => {
    const start = Date.now();
    try {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: useAuth ? authHeaders : undefined,
        cache: 'no-store',
      });
      clearTimeout(id);
      const latencyMs = Date.now() - start;

      let details: unknown = null;
      try {
        details = await res.json();
      } catch {
        // non-json response
      }

      return {
        name,
        url,
        status: res.ok ? 'UP' : 'DOWN',
        latencyMs,
        details,
      };
    } catch {
      return {
        name,
        url,
        status: 'DOWN',
        latencyMs: Date.now() - start,
      };
    }
  };

  const [
    coreBackendProbe,
    grievancesProbe,
    workOrdersProbe,
    aiInferenceProbe,
    ragServiceProbe,
    ollamaProbe,
    qdrantProbe,
    mailpitProbe,
  ] = await Promise.all([
    probe('Core Backend Actuator', `${CORE_BACKEND_URL}/actuator/health`, true),
    probe('PostgreSQL Grievances', `${CORE_BACKEND_URL}/api/v1/grievances`, true),
    probe('Official Work Orders', `${CORE_BACKEND_URL}/api/v1/work-orders`, true),
    probe('AI Inference Service', `${AI_INFERENCE_URL}/health/ready`),
    probe('Vector RAG Service', `${RAG_SERVICE_URL}/health/ready`),
    probe('Ollama Neural Engine', `${OLLAMA_URL}/api/tags`),
    probe('Qdrant Vector Database', `${QDRANT_URL}/collections`),
    probe('Notification / Mailpit Spool', `${MAILPIT_URL}/api/v1/messages`),
  ]);

  const grievancesData = grievancesProbe.details as {
    data?: { content?: unknown[]; page?: { totalElements?: number } };
  } | null;
  const workOrdersData = workOrdersProbe.details as {
    data?: { content?: unknown[]; page?: { totalElements?: number } };
  } | null;
  const ollamaData = ollamaProbe.details as {
    models?: Array<{ name: string; size: number }>;
  } | null;
  const qdrantData = qdrantProbe.details as {
    result?: { collections?: Array<{ name: string }> };
  } | null;
  const mailpitData = mailpitProbe.details as { total?: number } | null;

  const totalGrievances =
    grievancesData?.data?.page?.totalElements ?? (grievancesData?.data?.content?.length || 0);
  const totalWorkOrders =
    workOrdersData?.data?.page?.totalElements ?? (workOrdersData?.data?.content?.length || 0);
  const activeModels = ollamaData?.models?.map((m) => m.name) || [];
  const activeCollections = qdrantData?.result?.collections?.map((c) => c.name) || [];
  const notificationsSpool = mailpitData?.total ?? 0;

  const services = [
    coreBackendProbe,
    grievancesProbe,
    workOrdersProbe,
    aiInferenceProbe,
    ragServiceProbe,
    ollamaProbe,
    qdrantProbe,
    mailpitProbe,
  ];

  const upCount = services.filter((s) => s.status === 'UP').length;
  const allUp = upCount === services.length;

  const res = NextResponse.json({
    platform: 'GramDristi',
    tagline: 'Insight Beyond the Obvious.',
    status: allUp ? 'HEALTHY' : 'DEGRADED',
    healthyServices: upCount,
    totalServices: services.length,
    totalExecutionTimeMs: Date.now() - startTotal,
    kpis: {
      totalGrievances,
      totalWorkOrders,
      activeModelsCount: activeModels.length,
      activeModels,
      activeCollectionsCount: activeCollections.length,
      activeCollections,
      notificationsSpool,
    },
    services,
    grievancesSample: (grievancesData?.data?.content || []).slice(0, 10),
    timestamp: new Date().toISOString(),
  });
  if (auth.refreshedTokens) setAuthCookies(res, auth.refreshedTokens);
  return res;
}
