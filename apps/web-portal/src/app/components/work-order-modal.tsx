'use client';

import React from 'react';
import QRCode from 'qrcode';

export interface WorkOrderData {
  orderId: string;
  ticketId: string;
  assetId: string;
  infraType: string;
  scheme: string;
  village: string;
  district: string;
  coordinates: string;
  complainantName: string;
  complainantPhone: string;
  rootCause: string;
  assignedContractor: string;
  contractorPhone: string;
  slaHours: number;
  dateIssued: string;
  budgetBreakdown: {
    item: string;
    cost: number;
  }[];
  totalBudget: number;
}

interface WorkOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: WorkOrderData;
}

export function WorkOrderModal({ isOpen, onClose, order }: WorkOrderModalProps) {
  const [qrCodeDataUrl, setQrCodeDataUrl] = React.useState<string>('');

  React.useEffect(() => {
    if (isOpen) {
      QRCode.toDataURL(
        `GRAMDRISTI-WO:${order.orderId}|TICKET:${order.ticketId}|ASSET:${order.assetId}|AMT:${order.totalBudget}`,
        { width: 140, margin: 1, errorCorrectionLevel: 'M' }
      )
        .then(setQrCodeDataUrl)
        .catch(console.error);
    }
  }, [isOpen, order]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        background: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(5px)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: 16,
          maxWidth: 780,
          width: '100%',
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.35)',
          padding: 32,
          boxSizing: 'border-box',
          color: '#0f172a',
          fontFamily: 'Manrope, Poppins, system-ui, sans-serif',
        }}
      >
        {/* Printable Sheet Container */}
        <div id="printable-work-order" style={{ border: '2px solid #173D32', padding: 24, borderRadius: 8 }}>
          {/* Header */}
          <div style={{ textAlign: 'center', borderBottom: '2px solid #173D32', paddingBottom: 16, marginBottom: 16 }}>
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.12em', color: '#b7a16a', textTransform: 'uppercase' }}>
              Department of Rural Development & Panchayati Raj
            </span>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: '#173D32', margin: '4px 0 2px 0' }}>
              OFFICIAL EMERGENCY INFRASTRUCTURE WORK ORDER
            </h1>
            <span style={{ fontSize: 12, color: '#475569', fontWeight: 600 }}>
              GramDristi Root-Cause Decision Framework &bull; Sanctioned Public Works Execution
            </span>
          </div>

          {/* Reference Strip */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1fr',
              gap: 12,
              background: '#f8fafc',
              padding: 12,
              borderRadius: 6,
              marginBottom: 18,
              fontSize: 12,
            }}
          >
            <div>
              <span style={{ color: '#64748b', display: 'block', fontSize: 10, fontWeight: 700 }}>WORK ORDER ID</span>
              <strong style={{ color: '#173D32', fontSize: 14 }}>{order.orderId}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b', display: 'block', fontSize: 10, fontWeight: 700 }}>GRIEVANCE TICKET REF</span>
              <strong style={{ color: '#0f172a', fontSize: 13 }}>{order.ticketId}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b', display: 'block', fontSize: 10, fontWeight: 700 }}>SANCTION DATE</span>
              <strong style={{ color: '#0f172a', fontSize: 13 }}>{order.dateIssued}</strong>
            </div>
          </div>

          {/* Asset & Location Grid with QR */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 16, marginBottom: 18 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 12 }}>
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 6 }}>
                <span style={{ color: '#64748b', fontSize: 10, fontWeight: 700 }}>ASSET TAG</span>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{order.assetId}</div>
              </div>
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 6 }}>
                <span style={{ color: '#64748b', fontSize: 10, fontWeight: 700 }}>INFRASTRUCTURE TYPE</span>
                <div style={{ fontWeight: 600 }}>{order.infraType}</div>
              </div>
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 6 }}>
                <span style={{ color: '#64748b', fontSize: 10, fontWeight: 700 }}>FUNDING SCHEME</span>
                <div style={{ fontWeight: 700, color: '#166534' }}>{order.scheme}</div>
              </div>
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 6 }}>
                <span style={{ color: '#64748b', fontSize: 10, fontWeight: 700 }}>SLA COMPLETION TARGET</span>
                <div style={{ fontWeight: 700, color: '#b45309' }}>Within {order.slaHours} Hours</div>
              </div>
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 6 }}>
                <span style={{ color: '#64748b', fontSize: 10, fontWeight: 700 }}>VILLAGE / PANCHAYAT</span>
                <div>{order.village}, {order.district}</div>
              </div>
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 6 }}>
                <span style={{ color: '#64748b', fontSize: 10, fontWeight: 700 }}>GEO COORDINATES</span>
                <div style={{ fontFamily: 'monospace' }}>{order.coordinates}</div>
              </div>
            </div>

            {/* QR Stamp */}
            <div style={{ textAlign: 'center', border: '1px solid #cbd5e1', borderRadius: 8, padding: 8 }}>
              {qrCodeDataUrl && <img src={qrCodeDataUrl} alt="Work Order QR" style={{ width: 110, height: 110 }} />}
              <span style={{ fontSize: 9, color: '#64748b', display: 'block', fontWeight: 600 }}>Field Scan QR</span>
            </div>
          </div>

          {/* AI Root Cause Diagnosis */}
          <div style={{ background: '#fcfbf8', border: '1px solid #e8e5d9', borderRadius: 8, padding: 12, marginBottom: 18 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#173D32', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
              Engineered Root Cause Diagnosis:
            </span>
            <p style={{ margin: 0, fontSize: 12, color: '#334155', lineHeight: 1.5 }}>
              {order.rootCause}
            </p>
          </div>

          {/* Itemized Budget Table */}
          <div style={{ marginBottom: 18 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#173D32', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>
              Sanctioned Material & Labor Estimates:
            </span>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#173D32', color: '#ffffff', textAlign: 'left' }}>
                  <th style={{ padding: '8px 12px', borderRadius: '4px 0 0 0' }}>Item Description</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right', borderRadius: '0 4px 0 0' }}>Cost (INR)</th>
                </tr>
              </thead>
              <tbody>
                {order.budgetBreakdown.map((row, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                    <td style={{ padding: '8px 12px' }}>{row.item}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>
                      ₹{row.cost.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
                <tr style={{ background: '#f0fdf4', borderTop: '2px solid #166534', fontWeight: 700 }}>
                  <td style={{ padding: '10px 12px', color: '#166534' }}>TOTAL SANCTIONED AMOUNT</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#166534', fontSize: 14 }}>
                    ₹{order.totalBudget.toLocaleString('en-IN')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Assigned Contractor Details */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: '#f8fafc', padding: 12, borderRadius: 6, marginBottom: 24, fontSize: 12 }}>
            <div>
              <span style={{ color: '#64748b', fontSize: 10, fontWeight: 700 }}>ASSIGNED LINEMAN / CONTRACTOR</span>
              <div style={{ fontWeight: 700, color: '#0f172a' }}>{order.assignedContractor}</div>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: 10, fontWeight: 700 }}>CONTACT DISPATCH NUMBER</span>
              <div style={{ fontWeight: 700, color: '#166534' }}>{order.contractorPhone}</div>
            </div>
          </div>

          {/* Signatures */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 40, paddingTop: 16, borderTop: '1px solid #cbd5e1' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ borderBottom: '1px dashed #64748b', height: 40, marginBottom: 6 }}></div>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#334155', display: 'block' }}>
                Junior Engineer (Public Works & RWS)
              </span>
              <span style={{ fontSize: 10, color: '#64748b' }}>Gram Panchayat Technical Seal</span>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ borderBottom: '1px dashed #64748b', height: 40, marginBottom: 6 }}></div>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#334155', display: 'block' }}>
                Sarpanch / Village Administrative Officer
              </span>
              <span style={{ fontSize: 10, color: '#64748b' }}>Executive Authority Signature</span>
            </div>
          </div>
        </div>

        {/* Modal Controls */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 24 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: 8,
              padding: '10px 18px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              color: '#475569',
            }}
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              background: '#173D32',
              color: '#ffffff',
              border: 'none',
              borderRadius: 8,
              padding: '10px 24px',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(23, 61, 50, 0.25)',
            }}
          >
            Print Work Order (PDF)
          </button>
        </div>
      </div>
    </div>
  );
}

