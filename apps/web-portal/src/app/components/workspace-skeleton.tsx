import React from 'react';

interface WorkspaceSkeletonProps {
  view: string;
}

export function WorkspaceSkeleton({ view }: WorkspaceSkeletonProps) {
  switch (view) {
    case 'Dashboard':
      return <DashboardSkeleton />;
    case 'Survey':
      return <SurveySkeleton />;
    case 'Evidence / RAG':
    case 'Evidence Retrieval':
      return <EvidenceSkeleton />;
    case 'Live Decision Trace':
    case 'AI Analysis':
    case 'Root Cause Analysis':
      return <TraceSkeleton />;
    case 'Recommendations':
      return <RecommendationsSkeleton />;
    case 'Multimodal Evaluation Lab':
    case 'Human Evaluation':
    case 'Model Evaluation':
      return <EvaluationSkeleton />;
    case 'Governance / Dataset':
      return <GovernanceSkeleton />;
    default:
      return <GenericSkeleton />;
  }
}

/** Dashboard / Overview Skeleton */
function DashboardSkeleton() {
  return (
    <div className="dashboardStack skeletonContainer" aria-busy="true" aria-label="Loading Overview">
      {/* Hero Card Skeleton */}
      <div className="dashboardHeroCard">
        <div className="skeletonPulse" style={{ width: 210, height: 22, borderRadius: 4, marginBottom: 14 }} />
        <div className="skeletonPulse" style={{ width: '68%', height: 26, borderRadius: 5, marginBottom: 10 }} />
        <div className="skeletonPulse" style={{ width: '88%', height: 16, borderRadius: 4, marginBottom: 20 }} />
        <div className="heroActionButtons">
          <div className="skeletonPulse" style={{ width: 190, height: 38, borderRadius: 5 }} />
          <div className="skeletonPulse" style={{ width: 180, height: 38, borderRadius: 5 }} />
          <div className="skeletonPulse" style={{ width: 140, height: 38, borderRadius: 5 }} />
          <div className="skeletonPulse" style={{ width: 160, height: 38, borderRadius: 5 }} />
        </div>
      </div>

      {/* 3 Metric KPI Cards Skeleton */}
      <div className="metricCardsGrid">
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="metricCard" style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: '20px 24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div className="skeletonPulse" style={{ width: '55%', height: 14, borderRadius: 4 }} />
              <div className="skeletonPulse" style={{ width: 60, height: 14, borderRadius: 4 }} />
            </div>
            <div className="skeletonPulse" style={{ width: 90, height: 42, borderRadius: 6, marginBottom: 10 }} />
            <div className="skeletonPulse" style={{ width: '80%', height: 13, borderRadius: 4 }} />
          </div>
        ))}
      </div>

      {/* Spatial Cluster Radar & Feed Skeleton */}
      <div style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div className="skeletonPulse" style={{ width: 280, height: 22, borderRadius: 5 }} />
          <div className="skeletonPulse" style={{ width: 110, height: 14, borderRadius: 4 }} />
        </div>
        <div className="skeletonPulse" style={{ width: '75%', height: 14, borderRadius: 4, marginBottom: 20 }} />

        <div className="civicClusterLayout">
          {/* Incidents Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 16px', background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div className="skeletonPulse" style={{ width: 110, height: 13, borderRadius: 4 }} />
                  <div className="skeletonPulse" style={{ width: 90, height: 16, borderRadius: 10 }} />
                </div>
                <div className="skeletonPulse" style={{ width: '80%', height: 16, borderRadius: 4, marginBottom: 8 }} />
                <div className="skeletonPulse" style={{ width: '50%', height: 12, borderRadius: 4 }} />
              </div>
            ))}
          </div>

          {/* Root Cause Dossier Column */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 20, background: '#ffffff' }}>
            <div className="skeletonPulse" style={{ width: 140, height: 18, borderRadius: 4, marginBottom: 14 }} />
            <div className="skeletonPulse" style={{ width: '90%', height: 22, borderRadius: 5, marginBottom: 12 }} />
            <div className="skeletonPulse" style={{ width: '100%', height: 50, borderRadius: 6, marginBottom: 18 }} />
            <div className="skeletonPulse" style={{ width: '100%', height: 70, borderRadius: 6, marginBottom: 18 }} />
            <div className="skeletonPulse" style={{ width: 200, height: 40, borderRadius: 6 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Field Intelligence / Survey Skeleton */
function SurveySkeleton() {
  return (
    <div className="dashboardStack skeletonContainer" aria-busy="true" aria-label="Loading Field Intelligence">
      {/* Sub-tab navigation bar skeleton */}
      <div style={{ display: 'flex', gap: 10, padding: '6px 0 16px', borderBottom: '1px solid #e2ece4' }}>
        {[140, 160, 120, 150].map((width, idx) => (
          <div key={idx} className="skeletonPulse" style={{ width, height: 36, borderRadius: 6 }} />
        ))}
      </div>

      <div className="civicClusterLayout" style={{ marginTop: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} style={{ border: '1px solid #e2ece4', borderRadius: 8, padding: 16, background: '#ffffff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <div className="skeletonPulse" style={{ width: 120, height: 14, borderRadius: 4 }} />
                <div className="skeletonPulse" style={{ width: 70, height: 18, borderRadius: 4 }} />
              </div>
              <div className="skeletonPulse" style={{ width: '70%', height: 18, borderRadius: 4, marginBottom: 10 }} />
              <div className="skeletonPulse" style={{ width: '90%', height: 14, borderRadius: 4 }} />
            </div>
          ))}
        </div>

        <div style={{ border: '1px solid #e2ece4', borderRadius: 8, padding: 22, background: '#ffffff' }}>
          <div className="skeletonPulse" style={{ width: 160, height: 20, borderRadius: 4, marginBottom: 16 }} />
          <div className="skeletonPulse" style={{ width: '100%', height: 160, borderRadius: 8, marginBottom: 16 }} />
          <div className="skeletonPulse" style={{ width: '85%', height: 18, borderRadius: 4, marginBottom: 12 }} />
          <div className="skeletonPulse" style={{ width: '100%', height: 80, borderRadius: 6 }} />
        </div>
      </div>
    </div>
  );
}

/** Evidence / RAG Retrieval Skeleton */
function EvidenceSkeleton() {
  return (
    <div className="dashboardStack skeletonContainer" aria-busy="true" aria-label="Loading Evidence">
      {/* Search / Ingestion Bar */}
      <div style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 20 }}>
        <div className="skeletonPulse" style={{ width: '40%', height: 22, borderRadius: 5, marginBottom: 12 }} />
        <div style={{ display: 'flex', gap: 12 }}>
          <div className="skeletonPulse" style={{ flex: 1, height: 42, borderRadius: 6 }} />
          <div className="skeletonPulse" style={{ width: 120, height: 42, borderRadius: 6 }} />
        </div>
      </div>

      {/* Evidence Document Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <div className="skeletonPulse" style={{ width: 130, height: 15, borderRadius: 4 }} />
              <div className="skeletonPulse" style={{ width: 65, height: 20, borderRadius: 10 }} />
            </div>
            <div className="skeletonPulse" style={{ width: '85%', height: 18, borderRadius: 4, marginBottom: 10 }} />
            <div className="skeletonPulse" style={{ width: '100%', height: 60, borderRadius: 6, marginBottom: 12 }} />
            <div className="skeletonPulse" style={{ width: '50%', height: 12, borderRadius: 4 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** AI Analysis & Live Decision Trace Skeleton */
function TraceSkeleton() {
  return (
    <div className="dashboardStack skeletonContainer" aria-busy="true" aria-label="Loading AI Analysis">
      {/* Telemetry Summary Bar */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
        {['Latency', 'Coherence', 'Grounding', 'Tokens'].map((lbl, idx) => (
          <div key={idx} style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: '16px 18px' }}>
            <div className="skeletonPulse" style={{ width: 70, height: 12, borderRadius: 4, marginBottom: 8 }} />
            <div className="skeletonPulse" style={{ width: 90, height: 28, borderRadius: 5 }} />
          </div>
        ))}
      </div>

      {/* Step by Step Trace Graph */}
      <div style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div className="skeletonPulse" style={{ width: 220, height: 22, borderRadius: 5 }} />
          <div className="skeletonPulse" style={{ width: 100, height: 26, borderRadius: 12 }} />
        </div>
        {[1, 2, 3].map((step) => (
          <div key={step} style={{ borderLeft: '3px solid #cbd5e1', paddingLeft: 18, marginBottom: 20 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
              <div className="skeletonPulse" style={{ width: 75, height: 20, borderRadius: 4 }} />
              <div className="skeletonPulse" style={{ width: 140, height: 15, borderRadius: 4 }} />
            </div>
            <div className="skeletonPulse" style={{ width: '92%', height: 40, borderRadius: 6, marginBottom: 8 }} />
            <div className="skeletonPulse" style={{ width: '45%', height: 12, borderRadius: 4 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Scheme & Policy Recommendations Skeleton */
function RecommendationsSkeleton() {
  return (
    <div className="dashboardStack skeletonContainer" aria-busy="true" aria-label="Loading Recommendations">
      <div style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 22 }}>
        <div className="skeletonPulse" style={{ width: 260, height: 24, borderRadius: 5, marginBottom: 10 }} />
        <div className="skeletonPulse" style={{ width: '70%', height: 16, borderRadius: 4 }} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        {[1, 2, 3].map((i) => (
          <div key={i} style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <div className="skeletonPulse" style={{ width: 140, height: 20, borderRadius: 5 }} />
              <div className="skeletonPulse" style={{ width: 80, height: 22, borderRadius: 10 }} />
            </div>
            <div className="skeletonPulse" style={{ width: '95%', height: 48, borderRadius: 6, marginBottom: 16 }} />
            <div className="skeletonPulse" style={{ width: '60%', height: 14, borderRadius: 4, marginBottom: 20 }} />
            <div className="skeletonPulse" style={{ width: '100%', height: 38, borderRadius: 6 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Evaluation Lab Skeleton */
function EvaluationSkeleton() {
  return (
    <div className="dashboardStack skeletonContainer" aria-busy="true" aria-label="Loading Evaluation">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
        {[1, 2, 3].map((i) => (
          <div key={i} style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 20, textAlign: 'center' }}>
            <div className="skeletonPulse" style={{ width: 90, height: 14, borderRadius: 4, margin: '0 auto 12px' }} />
            <div className="skeletonPulse" style={{ width: 60, height: 60, borderRadius: '50%', margin: '0 auto 12px' }} />
            <div className="skeletonPulse" style={{ width: 110, height: 16, borderRadius: 4, margin: '0 auto' }} />
          </div>
        ))}
      </div>

      <div style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 22 }}>
        <div className="skeletonPulse" style={{ width: 200, height: 22, borderRadius: 5, marginBottom: 16 }} />
        {[1, 2, 3, 4].map((i) => (
          <div key={i} style={{ display: 'flex', gap: 14, padding: '12px 0', borderBottom: '1px solid #f1f5f9' }}>
            <div className="skeletonPulse" style={{ width: '35%', height: 16, borderRadius: 4 }} />
            <div className="skeletonPulse" style={{ width: '45%', height: 16, borderRadius: 4 }} />
            <div className="skeletonPulse" style={{ width: '15%', height: 16, borderRadius: 4 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Governance & Audit Trail Skeleton */
function GovernanceSkeleton() {
  return (
    <div className="dashboardStack skeletonContainer" aria-busy="true" aria-label="Loading Governance">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
        {[1, 2, 3].map((i) => (
          <div key={i} style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 18 }}>
            <div className="skeletonPulse" style={{ width: 100, height: 14, borderRadius: 4, marginBottom: 10 }} />
            <div className="skeletonPulse" style={{ width: 80, height: 32, borderRadius: 6 }} />
          </div>
        ))}
      </div>

      <div style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div className="skeletonPulse" style={{ width: 220, height: 22, borderRadius: 5 }} />
          <div className="skeletonPulse" style={{ width: 90, height: 32, borderRadius: 6 }} />
        </div>
        {[1, 2, 3, 4, 5].map((row) => (
          <div key={row} style={{ display: 'flex', gap: 16, padding: '12px 0', borderBottom: '1px solid #f1f5f9' }}>
            <div className="skeletonPulse" style={{ width: 100, height: 14, borderRadius: 4 }} />
            <div className="skeletonPulse" style={{ width: 130, height: 14, borderRadius: 4 }} />
            <div className="skeletonPulse" style={{ flex: 1, height: 14, borderRadius: 4 }} />
            <div className="skeletonPulse" style={{ width: 90, height: 14, borderRadius: 4 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Generic / Secondary Settings & Profile Skeleton */
function GenericSkeleton() {
  return (
    <div className="dashboardStack skeletonContainer" aria-busy="true" aria-label="Loading Workspace View">
      <div style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 22 }}>
        <div className="skeletonPulse" style={{ width: 240, height: 24, borderRadius: 5, marginBottom: 12 }} />
        <div className="skeletonPulse" style={{ width: '60%', height: 16, borderRadius: 4, marginBottom: 24 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {[1, 2, 3].map((i) => (
            <div key={i}>
              <div className="skeletonPulse" style={{ width: 120, height: 14, borderRadius: 4, marginBottom: 8 }} />
              <div className="skeletonPulse" style={{ width: '100%', height: 42, borderRadius: 6 }} />
            </div>
          ))}
          <div className="skeletonPulse" style={{ width: 140, height: 40, borderRadius: 6, marginTop: 8 }} />
        </div>
      </div>
    </div>
  );
}
