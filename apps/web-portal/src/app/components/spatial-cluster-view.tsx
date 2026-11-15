'use client';

// Purpose: Notion-grade Spatial Cluster View.
// Why it exists: Provides an executive, calm, rural-focused incident map with 50m-250m walking radar.
// Architecture fit: Decoupled cluster diagnostic workspace replacing internal developer pipeline traces.

import React, { useState } from 'react';
import { useTranslation } from '../i18n/context';

export interface LinkedComplaint {
  id: string;
  distanceMeters: number;
  reportedTimeAgo: string;
  summary: string;
  ward: string;
  citizenName?: string;
}

export interface IncidentCluster {
  id: string;
  primaryTitle: string;
  category: string;
  ward: string;
  reportedTimestamp: string;
  linkedComplaints: LinkedComplaint[];
  inferredRootCause: {
    title: string;
    description: string;
    confidencePercent: number;
    aquiferLayer?: string;
  };
  policyAction: {
    schemeName: string;
    budgetCode: string;
    recommendation: string;
  };
}

const DEMO_CLUSTERS: IncidentCluster[] = [
  {
    id: 'CLUST-WTR-2026-04',
    primaryTitle: 'Community Handpump Dry & Handle Cavitating',
    category: 'Drinking Water & Sanitation',
    ward: 'Ward 3 (East Hamlet)',
    reportedTimestamp: '3 hours ago',
    linkedComplaints: [
      {
        id: 'GRD-104921',
        distanceMeters: 65,
        reportedTimeAgo: '1 day ago',
        summary: 'Household tap discharge sputtering with high air volume',
        ward: 'Ward 3',
        citizenName: 'Ramesh Patil',
      },
      {
        id: 'GRD-104882',
        distanceMeters: 140,
        reportedTimeAgo: '2 days ago',
        summary: 'Primary school handpump water muddy with red silt',
        ward: 'Ward 3',
        citizenName: 'Headmaster S. Kale',
      },
      {
        id: 'GRD-104719',
        distanceMeters: 230,
        reportedTimeAgo: '3 days ago',
        summary: 'Agricultural borewell pump drawing dry after 15 minutes',
        ward: 'Ward 2 Border',
        citizenName: 'Kisan Babar',
      },
    ],
    inferredRootCause: {
      title: 'Localized Basalt Aquifer Depletion (Water Table > 420ft)',
      description:
        '3 linked grievances within 230m over 72h report air cavitation, low head pressure, and silt intrusion. Physical probability indicates groundwater table drop below pump suction strainer rather than mechanical failure of individual pump heads.',
      confidencePercent: 94,
      aquiferLayer: 'Tertiary Deccan Basalt Fracture Zone',
    },
    policyAction: {
      schemeName: 'Jal Jeevan Mission (JJM) / MGNREGA Groundwater Recharging Shaft',
      budgetCode: 'JJM-GW-RECHARGE-SEC4',
      recommendation:
        'Halt repetitive piecemeal motor and washer replacements. Sanction community aquifer percolation pit and check-dam desilting under MGNREGA Gram Panchayat Action Plan.',
    },
  },
];

export function SpatialClusterView({
  onSelectCluster,
  canApproveWorkOrders = true,
}: Readonly<{
  onSelectCluster?: (cluster: IncidentCluster) => void;
  canApproveWorkOrders?: boolean;
}>) {
  const { t } = useTranslation();
  const [selectedCluster, setSelectedCluster] = useState<IncidentCluster>(DEMO_CLUSTERS[0]);
  const [showTechnicalAudit, setShowTechnicalAudit] = useState(false);

  return (
    <div style={{ display: 'grid', gap: 20, fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {/* Header */}
      <div style={{ borderBottom: '1px solid #e2ece4', paddingBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <h3 style={{ fontSize: 20, fontWeight: 600, color: '#0f172a', margin: 0 }}>
            {t('common.village_issue_radar', undefined, 'Village Issue Radar & Cluster Intelligence')}
          </h3>
          <span
            style={{
              background: '#f1f5f9',
              border: '1px solid #e2e8f0',
              color: '#475569',
              padding: '3px 10px',
              borderRadius: 4,
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            RADAR: 50m – 250m
          </span>
        </div>
        <p style={{ fontSize: 13, color: '#64748b', margin: 0, lineHeight: 1.5 }}>
          {t(
            'common.cluster_explanation',
            undefined,
            'Automated spatial-temporal aggregation. Nearby complaints within 50m–250m walking radius are grouped to detect underlying root causes.'
          )}
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 340px) 1fr', gap: 20, alignItems: 'start' }}>
        {/* Left: Active Clusters */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            <span>Active Incidents</span>
            <span>{DEMO_CLUSTERS.length} Cluster</span>
          </div>

          {DEMO_CLUSTERS.map((clust) => {
            const isSelected = selectedCluster.id === clust.id;
            return (
              <div
                key={clust.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setSelectedCluster(clust);
                  onSelectCluster?.(clust);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setSelectedCluster(clust);
                    onSelectCluster?.(clust);
                  }
                }}
                style={{
                  background: isSelected ? '#f8fafc' : '#ffffff',
                  border: isSelected ? '1px solid #94a3b8' : '1px solid #e2e8f0',
                  borderLeft: isSelected ? '3px solid #1c3829' : '1px solid #e2e8f0',
                  borderRadius: 6,
                  padding: 14,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.15s ease',
                  boxShadow: isSelected ? '0 1px 3px rgba(0,0,0,0.05)' : 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 11, fontFamily: 'ui-monospace, monospace', color: '#64748b' }}>{clust.id}</span>
                  <span
                    style={{
                      fontSize: 10,
                      background: '#fef2f2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                      padding: '2px 6px',
                      borderRadius: 3,
                      fontWeight: 600,
                    }}
                  >
                    {clust.linkedComplaints.length + 1} LINKED COMPLAINTS
                  </span>
                </div>
                <strong style={{ display: 'block', fontSize: 13, color: '#0f172a', marginBottom: 4, lineHeight: 1.4 }}>
                  {clust.primaryTitle}
                </strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  {clust.ward} · {clust.reportedTimestamp}
                </span>
              </div>
            );
          })}
        </div>

        {/* Right: Dossier */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2ece4',
            borderRadius: 8,
            padding: '20px 24px',
          }}
        >
          {/* Dossier Header */}
          <div style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: 14, marginBottom: 16 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fef2f2', color: '#b91c1c', padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, marginBottom: 6 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ef4444' }} />
              <span>Root Cause Synthesis</span>
            </div>
            <h4 style={{ fontSize: 17, fontWeight: 600, margin: '4px 0 6px 0', color: '#0f172a' }}>
              {selectedCluster.primaryTitle}
            </h4>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              Reported in {selectedCluster.ward} ({selectedCluster.reportedTimestamp})
            </span>
          </div>

          {/* Spatial Tree */}
          <div style={{ marginBottom: 20 }}>
            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', marginBottom: 8, letterSpacing: '0.04em' }}>
              Spatial Proximity Network (50m–250m Immediate Vicinity)
            </span>
            <div style={{ borderLeft: '2px solid #e2e8f0', paddingLeft: 14, marginLeft: 4 }}>
              <div style={{ marginBottom: 12, fontSize: 13, color: '#0f172a', fontWeight: 600 }}>
                <span style={{ color: '#16a34a', marginRight: 6 }}>●</span>
                [Epicenter] {selectedCluster.ward} — {selectedCluster.primaryTitle}
              </div>
              {selectedCluster.linkedComplaints.map((item) => (
                <div key={item.id} style={{ marginBottom: 10, fontSize: 12, lineHeight: 1.5 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                    <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '1px 6px', borderRadius: 3, fontWeight: 600, fontSize: 11 }}>
                      +{item.distanceMeters}m away
                    </span>
                    <span style={{ color: '#64748b' }}>
                      {item.ward} ({item.reportedTimeAgo})
                    </span>
                  </div>
                  <div
                    style={{
                      background: '#f8fafc',
                      borderLeft: '2px solid #cbd5e1',
                      padding: '6px 10px',
                      borderRadius: '0 4px 4px 0',
                      color: '#334155',
                      fontSize: 12,
                    }}
                  >
                    "{item.summary}" — <span style={{ color: '#64748b', fontStyle: 'italic' }}>{item.citizenName}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* AI Root Cause Card */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
              padding: 14,
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#0f172a', letterSpacing: '0.03em' }}>
                AI Grounded Diagnosis
              </span>
              <span
                style={{
                  background: '#f0fdf4',
                  color: '#166534',
                  border: '1px solid #bbf7d0',
                  padding: '2px 8px',
                  borderRadius: 4,
                  fontFamily: 'ui-monospace, monospace',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                {selectedCluster.inferredRootCause.confidencePercent}% COHERENCE
              </span>
            </div>
            <strong style={{ display: 'block', fontSize: 13, color: '#0f172a', marginBottom: 4 }}>
              {selectedCluster.inferredRootCause.title}
            </strong>
            <p style={{ fontSize: 12, color: '#475569', lineHeight: 1.5, margin: 0 }}>
              {selectedCluster.inferredRootCause.description}
            </p>
          </div>

          {/* Policy Recommendation */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
              padding: 16,
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.03em' }}>
                Recommended Scheme & Budget
              </span>
              <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 11, color: '#64748b' }}>
                {selectedCluster.policyAction.budgetCode}
              </span>
            </div>
            <strong style={{ display: 'block', fontSize: 13, color: '#0f172a', marginBottom: 4 }}>
              {selectedCluster.policyAction.schemeName}
            </strong>
            <p style={{ fontSize: 12, color: '#475569', lineHeight: 1.5, margin: '0 0 12px 0' }}>
              {selectedCluster.policyAction.recommendation}
            </p>
            {canApproveWorkOrders ? (
              <button
                type="button"
                onClick={() => alert(`Work order for ${selectedCluster.id} approved and queued for Gram Panchayat execution.`)}
                style={{
                  minHeight: 'auto',
                  padding: '7px 14px',
                  background: '#1c3829',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 5,
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Approve Field Work Order
              </button>
            ) : (
              <span style={{ fontSize: 11, color: '#64748b', fontStyle: 'italic', display: 'inline-block' }}>
                Work order authorization requires Executive or Analyst review privileges.
              </span>
            )}
          </div>

          {/* Technical Audit Details */}
          <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 10 }}>
            <button
              type="button"
              onClick={() => setShowTechnicalAudit(!showTechnicalAudit)}
              style={{
                minHeight: 'auto',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: 11,
                color: '#64748b',
                fontFamily: 'ui-monospace, monospace',
                padding: 0,
              }}
            >
              {showTechnicalAudit ? '[-] Hide Technical Audit Trace' : '[+] Show Technical Audit Trace'}
            </button>
            {showTechnicalAudit && (
              <div
                style={{
                  marginTop: 8,
                  padding: 10,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 6,
                  fontFamily: 'ui-monospace, monospace',
                  fontSize: 11,
                  color: '#64748b',
                  lineHeight: 1.6,
                }}
              >
                <div>Model: gramdrishti-sovereign:0.5b (local edge)</div>
                <div>RAG Citations: JJM-GW-MANUAL-2024 (Sec 4.2), CGWB-DECCAN-AQUIFER-V3</div>
                <div>Spatial Metric: Haversine distance, 50m–250m walking cluster threshold</div>
                <div>Governance ID: GOV-AUDIT-2026-98124</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
