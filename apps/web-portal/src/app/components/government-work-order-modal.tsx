'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';

export type WorkOrderDetails = {
  orderId: string;
  ticketId: string;
  assetTag: string;
  infraTitle: string;
  scheme: string;
  location: string;
  district: string;
  coordinates: string;
  complainantName: string;
  complainantPhone: string;
  aiRootCause: string;
  assignedContractor: string;
  contractorPhone: string;
  slaHours: number;
  approvedBy: string;
  totalBudget: number;
  budgetBreakdown: Array<{ item: string; cost: number }>;
  issuedDate?: string;
};

export function GovernmentWorkOrderModal({
  workOrder,
  onClose,
}: {
  workOrder: WorkOrderDetails | null;
  onClose: () => void;
}) {
  const [copiedHash, setCopiedHash] = useState(false);

  if (!workOrder) return null;

  const verificationHash = `GD-VERIFY-SHA256-${workOrder.orderId}-${workOrder.ticketId}-APPROVED-GOV-IN`;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const trackingUrl = `${origin}/report?ticket=${workOrder.ticketId}`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(
    trackingUrl
  )}`;

  const handleCopyHash = () => {
    navigator.clipboard.writeText(verificationHash);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2500);
  };

  const handlePrint = () => {
    window.print();
  };

  const modalOverlay = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="work-order-title"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(6px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          color: '#1E293B',
          borderRadius: '12px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          maxWidth: '840px',
          width: '100%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          border: '1px solid #CBD5E1',
          overflow: 'hidden',
        }}
      >
        {/* Top Control Bar (Hidden during print) */}
        <div
          className="no-print"
          style={{
            backgroundColor: '#0F172A',
            color: '#FFFFFF',
            padding: '0.85rem 1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #334155',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                backgroundColor: '#B7A16A',
                color: '#173D32',
                padding: '0.2rem 0.6rem',
                borderRadius: '4px',
              }}
            >
              Official Public Tender
            </span>
            <span style={{ fontSize: '0.9rem', color: '#94A3B8', fontWeight: 500 }}>
              Work Order #{workOrder.orderId}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              type="button"
              onClick={handleCopyHash}
              style={{
                padding: '0.45rem 0.9rem',
                fontSize: '0.82rem',
                fontWeight: 600,
                borderRadius: '6px',
                border: '1px solid #475569',
                backgroundColor: '#1E293B',
                color: '#F8FAFC',
                cursor: 'pointer',
              }}
            >
              {copiedHash ? 'Hash Copied!' : 'Copy Verification Hash'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              style={{
                padding: '0.45rem 1.1rem',
                fontSize: '0.82rem',
                fontWeight: 600,
                borderRadius: '6px',
                border: 'none',
                backgroundColor: '#173D32',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.45rem 0.8rem',
                fontSize: '0.85rem',
                borderRadius: '6px',
                border: '1px solid #475569',
                backgroundColor: 'transparent',
                color: '#94A3B8',
                cursor: 'pointer',
              }}
            >
              Close
            </button>
          </div>
        </div>

        {/* Printable Official Government Work Order Body */}
        <div
          id="official-work-order-document"
          style={{
            padding: '2.5rem',
            overflowY: 'auto',
            lineHeight: 1.5,
          }}
        >
          {/* Government Letterhead Header */}
          <div
            style={{
              textAlign: 'center',
              borderBottom: '3px double #173D32',
              paddingBottom: '1.25rem',
              marginBottom: '1.5rem',
            }}
          >
            <p
              style={{
                fontSize: '0.85rem',
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: '#64748B',
                margin: 0,
              }}
            >
              Government of India &bull; Ministry of Panchayati Raj &bull; State Rural Engineering Directorate
            </p>
            <h1
              id="work-order-title"
              style={{
                fontSize: '1.45rem',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: '#173D32',
                margin: '0.35rem 0 0.2rem 0',
                textTransform: 'uppercase',
              }}
            >
              Gram Panchayat Engineering Works Order & Authorized Tender
            </h1>
            <p style={{ fontSize: '0.82rem', color: '#475569', margin: 0 }}>
              Form GP-ENG-2026-T1 &bull; Under Jal Jeevan Mission & State Rural Infrastructure Maintenance Rules
            </p>
          </div>

          {/* Reference Banner */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '1rem',
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '8px',
              padding: '1rem',
              marginBottom: '1.5rem',
            }}
          >
            <div>
              <p style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748B', margin: 0, fontWeight: 700 }}>
                Work Order ID
              </p>
              <p style={{ fontSize: '1.05rem', fontWeight: 800, color: '#173D32', margin: '0.2rem 0 0 0' }}>
                {workOrder.orderId}
              </p>
            </div>
            <div>
              <p style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748B', margin: 0, fontWeight: 700 }}>
                Citizen Grievance Ticket
              </p>
              <p style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0F172A', margin: '0.2rem 0 0 0' }}>
                #{workOrder.ticketId}
              </p>
            </div>
            <div>
              <p style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748B', margin: 0, fontWeight: 700 }}>
                Date of Issuance
              </p>
              <p style={{ fontSize: '0.92rem', fontWeight: 600, color: '#334155', margin: '0.2rem 0 0 0' }}>
                {workOrder.issuedDate || new Date().toISOString().split('T')[0]}
              </p>
            </div>
            <div>
              <p style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748B', margin: 0, fontWeight: 700 }}>
                SLA Completion Limit
              </p>
              <p style={{ fontSize: '0.92rem', fontWeight: 700, color: '#DC2626', margin: '0.2rem 0 0 0' }}>
                {workOrder.slaHours} Hours (Strict)
              </p>
            </div>
          </div>

          {/* Infrastructure Asset & Site Specifications */}
          <div style={{ marginBottom: '1.5rem' }}>
            <h2
              style={{
                fontSize: '0.95rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: '#173D32',
                borderBottom: '1px solid #CBD5E1',
                paddingBottom: '0.35rem',
                marginBottom: '0.75rem',
              }}
            >
              1. Asset Specifications & Geolocation
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '0.85rem',
                fontSize: '0.85rem',
              }}
            >
              <div>
                <strong style={{ color: '#475569' }}>Asset Tag:</strong>{' '}
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{workOrder.assetTag}</span>
              </div>
              <div>
                <strong style={{ color: '#475569' }}>Infrastructure Name:</strong> {workOrder.infraTitle}
              </div>
              <div>
                <strong style={{ color: '#475569' }}>Sanctioning Scheme:</strong> {workOrder.scheme}
              </div>
              <div>
                <strong style={{ color: '#475569' }}>Revenue Location:</strong> {workOrder.location}, {workOrder.district}
              </div>
              <div>
                <strong style={{ color: '#475569' }}>GPS Coordinates:</strong>{' '}
                <span style={{ fontFamily: 'var(--font-mono)' }}>{workOrder.coordinates}</span>
              </div>
              <div>
                <strong style={{ color: '#475569' }}>Citizen Complainant:</strong> {workOrder.complainantName} (
                {workOrder.complainantPhone})
              </div>
            </div>
          </div>

          {/* AI Root Cause Diagnosis */}
          <div style={{ marginBottom: '1.5rem' }}>
            <h2
              style={{
                fontSize: '0.95rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: '#173D32',
                borderBottom: '1px solid #CBD5E1',
                paddingBottom: '0.35rem',
                marginBottom: '0.75rem',
              }}
            >
              2. Technical Defect & Root Cause Investigation
            </h2>
            <div
              style={{
                backgroundColor: '#F1F5F9',
                borderLeft: '4px solid #173D32',
                padding: '0.85rem 1.15rem',
                borderRadius: '0 6px 6px 0',
                fontSize: '0.88rem',
                color: '#1E293B',
              }}
            >
              {workOrder.aiRootCause}
            </div>
          </div>

          {/* Itemized Budget Schedule Table */}
          <div style={{ marginBottom: '1.5rem' }}>
            <h2
              style={{
                fontSize: '0.95rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: '#173D32',
                borderBottom: '1px solid #CBD5E1',
                paddingBottom: '0.35rem',
                marginBottom: '0.75rem',
              }}
            >
              3. Itemized Engineering Budget & Component Schedule
            </h2>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '0.85rem',
                textAlign: 'left',
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '2px solid #CBD5E1' }}>
                  <th style={{ padding: '0.6rem 0.8rem', color: '#475569' }}>Line Item</th>
                  <th style={{ padding: '0.6rem 0.8rem', color: '#475569' }}>Component / Labor Description</th>
                  <th style={{ padding: '0.6rem 0.8rem', textAlign: 'right', color: '#475569' }}>Cost (INR)</th>
                </tr>
              </thead>
              <tbody>
                {workOrder.budgetBreakdown.map((row, index) => (
                  <tr key={index} style={{ borderBottom: '1px solid #E2E8F0' }}>
                    <td style={{ padding: '0.6rem 0.8rem', fontWeight: 600, color: '#64748B' }}>0{index + 1}</td>
                    <td style={{ padding: '0.6rem 0.8rem', color: '#1E293B' }}>{row.item}</td>
                    <td style={{ padding: '0.6rem 0.8rem', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      &#8377; {row.cost.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
                <tr style={{ backgroundColor: '#FEF3C7', borderTop: '2px solid #B7A16A' }}>
                  <td colSpan={2} style={{ padding: '0.75rem 0.8rem', fontWeight: 800, color: '#78350F' }}>
                    TOTAL AUTHORIZED PUBLIC WORKS BUDGET
                  </td>
                  <td
                    style={{
                      padding: '0.75rem 0.8rem',
                      textAlign: 'right',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 800,
                      fontSize: '1rem',
                      color: '#78350F',
                    }}
                  >
                    &#8377; {workOrder.totalBudget.toLocaleString('en-IN')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Assigned Contractor & Verification Seal */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '2fr 1fr',
              gap: '1.5rem',
              alignItems: 'center',
              borderTop: '2px solid #E2E8F0',
              paddingTop: '1.25rem',
              marginTop: '1.5rem',
            }}
          >
            <div>
              <p style={{ fontSize: '0.85rem', margin: '0 0 0.35rem 0' }}>
                <strong style={{ color: '#475569' }}>Assigned Contractor / Lineman:</strong>{' '}
                <span style={{ fontWeight: 700, color: '#173D32' }}>{workOrder.assignedContractor}</span>
              </p>
              <p style={{ fontSize: '0.85rem', margin: '0 0 0.35rem 0' }}>
                <strong style={{ color: '#475569' }}>Technician Contact:</strong> {workOrder.contractorPhone}
              </p>
              <p style={{ fontSize: '0.85rem', margin: '0 0 0.35rem 0' }}>
                <strong style={{ color: '#475569' }}>Sanctioning Authority:</strong> {workOrder.approvedBy}
              </p>
              <p
                style={{
                  fontSize: '0.7rem',
                  fontFamily: 'var(--font-mono)',
                  color: '#64748B',
                  margin: '0.75rem 0 0 0',
                  wordBreak: 'break-all',
                }}
              >
                Verification Hash: {verificationHash}
              </p>
            </div>

            <div style={{ textAlign: 'center' }}>
              <img
                src={qrCodeUrl}
                alt="Verification QR Code"
                width={120}
                height={120}
                style={{
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  padding: '4px',
                  backgroundColor: '#FFFFFF',
                  margin: '0 auto',
                  display: 'block',
                }}
              />
              <span
                style={{
                  display: 'block',
                  fontSize: '0.7rem',
                  color: '#64748B',
                  marginTop: '0.35rem',
                  fontWeight: 600,
                }}
              >
                Scan to Verify Status
              </span>
            </div>
          </div>

          {/* Signatures Footer */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '2rem',
              marginTop: '2.5rem',
              textAlign: 'center',
              paddingTop: '2rem',
              borderTop: '1px dashed #CBD5E1',
            }}
          >
            <div>
              <div style={{ borderBottom: '1px solid #94A3B8', height: '35px' }} />
              <p style={{ fontSize: '0.78rem', fontWeight: 700, margin: '0.4rem 0 0 0', color: '#334155' }}>
                Panchayat Secretary (PDO)
              </p>
              <p style={{ fontSize: '0.7rem', color: '#64748B', margin: 0 }}>Gram Panchayat Cell</p>
            </div>
            <div>
              <div style={{ borderBottom: '1px solid #94A3B8', height: '35px' }} />
              <p style={{ fontSize: '0.78rem', fontWeight: 700, margin: '0.4rem 0 0 0', color: '#334155' }}>
                Executive Engineer
              </p>
              <p style={{ fontSize: '0.7rem', color: '#64748B', margin: 0 }}>RWS&S / Feeder Cell</p>
            </div>
            <div>
              <div style={{ borderBottom: '1px solid #94A3B8', height: '35px' }} />
              <p style={{ fontSize: '0.78rem', fontWeight: 700, margin: '0.4rem 0 0 0', color: '#334155' }}>
                District Collector / CEO
              </p>
              <p style={{ fontSize: '0.7rem', color: '#64748B', margin: 0 }}>Zilla Praja Parishad</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalOverlay, document.body);
  }
  return modalOverlay;
}
