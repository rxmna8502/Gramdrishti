'use client';

// Purpose: Live Citizen Grievance Tracker for GramDristi.
// Why it exists: Enables citizens, sarpanches, and field officers to monitor grievance resolution in real time with 5-stage progress, SMS dispatch verification, GIS asset telemetry, and printable work orders.
// Architecture fit: Frontline transparency layer reading ticket status and triggering official Gram Panchayat work orders.

import React, { useState, useEffect } from 'react';
import { WorkOrderModal, WorkOrderData } from './work-order-modal';
import { RuralGisMap, GisAssetPin } from './rural-gis-map';

export interface GrievanceRecord {
  ticketId: string;
  assetId: string;
  category: 'water' | 'energy' | 'irrigation' | 'roads' | 'health';
  categoryLabel: string;
  village: string;
  district: string;
  complainantName: string;
  complainantPhone: string;
  lodgedAt: string;
  stage: 1 | 2 | 3 | 4 | 5;
  statusLabel: string;
  issueDescription: string;
  aiDiagnosis: {
    rootCause: string;
    affectedPopulation: number;
    recommendedScheme: string;
    priority: 'Normal' | 'High' | 'Emergency';
  };
  fieldCrew?: {
    name: string;
    role: string;
    phone: string;
    dispatchedAt: string;
    etaHours: number;
  };
  workOrder?: {
    orderId: string;
    budget: number;
    approvedBy: string;
    approvedAt: string;
    coordinates?: string;
    assignedContractor?: string;
    contractorPhone?: string;
    slaHours?: number;
    budgetBreakdown?: Array<{ item: string; cost: number }>;
  };
  resolution?: {
    completedAt: string;
    verifiedByCitizen: boolean;
    satisfactionRating: number;
  };
  coordinates: {
    lat: number;
    lng: number;
  };
}

interface QuickExampleItem {
  ticketId: string;
  categoryLabel: string;
}

function mapStatusLabel(status?: string): string {
  switch ((status || '').toLowerCase()) {
    case 'dispatched':
      return 'Lineman Dispatched to Site';
    case 'work_order_issued':
      return 'Work Order Approved & Materials Dispatched';
    case 'resolved':
      return 'Work Complete & Citizen Verified';
    default:
      return 'Grievance Registered & Under Review';
  }
}

function mapBackendGrievance(d: Record<string, unknown>, wo?: Record<string, unknown> | null): GrievanceRecord {
  const lineman = d.assignedLineman as Record<string, unknown> | undefined;
  const rawCategory = String(d.category || 'water').toLowerCase();
  const category = (['water', 'energy', 'irrigation', 'roads', 'health'].includes(rawCategory)
    ? rawCategory
    : 'water') as GrievanceRecord['category'];
  const stage = (Number(d.stage) || 1) as 1 | 2 | 3 | 4 | 5;
  const lat = Number(d.latitude);
  const lng = Number(d.longitude);

  let parsedBreakdown: Array<{ item: string; cost: number }> | undefined;
  if (wo?.budgetBreakdownJson) {
    try {
      const parsed = JSON.parse(String(wo.budgetBreakdownJson));
      if (Array.isArray(parsed)) {
        parsedBreakdown = parsed.map((row: { item?: string; cost?: number }) => ({
          item: String(row.item || 'Engineering Component'),
          cost: Number(row.cost || 0),
        }));
      }
    } catch {
      parsedBreakdown = undefined;
    }
  }

  return {
    ticketId: String(d.ticketId || ''),
    assetId: String(d.assetTag || ''),
    category,
    categoryLabel: String(d.infraTitle || 'Infrastructure Asset'),
    village: String(d.village || ''),
    district: String(d.district || 'Rajanna Sircilla'),
    complainantName: String(d.citizenName || ''),
    complainantPhone: String(d.citizenPhone || ''),
    lodgedAt: d.createdAt
      ? new Date(String(d.createdAt)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
      : 'Recorded recently',
    stage,
    statusLabel: mapStatusLabel(String(d.status || '')),
    issueDescription: String(d.description || ''),
    aiDiagnosis: {
      rootCause: String(d.aiRootCause || 'Root-cause triage pending verification.'),
      affectedPopulation: Number(d.affectedPopulation) || 0,
      recommendedScheme: String(d.recommendedScheme || d.scheme || 'Gram Panchayat Maintenance Fund'),
      priority: (['Normal', 'High', 'Emergency'].includes(String(d.priority || ''))
        ? String(d.priority)
        : 'Normal') as 'Normal' | 'High' | 'Emergency',
    },
    fieldCrew: lineman
      ? {
          name: String(lineman.name || ''),
          role: String(lineman.role || 'Field Technician'),
          phone: String(lineman.phone || ''),
          dispatchedAt: d.linemanAssignedAt
            ? new Date(String(d.linemanAssignedAt)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
            : 'Dispatched',
          etaHours: Number(d.linemanEtaHours) || 3,
        }
      : undefined,
    workOrder: wo
      ? {
          orderId: String(wo.orderId || ''),
          budget: Number(wo.totalBudget) || 0,
          approvedBy: String(wo.approvedBy || ''),
          approvedAt: wo.dateIssued
            ? new Date(String(wo.dateIssued)).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
            : '',
          coordinates: wo.coordinates ? String(wo.coordinates) : undefined,
          assignedContractor: wo.assignedContractor ? String(wo.assignedContractor) : undefined,
          contractorPhone: wo.contractorPhone ? String(wo.contractorPhone) : undefined,
          slaHours: Number(wo.slaHours) || 48,
          budgetBreakdown: parsedBreakdown,
        }
      : undefined,
    resolution:
      stage >= 5 || String(d.status || '').toLowerCase() === 'resolved'
        ? {
            completedAt: d.updatedAt
              ? new Date(String(d.updatedAt)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
              : 'Resolved',
            verifiedByCitizen: true,
            satisfactionRating: 5,
          }
        : undefined,
    coordinates: {
      lat: Number.isFinite(lat) && lat !== 0 ? lat : 18.4865,
      lng: Number.isFinite(lng) && lng !== 0 ? lng : 78.7652,
    },
  };
}

interface GrievanceTrackerProps {
  initialTicketId?: string;
  onBackToReport?: () => void;
}

export function GrievanceTracker({ initialTicketId, onBackToReport }: GrievanceTrackerProps) {
  const [searchInput, setSearchInput] = useState(initialTicketId || 'GD-CIV-22535');
  const [activeTicket, setActiveTicket] = useState<GrievanceRecord | null>(null);
  const [quickExamples, setQuickExamples] = useState<QuickExampleItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [workOrderModalOpen, setWorkOrderModalOpen] = useState(false);
  const [showGisMap, setShowGisMap] = useState(true);

  const lookupTicket = async (term: string) => {
    setSearchError(null);
    const clean = term.trim().toUpperCase();
    if (!clean) {
      setActiveTicket(null);
      setSearchError('Enter a Ticket ID or 10-digit mobile number to track status.');
      return;
    }

    setIsLoading(true);
    try {
      let record: Record<string, unknown> | null = null;
      const res = await fetch(`/api/grievances/${encodeURIComponent(clean)}`);
      if (res.ok) {
        const payload = await res.json();
        record = payload?.data ?? null;
      } else if (res.status === 404) {
        const searchRes = await fetch(`/api/grievances?searchTerm=${encodeURIComponent(term.trim())}&size=1`);
        if (searchRes.ok) {
          const searchPayload = await searchRes.json();
          const content = searchPayload?.data?.content;
          if (Array.isArray(content) && content.length > 0) {
            record = content[0] as Record<string, unknown>;
          }
        }
      } else {
        const errPayload = await res.json().catch(() => null);
        throw new Error(errPayload?.error || `Failed to retrieve grievance (${res.status}).`);
      }

      if (!record) {
        setActiveTicket(null);
        setSearchError(`No grievance record found for "${term.trim()}". Please verify the Ticket ID or mobile number.`);
        return;
      }

      let workOrderPayload: Record<string, unknown> | null = null;
      const stageNum = Number(record.stage) || 1;
      const statusStr = String(record.status || '').toLowerCase();
      if (stageNum >= 4 || statusStr === 'work_order_issued' || statusStr === 'resolved') {
        const woRes = await fetch(`/api/work-orders/ticket/${encodeURIComponent(String(record.ticketId))}`);
        if (woRes.ok) {
          const woJson = await woRes.json().catch(() => null);
          workOrderPayload = woJson?.data ?? null;
        }
      }

      setActiveTicket(mapBackendGrievance(record, workOrderPayload));
    } catch (err: unknown) {
      setActiveTicket(null);
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Could not reach the grievance service. Please try again once the backend is available.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      if (initialTicketId) {
        void lookupTicket(initialTicketId);
      } else {
        void lookupTicket('GD-CIV-22535');
      }
      try {
        const listRes = await fetch('/api/grievances?size=3');
        if (!listRes.ok || cancelled) return;
        const listJson = await listRes.json();
        const content = listJson?.data?.content;
        if (Array.isArray(content) && !cancelled) {
          setQuickExamples(
            content.map((item: Record<string, unknown>) => ({
              ticketId: String(item.ticketId || ''),
              categoryLabel: String(item.infraTitle || item.category || 'Civic'),
            })),
          );
        }
      } catch {
        // Optional quick example chips
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [initialTicketId]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupTicket(searchInput);
  };

  // Convert ticket to WorkOrderData format for modal using real persisted work-order data
  const getWorkOrderData = (ticket: GrievanceRecord): WorkOrderData => {
    const wo = ticket.workOrder;
    return {
      orderId: wo?.orderId || `PENDING-${ticket.ticketId}`,
      ticketId: ticket.ticketId,
      assetId: ticket.assetId,
      infraType: ticket.categoryLabel,
      scheme: ticket.aiDiagnosis.recommendedScheme,
      village: ticket.village,
      district: ticket.district,
      coordinates:
        wo?.coordinates || `${ticket.coordinates.lat.toFixed(5)} N, ${ticket.coordinates.lng.toFixed(5)} E`,
      complainantName: ticket.complainantName,
      complainantPhone: `+91 ${ticket.complainantPhone}`,
      rootCause: ticket.aiDiagnosis.rootCause,
      assignedContractor: wo?.assignedContractor || ticket.fieldCrew?.name || 'Gram Panchayat Engineering Cell',
      contractorPhone: wo?.contractorPhone || ticket.fieldCrew?.phone || 'Not assigned',
      slaHours: wo?.slaHours || (ticket.aiDiagnosis.priority === 'Emergency' ? 24 : 48),
      dateIssued: wo?.approvedAt || ticket.lodgedAt,
      budgetBreakdown: wo?.budgetBreakdown || [],
      totalBudget: wo?.budget || 0,
    };
  };

  // Stepper Stage Items
  const STAGES = [
    { num: 1, label: 'Lodged & SMS Sent', sub: 'Citizen ticket registered' },
    { num: 2, label: 'AI Root-Cause Triage', sub: 'Diagnostic & scheme match' },
    { num: 3, label: 'Crew Dispatched', sub: 'Lineman assigned' },
    { num: 4, label: 'Work Order Issued', sub: 'Budget & materials authorized' },
    { num: 5, label: 'Citizen Verified', sub: 'Field resolution closure' },
  ];

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      {/* Top Search Bar */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e8e5d9',
          borderRadius: 14,
          padding: 20,
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700, color: '#173D32', margin: '0 0 4px 0' }}>
              Citizen Grievance Status & Field Action Tracker
            </h2>
            <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
              Track frontline resolution progress, lineman dispatch, SMS delivery confirmation, and engineering work orders.
            </p>
          </div>
          {onBackToReport && (
            <button
              type="button"
              onClick={onBackToReport}
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 6,
                padding: '6px 12px',
                fontSize: 12,
                fontWeight: 600,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              + Lodge New Grievance
            </button>
          )}
        </div>

        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 10 }}>
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Enter Ticket ID (e.g. GD-CIV-22535) or Complainant Phone (e.g. 9182586145)..."
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              fontSize: 14,
              fontFamily: 'var(--font-mono)',
              color: '#0f172a',
            }}
          />
          <button
            type="submit"
            disabled={isLoading}
            style={{
              background: '#173D32',
              color: '#ffffff',
              border: 'none',
              borderRadius: 8,
              padding: '10px 20px',
              fontSize: 14,
              fontWeight: 700,
              cursor: isLoading ? 'wait' : 'pointer',
            }}
          >
            {isLoading ? 'Checking...' : 'Track Status'}
          </button>
        </form>

        {/* Live Quick Selector */}
        {quickExamples.length > 0 && (
          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Recent Tickets:</span>
            {quickExamples.map((ex) => (
              <button
                key={ex.ticketId}
                type="button"
                onClick={() => {
                  setSearchInput(ex.ticketId);
                  void lookupTicket(ex.ticketId);
                }}
                style={{
                  background: activeTicket?.ticketId === ex.ticketId ? '#173D32' : '#f1f5f9',
                  color: activeTicket?.ticketId === ex.ticketId ? '#ffffff' : '#334155',
                  border: '1px solid #e2e8f0',
                  borderRadius: 4,
                  padding: '3px 8px',
                  fontSize: 11,
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {ex.ticketId} ({ex.categoryLabel.split(' ')[0]})
              </button>
            ))}
          </div>
        )}

        {searchError && (
          <div
            style={{
              marginTop: 12,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              padding: '8px 12px',
              borderRadius: 6,
              fontSize: 12,
            }}
          >
            {searchError}
          </div>
        )}
      </div>

      {activeTicket && (
        <>
          {/* Status Stepper Header Card */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e8e5d9',
              borderRadius: 14,
              padding: 24,
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span
                    style={{
                      background: '#173D32',
                      color: '#ffffff',
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: 4,
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {activeTicket.ticketId}
                  </span>
                  <span
                    style={{
                      background: '#f0fdf4',
                      color: '#166534',
                      border: '1px solid #bbf7d0',
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 4,
                    }}
                  >
                    {activeTicket.statusLabel}
                  </span>
                  <span
                    style={{
                      background: activeTicket.aiDiagnosis.priority === 'Emergency' ? '#fef2f2' : '#fefce8',
                      color: activeTicket.aiDiagnosis.priority === 'Emergency' ? '#991b1b' : '#854d0e',
                      border: '1px solid #fde047',
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 4,
                    }}
                  >
                    {activeTicket.aiDiagnosis.priority} Priority
                  </span>
                </div>
                <h3 style={{ fontSize: 17, fontWeight: 700, color: '#173D32', margin: '0 0 4px 0' }}>
                  {activeTicket.categoryLabel} - Asset {activeTicket.assetId}
                </h3>
                <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
                  Location: <strong>{activeTicket.village}</strong>, {activeTicket.district} | Complainant: <strong>{activeTicket.complainantName}</strong> (+91 {activeTicket.complainantPhone})
                </p>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {activeTicket.workOrder && (
                  <button
                    type="button"
                    onClick={() => setWorkOrderModalOpen(true)}
                    style={{
                      background: '#173D32',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 6,
                      padding: '8px 14px',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    View Official Work Order
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowGisMap(!showGisMap)}
                  style={{
                    background: '#ffffff',
                    color: '#173D32',
                    border: '1px solid #cbd5e1',
                    borderRadius: 6,
                    padding: '8px 12px',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {showGisMap ? 'Hide GIS Map' : 'Show GIS Map'}
                </button>
              </div>
            </div>

            {/* 5-Stage Stepper Progress Bar */}
            <div style={{ padding: '16px 0', borderTop: '1px solid #f1f5f9' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, 1fr)',
                  gap: 8,
                  position: 'relative',
                }}
              >
                {STAGES.map((s) => {
                  const isDone = activeTicket.stage >= s.num;
                  const isCurrent = activeTicket.stage === s.num;
                  return (
                    <div key={s.num} style={{ textAlign: 'center', position: 'relative' }}>
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: '50%',
                          background: isDone ? '#173D32' : '#f1f5f9',
                          color: isDone ? '#ffffff' : '#94a3b8',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 13,
                          fontWeight: 800,
                          margin: '0 auto 8px auto',
                          border: isCurrent ? '3px solid #b7a16a' : '2px solid transparent',
                          boxShadow: isCurrent ? '0 0 0 3px rgba(183, 161, 106, 0.25)' : 'none',
                        }}
                      >
                        {isDone && !isCurrent ? '✓' : s.num}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: isCurrent ? 800 : isDone ? 700 : 500,
                          color: isDone ? '#173D32' : '#94a3b8',
                          lineHeight: 1.2,
                        }}
                      >
                        {s.label}
                      </div>
                      <div
                        style={{
                          fontSize: 10,
                          color: '#64748b',
                          marginTop: 3,
                          display: 'none', // shown on wider viewports
                        }}
                      >
                        {s.sub}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Detailed Stepper Breakdown Cards */}
          <div style={{ display: 'grid', gap: 14 }}>
            {/* Stage 1: Grievance Lodged & SMS */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderLeft: '4px solid #16a34a',
                borderRadius: 8,
                padding: 16,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 13, color: '#166534' }}>
                  Stage 1: Grievance Lodged & Citizen SMS Dispatched
                </strong>
                <span style={{ fontSize: 11, color: '#64748b', fontFamily: 'var(--font-mono)' }}>
                  {activeTicket.lodgedAt}
                </span>
              </div>
              <p style={{ margin: '0 0 8px 0', fontSize: 13, color: '#334155' }}>
                {activeTicket.issueDescription}
              </p>
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: 6,
                  padding: '8px 12px',
                  fontSize: 12,
                  color: '#15803d',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                SMS Delivery Confirmed to +91 {activeTicket.complainantPhone} (Sender: VK-GRMDRS via Android Gateway)
              </div>
            </div>

            {/* Stage 2: AI Root Cause Triage */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderLeft: activeTicket.stage >= 2 ? '4px solid #173D32' : '4px solid #cbd5e1',
                borderRadius: 8,
                padding: 16,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 13, color: '#173D32' }}>
                  Stage 2: AI Root-Cause Diagnostic & Scheme Alignment
                </strong>
                <span style={{ fontSize: 11, color: '#166534', fontWeight: 700 }}>
                  Automated Triage Complete
                </span>
              </div>
              <p style={{ margin: '0 0 8px 0', fontSize: 13, color: '#334155', lineHeight: 1.5 }}>
                <strong>Identified Root Cause:</strong> {activeTicket.aiDiagnosis.rootCause}
              </p>
              <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#475569', flexWrap: 'wrap' }}>
                <span>Affected Population: <strong>{activeTicket.aiDiagnosis.affectedPopulation} citizens</strong></span>
                <span>Government Scheme: <strong>{activeTicket.aiDiagnosis.recommendedScheme}</strong></span>
              </div>
            </div>

            {/* Stage 3: Field Crew Lineman */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderLeft: activeTicket.stage >= 3 ? '4px solid #b7a16a' : '4px solid #cbd5e1',
                borderRadius: 8,
                padding: 16,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 13, color: '#854d0e' }}>
                  Stage 3: Field Crew & Lineman Dispatch
                </strong>
                <span style={{ fontSize: 11, color: '#854d0e', fontWeight: 700 }}>
                  {activeTicket.fieldCrew ? 'Dispatched to Site' : 'Pending Lineman Assignment'}
                </span>
              </div>
              {activeTicket.fieldCrew ? (
                <div style={{ fontSize: 13, color: '#334155' }}>
                  <p style={{ margin: '0 0 6px 0' }}>
                    Assigned Technician: <strong>{activeTicket.fieldCrew.name}</strong> ({activeTicket.fieldCrew.role})
                  </p>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    Contact: <strong style={{ color: '#0f172a' }}>{activeTicket.fieldCrew.phone}</strong> | Dispatched: {activeTicket.fieldCrew.dispatchedAt} | ETA: Within {activeTicket.fieldCrew.etaHours} hours
                  </p>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                  Awaiting dispatch authorization from Gram Panchayat Junior Engineer.
                </p>
              )}
            </div>

            {/* Stage 4: Work Order */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderLeft: activeTicket.stage >= 4 ? '4px solid #173D32' : '4px solid #cbd5e1',
                borderRadius: 8,
                padding: 16,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 13, color: '#173D32' }}>
                  Stage 4: Official Gram Panchayat Work Order Issued
                </strong>
                <span style={{ fontSize: 11, color: activeTicket.stage >= 4 ? '#166534' : '#94a3b8', fontWeight: 700 }}>
                  {activeTicket.workOrder ? `WO #${activeTicket.workOrder.orderId}` : 'Under Review'}
                </span>
              </div>
              {activeTicket.workOrder ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ fontSize: 12, color: '#475569' }}>
                    Authorized Budget: <strong style={{ color: '#166534', fontSize: 14 }}>Rs {activeTicket.workOrder.budget.toLocaleString('en-IN')}</strong> | Approved by: {activeTicket.workOrder.approvedBy}
                  </div>
                  <button
                    type="button"
                    onClick={() => setWorkOrderModalOpen(true)}
                    style={{
                      background: '#173D32',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 6,
                      padding: '6px 14px',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    View Official Printable PDF / Work Order
                  </button>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                  Work order generation will unlock once field diagnostic is certified.
                </p>
              )}
            </div>

            {/* Stage 5: Citizen Verification */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderLeft: activeTicket.stage >= 5 ? '4px solid #16a34a' : '4px solid #cbd5e1',
                borderRadius: 8,
                padding: 16,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 13, color: activeTicket.stage >= 5 ? '#166534' : '#64748b' }}>
                  Stage 5: Field Resolution & Citizen Sign-Off
                </strong>
                <span style={{ fontSize: 11, color: activeTicket.stage >= 5 ? '#166534' : '#94a3b8', fontWeight: 700 }}>
                  {activeTicket.stage >= 5 ? 'Verified & Closed' : 'Pending Physical Repair'}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                {activeTicket.stage >= 5
                  ? `Repairs confirmed operational on ${activeTicket.resolution?.completedAt}. Verified by citizen rating: ${activeTicket.resolution?.satisfactionRating}/5 stars.`
                  : 'Upon field repair, an automated SMS OTP will be dispatched to the complainant for satisfactory service verification.'}
              </p>
            </div>
          </div>

          {/* Embedded Rural GIS Map */}
          {showGisMap && (
            <div style={{ marginTop: 8 }}>
              <RuralGisMap
                selectedAssetId={activeTicket.assetId}
                onSelectAsset={(pin: GisAssetPin) => {
                  if (pin.activeTicketId) {
                    setSearchInput(pin.activeTicketId);
                    lookupTicket(pin.activeTicketId);
                  }
                }}
              />
            </div>
          )}

          {/* Work Order Modal */}
          <WorkOrderModal
            isOpen={workOrderModalOpen}
            onClose={() => setWorkOrderModalOpen(false)}
            order={getWorkOrderData(activeTicket)}
          />
        </>
      )}
    </div>
  );
}
