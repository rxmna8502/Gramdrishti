'use client';

/*
 * GramDristi - Executive Operations Command Center
 * Tagline: Insight Beyond the Obvious.
 * Purpose: Central administrative and operations cockpit providing real-time fleet health,
 * grievance oversight, work order management, sovereign AI telemetry, and diagnostic probes.
 */

import React, { useState, useEffect, useCallback } from 'react';

interface ServiceProbe {
  name: string;
  url: string;
  status: 'UP' | 'DOWN';
  latencyMs: number;
}

interface PlatformStatusData {
  platform: string;
  tagline: string;
  status: 'HEALTHY' | 'DEGRADED';
  healthyServices: number;
  totalServices: number;
  totalExecutionTimeMs: number;
  kpis: {
    totalGrievances: number;
    totalWorkOrders: number;
    activeModelsCount: number;
    activeModels: string[];
    activeCollectionsCount: number;
    activeCollections: string[];
    notificationsSpool: number;
  };
  services: ServiceProbe[];
  grievancesSample: Array<{
    id: string;
    ticketId: string;
    citizenName: string;
    citizenPhone: string;
    village: string;
    ward: string;
    category: string;
    priority: string;
    status: string;
    scheme: string;
    assignedLineman?: {
      name: string;
      phone: string;
    };
    linemanEtaHours?: number;
    createdAt: string;
  }>;
}

interface AuditReport {
  summary: {
    total: number;
    passed: number;
    warned: number;
    failed: number;
    operationalStatus: string;
    totalExecutionTimeMs: number;
  };
  checks: Array<{
    id: string;
    subsystem: string;
    component: string;
    status: 'PASS' | 'WARN' | 'FAIL';
    latencyMs: number;
    message: string;
  }>;
}

export default function AdminPortalPage() {
  const [activeTab, setActiveTab] = useState<'fleet' | 'grievances' | 'ai' | 'audit'>('fleet');
  const [data, setData] = useState<PlatformStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Diagnostic Audit State
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
  const [runningAudit, setRunningAudit] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      setRefreshing(true);
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error('Failed to fetch status:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const triggerAudit = async () => {
    setRunningAudit(true);
    try {
      const res = await fetch('/api/audit', { method: 'POST', cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setAuditReport(json);
        setActiveTab('audit');
      }
    } catch (err) {
      console.error('Failed to run audit:', err);
    } finally {
      setRunningAudit(false);
    }
  };

  useEffect(() => {
    void fetchStatus();
    const interval = setInterval(() => {
      void fetchStatus();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  return (
    <div
      style={{
        background: '#f8fafc',
        color: '#0f172a',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top Header */}
      <header
        style={{
          background: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          padding: '16px 32px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              background: '#166534',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 18,
              letterSpacing: '-0.03em',
            }}
          >
            GD
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                GramDristi
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  background: '#f1f5f9',
                  color: '#475569',
                  padding: '2px 8px',
                  borderRadius: 4,
                  border: '1px solid #cbd5e1',
                }}
              >
                OPERATIONS COMMAND
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b' }}>Insight Beyond the Obvious.</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: data?.status === 'HEALTHY' ? '#f0fdf4' : '#fef2f2',
              color: data?.status === 'HEALTHY' ? '#166534' : '#991b1b',
              border: `1px solid ${data?.status === 'HEALTHY' ? '#bbf7d0' : '#fecaca'}`,
              borderRadius: 20,
              padding: '6px 14px',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: data?.status === 'HEALTHY' ? '#22c55e' : '#ef4444',
              }}
            />
            <span>{data?.status === 'HEALTHY' ? '100% OPERATIONAL' : 'DEGRADED'}</span>
          </div>

          <button
            onClick={() => void fetchStatus()}
            disabled={refreshing}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: 6,
              padding: '8px 14px',
              fontSize: 12,
              fontWeight: 600,
              color: '#334155',
              cursor: refreshing ? 'not-allowed' : 'pointer',
            }}
          >
            {refreshing ? 'Refreshing...' : 'Refresh Telemetry'}
          </button>

          <button
            onClick={() => void triggerAudit()}
            disabled={runningAudit}
            style={{
              background: '#166534',
              border: 'none',
              borderRadius: 6,
              padding: '8px 16px',
              fontSize: 12,
              fontWeight: 700,
              color: '#ffffff',
              cursor: runningAudit ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 4px rgba(22, 101, 52, 0.2)',
            }}
          >
            {runningAudit ? 'Probing Subsystems...' : 'Run Full Diagnostic Audit'}
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main style={{ padding: '32px', maxWidth: 1280, margin: '0 auto', width: '100%' }}>
        {/* KPI Counter Grid */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 16,
            marginBottom: 28,
          }}
        >
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Relational Grievances
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : data?.kpis.totalGrievances ?? 0}
            </div>
            <div style={{ fontSize: 12, color: '#16a34a', marginTop: 4 }}>PostgreSQL persistent store</div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Official Work Orders
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : data?.kpis.totalWorkOrders ?? 0}
            </div>
            <div style={{ fontSize: 12, color: '#2563eb', marginTop: 4 }}>Gram Panchayat Tenders</div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Sovereign Neural Models
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : data?.kpis.activeModelsCount ?? 0}
            </div>
            <div style={{ fontSize: 12, color: '#7c3aed', marginTop: 4 }}>Ollama LLM + Moondream</div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Knowledge Collections
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : data?.kpis.activeCollectionsCount ?? 0}
            </div>
            <div style={{ fontSize: 12, color: '#0891b2', marginTop: 4 }}>Qdrant Vector DB</div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Microservices Healthy
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : `${data?.healthyServices ?? 0}/${data?.totalServices ?? 0}`}
            </div>
            <div style={{ fontSize: 12, color: '#16a34a', marginTop: 4 }}>Spring, FastApi, Kafka, Redis</div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '20px 24px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Notification Spool
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {loading ? '...' : data?.kpis.notificationsSpool ?? 0}
            </div>
            <div style={{ fontSize: 12, color: '#d97706', marginTop: 4 }}>SMS & Mailpit Queue</div>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: 12, borderBottom: '1px solid #cbd5e1', marginBottom: 24 }}>
          <button
            onClick={() => setActiveTab('fleet')}
            style={{
              padding: '10px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'fleet' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'fleet' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Microservice Fleet Topology
          </button>

          <button
            onClick={() => setActiveTab('grievances')}
            style={{
              padding: '10px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'grievances' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'grievances' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            PostgreSQL Grievances & Work Orders
          </button>

          <button
            onClick={() => setActiveTab('ai')}
            style={{
              padding: '10px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'ai' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'ai' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Sovereign Neural Models & Vector RAG
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            style={{
              padding: '10px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'audit' ? '3px solid #166534' : '3px solid transparent',
              color: activeTab === 'audit' ? '#166534' : '#64748b',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span>Diagnostic Audit Console</span>
            {auditReport && (
              <span
                style={{
                  background: auditReport.summary.failed === 0 ? '#dcfce7' : '#fee2e2',
                  color: auditReport.summary.failed === 0 ? '#166534' : '#991b1b',
                  fontSize: 10,
                  padding: '2px 6px',
                  borderRadius: 10,
                  fontWeight: 700,
                }}
              >
                {auditReport.summary.passed}/{auditReport.summary.total}
              </span>
            )}
          </button>
        </div>

        {/* Tab 1: Microservice Fleet Topology */}
        {activeTab === 'fleet' && (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 24,
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            }}
          >
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px 0', color: '#0f172a' }}>
              Platform Service Mesh & Health Status
            </h2>
            <div style={{ display: 'grid', gap: 12 }}>
              {data?.services.map((svc) => (
                <div
                  key={svc.name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 18px',
                    borderRadius: 8,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#1e293b' }}>{svc.name}</div>
                    <div style={{ fontSize: 12, color: '#64748b', fontFamily: 'monospace' }}>{svc.url}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                    <div style={{ fontSize: 12, color: '#475569', fontWeight: 600 }}>{svc.latencyMs} ms</div>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 700,
                        background: svc.status === 'UP' ? '#dcfce7' : '#fee2e2',
                        color: svc.status === 'UP' ? '#166534' : '#991b1b',
                      }}
                    >
                      {svc.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 2: PostgreSQL Grievances & Work Orders */}
        {activeTab === 'grievances' && (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 24,
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                Active Frontline Grievances (Live from PostgreSQL)
              </h2>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                Showing latest {data?.grievancesSample.length} records
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>Ticket</th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>Citizen</th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>Location</th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>Category / Scheme</th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>Priority</th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>Technician</th>
                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700 }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.grievancesSample.map((g) => (
                    <tr key={g.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '12px', fontWeight: 700, fontFamily: 'monospace', color: '#166534' }}>
                        {g.ticketId}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ fontWeight: 600 }}>{g.citizenName}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>+91 {g.citizenPhone}</div>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div>{g.village}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{g.ward}</div>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ textTransform: 'capitalize', fontWeight: 600 }}>{g.category}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{g.scheme}</div>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 700,
                            background:
                              g.priority === 'Emergency'
                                ? '#fee2e2'
                                : g.priority === 'Urgent'
                                ? '#ffedd5'
                                : '#e0f2fe',
                            color:
                              g.priority === 'Emergency'
                                ? '#991b1b'
                                : g.priority === 'Urgent'
                                ? '#9a3412'
                                : '#0369a1',
                          }}
                        >
                          {g.priority}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }}>
                        {g.assignedLineman ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>{g.assignedLineman.name}</div>
                            <div style={{ fontSize: 11, color: '#16a34a' }}>ETA: {g.linemanEtaHours}h</div>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>Unassigned</span>
                        )}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            background: '#f1f5f9',
                            color: '#334155',
                          }}
                        >
                          {g.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Sovereign Neural Models & Vector RAG */}
        {activeTab === 'ai' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 24,
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px 0', color: '#0f172a' }}>
                Ollama Sovereign Neural Weights
              </h2>
              <div style={{ display: 'grid', gap: 12 }}>
                {data?.kpis.activeModels.map((model) => (
                  <div
                    key={model}
                    style={{
                      padding: '12px 16px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 8,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13, fontFamily: 'monospace' }}>{model}</div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        {model.includes('moondream')
                          ? 'Vision Defect Triage (Multimodal)'
                          : model.includes('sovereign')
                          ? 'Grievance Root Cause Synthesis'
                          : 'General Ingestion & Policy Analysis'}
                      </div>
                    </div>
                    <span
                      style={{
                        background: '#dcfce7',
                        color: '#166534',
                        padding: '3px 8px',
                        borderRadius: 4,
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    >
                      ACTIVE ON LOCAL CPU
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 24,
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px 0', color: '#0f172a' }}>
                Qdrant Vector Collections
              </h2>
              <div style={{ display: 'grid', gap: 12 }}>
                {data?.kpis.activeCollections.map((coll) => (
                  <div
                    key={coll}
                    style={{
                      padding: '12px 16px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 8,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13, fontFamily: 'monospace' }}>{coll}</div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>FastEmbed BAAI/bge-small-en-v1.5 embeddings</div>
                    </div>
                    <span
                      style={{
                        background: '#e0f2fe',
                        color: '#0369a1',
                        padding: '3px 8px',
                        borderRadius: 4,
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    >
                      ONLINE (384-DIM)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Diagnostic Audit Console */}
        {activeTab === 'audit' && (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 24,
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                  System Health & Diagnostic Audit Probe Console
                </h2>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  Automated live probes across infrastructure, relational stores, streaming, AI models, and edge PWA
                </div>
              </div>

              <button
                onClick={() => void triggerAudit()}
                disabled={runningAudit}
                style={{
                  background: '#166534',
                  border: 'none',
                  borderRadius: 6,
                  padding: '8px 16px',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#ffffff',
                  cursor: runningAudit ? 'not-allowed' : 'pointer',
                }}
              >
                {runningAudit ? 'Probing...' : 'Re-Run Diagnostic Probes'}
              </button>
            </div>

            {auditReport ? (
              <div>
                <div
                  style={{
                    background: auditReport.summary.failed === 0 ? '#f0fdf4' : '#fef2f2',
                    border: `1px solid ${auditReport.summary.failed === 0 ? '#bbf7d0' : '#fecaca'}`,
                    borderRadius: 8,
                    padding: '16px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 20,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 800,
                        color: auditReport.summary.failed === 0 ? '#166534' : '#991b1b',
                      }}
                    >
                      Diagnostic Probe Summary: {auditReport.summary.operationalStatus}
                    </div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                      Completed in {auditReport.summary.totalExecutionTimeMs} ms — {auditReport.summary.passed} passed,{' '}
                      {auditReport.summary.warned} warned, {auditReport.summary.failed} failed.
                    </div>
                  </div>
                  <div
                    style={{
                      fontSize: 24,
                      fontWeight: 800,
                      color: auditReport.summary.failed === 0 ? '#166534' : '#991b1b',
                    }}
                  >
                    {auditReport.summary.passed}/{auditReport.summary.total}
                  </div>
                </div>

                <div style={{ display: 'grid', gap: 10 }}>
                  {auditReport.checks.map((chk) => (
                    <div
                      key={chk.id}
                      style={{
                        padding: '12px 16px',
                        borderRadius: 6,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            background:
                              chk.status === 'PASS'
                                ? '#dcfce7'
                                : chk.status === 'WARN'
                                ? '#fef3c7'
                                : '#fee2e2',
                            color:
                              chk.status === 'PASS'
                                ? '#166534'
                                : chk.status === 'WARN'
                                ? '#92400e'
                                : '#991b1b',
                          }}
                        >
                          {chk.status}
                        </span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>
                            {chk.subsystem} / {chk.component}
                          </div>
                          <div style={{ fontSize: 12, color: '#475569' }}>{chk.message}</div>
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{chk.latencyMs} ms</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div
                style={{
                  textAlign: 'center',
                  padding: '48px 24px',
                  color: '#64748b',
                  background: '#f8fafc',
                  borderRadius: 8,
                  border: '1px dashed #cbd5e1',
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>No Active Audit Probe Results</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  Click "Run Full Diagnostic Audit" above to probe all 16 microservices and subsystems live.
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
