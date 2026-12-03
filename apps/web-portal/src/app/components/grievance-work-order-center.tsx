'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { GovernmentWorkOrderModal, WorkOrderDetails } from './government-work-order-modal';

interface GrievanceItem {
  id: string;
  ticketId: string;
  citizenName: string;
  citizenPhone: string;
  village: string;
  ward: string;
  district: string;
  category: string;
  assetTag: string;
  infraTitle: string;
  scheme: string;
  description: string;
  latitude?: number | null;
  longitude?: number | null;
  stage?: number;
  priority: string;
  status: string;
  aiRootCause: string;
  affectedPopulation: number;
  recommendedScheme: string;
  assignedLineman?: {
    name: string;
    role: string;
    phone: string;
  };
  assignedLinemanName?: string;
  assignedLinemanPhone?: string;
  linemanEtaHours?: number;
  lastSmsSent?: string;
  createdAt: string;
}

interface LinemanSummary {
  id: string;
  name: string;
  role: string;
  phone: string;
  village: string;
  activeTickets: number;
}

function parseBudgetBreakdown(rawJson?: string | null): Array<{ item: string; cost: number }> {
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((row: { item?: string; cost?: number }) => ({
          item: String(row.item || 'Engineering Component'),
          cost: Number(row.cost || 0),
        }));
      }
    } catch {
      // fall through
    }
  }
  return [];
}

export function GrievanceWorkOrderCenter({
  onUpdated,
}: Readonly<{ onUpdated?: () => void }> = {}) {
  const [grievances, setGrievances] = useState<GrievanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sectorFilter, setSectorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Lineman Dispatch Modal State
  const [dispatchModalTicket, setDispatchModalTicket] = useState<GrievanceItem | null>(null);
  const [availableLinemen, setAvailableLinemen] = useState<LinemanSummary[]>([]);
  const [linemenError, setLinemenError] = useState<string | null>(null);
  const [selectedLinemanName, setSelectedLinemanName] = useState('');
  const [selectedLinemanPhone, setSelectedLinemanPhone] = useState('');
  const [etaHours, setEtaHours] = useState(2);
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<string | null>(null);

  // Work Order Tender Modal State
  const [activeWorkOrderDoc, setActiveWorkOrderDoc] = useState<WorkOrderDetails | null>(null);

  // Work Order & Resolution Action State
  const [isIssuingWo, setIsIssuingWo] = useState(false);
  const [resolvingTicketId, setResolvingTicketId] = useState<string | null>(null);

  const fetchGrievances = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (sectorFilter !== 'all') params.set('category', sectorFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (searchTerm.trim()) params.set('searchTerm', searchTerm.trim());

      const res = await fetch(`/api/grievances?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setGrievances(data.data?.content || []);
    } catch (err: unknown) {
      console.warn('Failed to load grievances:', err);
      setError('Could not connect to core backend PostgreSQL database.');
    } finally {
      setLoading(false);
    }
  }, [sectorFilter, statusFilter, searchTerm]);

  useEffect(() => {
    void fetchGrievances();
  }, [fetchGrievances]);

  // Load Linemen for Dispatch Modal via Next.js proxy
  const loadLinemen = async () => {
    setLinemenError(null);
    try {
      const res = await fetch('/api/grievances/linemen');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list: LinemanSummary[] = Array.isArray(data.data) ? data.data : [];
      setAvailableLinemen(list);
      if (list.length > 0) {
        setSelectedLinemanName((prev) => prev || list[0].name);
        setSelectedLinemanPhone((prev) => prev || list[0].phone);
      } else {
        setLinemenError('No certified linemen found in database.');
      }
    } catch {
      setAvailableLinemen([]);
      setLinemenError('Could not load certified linemen from backend.');
    }
  };

  const openDispatchModal = (item: GrievanceItem) => {
    setDispatchModalTicket(item);
    setDispatchNotice(null);
    void loadLinemen();
  };

  const handleDispatch = async () => {
    if (!dispatchModalTicket || !selectedLinemanName) return;
    setIsDispatching(true);
    setDispatchNotice(null);

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    try {
      const res = await fetch(`/api/grievances/${encodeURIComponent(dispatchModalTicket.ticketId)}/dispatch`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          linemanName: selectedLinemanName,
          linemanPhone: selectedLinemanPhone,
          etaHours: etaHours,
          smsMessage: `GramDristi Alert: Lineman ${selectedLinemanName} dispatched for ticket #${dispatchModalTicket.ticketId}. ETA: ${etaHours} hours. Tracking: ${origin}/report?ticket=${dispatchModalTicket.ticketId}`,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.message || errBody?.error || 'Dispatch failed');
      }
      await res.json();
      setDispatchNotice(`Lineman ${selectedLinemanName} dispatched! Citizen SMS queued.`);
      onUpdated?.();
      setTimeout(() => {
        setDispatchModalTicket(null);
        void fetchGrievances();
      }, 1200);
    } catch (err: unknown) {
      setDispatchNotice(err instanceof Error ? err.message : 'Failed to dispatch lineman.');
    } finally {
      setIsDispatching(false);
    }
  };

  const handleCreateWorkOrder = async (item: GrievanceItem) => {
    setIsIssuingWo(true);
    setError(null);
    try {
      const linemanName = item.assignedLineman?.name || item.assignedLinemanName || 'Gram Panchayat Engineering Cell';
      const linemanPhone = item.assignedLineman?.phone || item.assignedLinemanPhone || '+91 94401 23456';
      const res = await fetch('/api/work-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId: item.ticketId,
          assignedContractor: linemanName,
          contractorPhone: linemanPhone,
          slaHours: 48,
          approvedBy: 'District Collector & Panchayat Officer',
          totalBudget: 14200.0,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.message || errBody?.error || `Failed to issue work order (${res.status})`);
      }

      const orderData = await res.json();
      const wo = orderData.data;
      const details: WorkOrderDetails = {
        orderId: wo.orderId,
        ticketId: wo.ticketId,
        assetTag: wo.assetId || item.assetTag,
        infraTitle: wo.infraType || item.infraTitle,
        scheme: wo.scheme || item.scheme,
        location: wo.village || `${item.village}, ${item.ward}`,
        district: wo.district || item.district,
        coordinates:
          wo.coordinates ||
          (item.latitude != null && item.longitude != null
            ? `${Number(item.latitude).toFixed(5)} N, ${Number(item.longitude).toFixed(5)} E`
            : 'Coordinates not recorded'),
        complainantName: wo.complainantName || item.citizenName,
        complainantPhone: wo.complainantPhone || item.citizenPhone,
        aiRootCause: wo.rootCause || item.aiRootCause,
        assignedContractor: wo.assignedContractor,
        contractorPhone: wo.contractorPhone,
        slaHours: wo.slaHours,
        approvedBy: wo.approvedBy,
        totalBudget: Number(wo.totalBudget),
        budgetBreakdown: parseBudgetBreakdown(wo.budgetBreakdownJson),
        issuedDate: wo.dateIssued ? String(wo.dateIssued).split('T')[0] : new Date().toISOString().split('T')[0],
      };
      setActiveWorkOrderDoc(details);
      await fetchGrievances();
      onUpdated?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to issue work order.');
    } finally {
      setIsIssuingWo(false);
    }
  };

  const handleResolveGrievance = async (item: GrievanceItem) => {
    setResolvingTicketId(item.ticketId);
    setError(null);
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    try {
      const res = await fetch(`/api/grievances/${encodeURIComponent(item.ticketId)}/resolve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolutionNotes: 'Field repair verified and work order closed.',
          verifiedByCitizen: true,
          smsMessage: `GramDristi Update: Grievance #${item.ticketId} at ${item.village} has been resolved. Details: ${origin}/report?ticket=${item.ticketId}`,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.message || errBody?.error || `Failed to mark grievance resolved (${res.status})`);
      }
      await fetchGrievances();
      onUpdated?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to resolve grievance.');
    } finally {
      setResolvingTicketId(null);
    }
  };

  const openWorkOrderDoc = async (item: GrievanceItem) => {
    setError(null);
    try {
      const res = await fetch(`/api/work-orders/ticket/${encodeURIComponent(item.ticketId)}`);
      if (!res.ok) {
        throw new Error(
          res.status === 404
            ? `No persisted work order exists for ticket #${item.ticketId}. Issue a work order first.`
            : `Failed to retrieve work order (${res.status}).`,
        );
      }
      const orderData = await res.json();
      const wo = orderData.data;
      if (!wo) {
        throw new Error(`No persisted work order exists for ticket #${item.ticketId}.`);
      }
      const details: WorkOrderDetails = {
        orderId: wo.orderId,
        ticketId: wo.ticketId,
        assetTag: wo.assetId || item.assetTag,
        infraTitle: wo.infraType || item.infraTitle,
        scheme: wo.scheme || item.scheme,
        location: wo.village || `${item.village}, ${item.ward}`,
        district: wo.district || item.district,
        coordinates:
          wo.coordinates ||
          (item.latitude != null && item.longitude != null
            ? `${Number(item.latitude).toFixed(5)} N, ${Number(item.longitude).toFixed(5)} E`
            : 'Coordinates not recorded'),
        complainantName: wo.complainantName || item.citizenName,
        complainantPhone: wo.complainantPhone || item.citizenPhone,
        aiRootCause: wo.rootCause || item.aiRootCause,
        assignedContractor: wo.assignedContractor,
        contractorPhone: wo.contractorPhone,
        slaHours: wo.slaHours,
        approvedBy: wo.approvedBy,
        totalBudget: Number(wo.totalBudget),
        budgetBreakdown: parseBudgetBreakdown(wo.budgetBreakdownJson),
        issuedDate: wo.dateIssued ? String(wo.dateIssued).split('T')[0] : '',
      };
      setActiveWorkOrderDoc(details);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load persisted work order.');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'dispatched':
        return { label: 'Dispatched', bg: '#E0F2FE', color: '#0369A1' };
      case 'work_order_issued':
        return { label: 'Work Order Issued', bg: '#FEF3C7', color: '#B45309' };
      case 'resolved':
        return { label: 'Resolved', bg: '#DCFCE7', color: '#15803D' };
      default:
        return { label: 'Pending Review', bg: '#F1F5F9', color: '#475569' };
    }
  };

  return (
    <div style={{ marginTop: '1.5rem', background: '#FFFFFF', borderRadius: '12px', border: '1px solid #E2E8F0', padding: '1.5rem' }}>
      {/* Header Banner */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#18231f' }}>
            Citizen Grievances & Work Orders
          </h3>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#64748B' }}>
            Frontline village complaints, technician dispatch, and official work orders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchGrievances()}
          disabled={loading}
          style={{
            padding: '0.45rem 0.95rem',
            fontSize: '0.82rem',
            fontWeight: 600,
            borderRadius: '6px',
            border: '1px solid #CBD5E1',
            background: '#F8FAFC',
            color: '#1E293B',
            cursor: 'pointer',
          }}
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text"
          placeholder="Search ticket, citizen, village..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{
            padding: '0.45rem 0.75rem',
            fontSize: '0.85rem',
            border: '1px solid #CBD5E1',
            borderRadius: '6px',
            minWidth: '220px',
            flex: 1,
          }}
        />

        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          style={{
            padding: '0.45rem 0.75rem',
            fontSize: '0.85rem',
            border: '1px solid #CBD5E1',
            borderRadius: '6px',
            background: '#FFFFFF',
          }}
        >
          <option value="all">All Sectors</option>
          <option value="water">Drinking Water (JJM)</option>
          <option value="energy">Rural Energy (PM-KUSUM)</option>
          <option value="irrigation">Irrigation & Sluice</option>
          <option value="health">Rural Healthcare (NHM)</option>
          <option value="roads">Roads & Culverts</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: '0.45rem 0.75rem',
            fontSize: '0.85rem',
            border: '1px solid #CBD5E1',
            borderRadius: '6px',
            background: '#FFFFFF',
          }}
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending Review</option>
          <option value="dispatched">Lineman Dispatched</option>
          <option value="work_order_issued">Work Order Issued</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {error && (
        <div style={{ padding: '0.75rem 1rem', background: '#FEE2E2', border: '1px solid #FCA5A5', borderRadius: '6px', color: '#991B1B', fontSize: '0.85rem', marginBottom: '1rem' }}>
          {error}
        </div>
      )}

      {/* Grievances Table */}
      <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: '8px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #CBD5E1' }}>
              <th style={{ padding: '0.65rem 0.85rem', color: '#475569', fontWeight: 700 }}>Ticket</th>
              <th style={{ padding: '0.65rem 0.85rem', color: '#475569', fontWeight: 700 }}>Citizen & Location</th>
              <th style={{ padding: '0.65rem 0.85rem', color: '#475569', fontWeight: 700 }}>Infrastructure & Scheme</th>
              <th style={{ padding: '0.65rem 0.85rem', color: '#475569', fontWeight: 700 }}>AI Root Cause Diagnosis</th>
              <th style={{ padding: '0.65rem 0.85rem', color: '#475569', fontWeight: 700 }}>Status</th>
              <th style={{ padding: '0.65rem 0.85rem', color: '#475569', fontWeight: 700, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {grievances.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>
                  {loading ? 'Loading grievances from PostgreSQL database...' : 'No grievances match the current filter.'}
                </td>
              </tr>
            ) : (
              grievances.map((item) => {
                const badge = getStatusBadge(item.status);
                return (
                  <tr key={item.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '0.65rem 0.85rem', whiteSpace: 'nowrap' }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#173D32' }}>
                        #{item.ticketId}
                      </span>
                      <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: 2 }}>
                        {item.priority} Priority
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem' }}>
                      <div style={{ fontWeight: 600, color: '#1E293B' }}>{item.citizenName}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                        +91 {item.citizenPhone} &bull; {item.village}, {item.ward}
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem' }}>
                      <div style={{ fontWeight: 600, color: '#0F172A' }}>{item.infraTitle}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                        {item.scheme} &bull; Pop: {item.affectedPopulation}
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', maxWidth: '280px' }}>
                      <div style={{ fontSize: '0.8rem', color: '#334155', lineHeight: 1.35 }}>
                        {item.aiRootCause || item.description}
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '4px',
                          background: badge.bg,
                          color: badge.color,
                        }}
                      >
                        {badge.label}
                      </span>
                      {(item.assignedLineman?.name || item.assignedLinemanName) && (
                        <div style={{ fontSize: '0.72rem', color: '#0369A1', marginTop: 3 }}>
                          Assigned: {item.assignedLineman?.name || item.assignedLinemanName}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                        {item.status.toLowerCase() === 'pending' && (
                          <button
                            type="button"
                            onClick={() => openDispatchModal(item)}
                            style={{
                              padding: '0.35rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              background: '#173D32',
                              color: '#FFFFFF',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                            }}
                          >
                            Dispatch Lineman
                          </button>
                        )}

                        {item.status.toLowerCase() === 'dispatched' && (
                          <button
                            type="button"
                            onClick={() => void handleCreateWorkOrder(item)}
                            disabled={isIssuingWo}
                            style={{
                              padding: '0.35rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              background: '#B7A16A',
                              color: '#173D32',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                            }}
                          >
                            Issue Work Order
                          </button>
                        )}

                        {item.status.toLowerCase() === 'work_order_issued' && (
                          <button
                            type="button"
                            onClick={() => void handleResolveGrievance(item)}
                            disabled={resolvingTicketId === item.ticketId}
                            style={{
                              padding: '0.35rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              background: '#15803D',
                              color: '#FFFFFF',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: resolvingTicketId === item.ticketId ? 'wait' : 'pointer',
                            }}
                          >
                            {resolvingTicketId === item.ticketId ? 'Resolving...' : 'Mark Resolved'}
                          </button>
                        )}

                        {(item.status.toLowerCase() === 'work_order_issued' ||
                          item.status.toLowerCase() === 'resolved') && (
                          <button
                            type="button"
                            onClick={() => void openWorkOrderDoc(item)}
                            style={{
                              padding: '0.35rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              background: '#F1F5F9',
                              color: '#1E293B',
                              border: '1px solid #CBD5E1',
                              borderRadius: '4px',
                              cursor: 'pointer',
                            }}
                          >
                            Official PDF
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Lineman Dispatch Modal rendered in document.body to avoid transformed container clipping */}
      {dispatchModalTicket &&
        (() => {
          const dispatchOverlay = (
            <div
              role="dialog"
              aria-modal="true"
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(15, 23, 42, 0.7)',
                backdropFilter: 'blur(4px)',
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1.5rem',
              }}
            >
              <div
                style={{
                  background: '#FFFFFF',
                  borderRadius: '10px',
                  maxWidth: '520px',
                  width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
            }}
          >
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.1rem', fontWeight: 800, color: '#173D32' }}>
              Dispatch Certified Field Lineman
            </h4>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.82rem', color: '#64748B' }}>
              Assigning a field technician will update ticket #{dispatchModalTicket.ticketId} and automatically trigger a Kafka event to dispatch the tracking SMS to citizen {dispatchModalTicket.citizenName} (+91 {dispatchModalTicket.citizenPhone}).
            </p>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.3rem' }}>
                Select Field Technician:
              </label>
              <select
                value={selectedLinemanName}
                onChange={(e) => {
                  setSelectedLinemanName(e.target.value);
                  const found = availableLinemen.find((l) => l.name === e.target.value);
                  if (found) setSelectedLinemanPhone(found.phone);
                }}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
              >
                {availableLinemen.map((l) => (
                  <option key={l.id} value={l.name}>
                    {l.name} &bull; {l.role} ({l.activeTickets} active tickets)
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.3rem' }}>
                Estimated Time of Arrival (ETA Hours):
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={etaHours}
                onChange={(e) => setEtaHours(Number(e.target.value))}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
              />
            </div>

            {linemenError && (
              <div style={{ padding: '0.55rem 0.75rem', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '6px', color: '#991B1B', fontSize: '0.78rem', marginBottom: '0.85rem' }}>
                {linemenError}
              </div>
            )}

            {dispatchNotice && (
              <div style={{ padding: '0.65rem 0.85rem', background: '#F0FDF4', border: '1px solid #86EFAC', borderRadius: '6px', color: '#166534', fontSize: '0.8rem', marginBottom: '1rem' }}>
                {dispatchNotice}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setDispatchModalTicket(null)}
                style={{
                  padding: '0.45rem 0.95rem',
                  fontSize: '0.82rem',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E1',
                  background: '#F8FAFC',
                  color: '#475569',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDispatch}
                disabled={isDispatching}
                style={{
                  padding: '0.45rem 1.15rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  borderRadius: '6px',
                  border: 'none',
                  background: '#173D32',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                {isDispatching ? 'Dispatching & Streaming Event...' : 'Confirm Dispatch & Send SMS'}
              </button>
            </div>
          </div>
        </div>
          );
          return typeof document !== 'undefined'
            ? createPortal(dispatchOverlay, document.body)
            : dispatchOverlay;
        })()}

      {/* Official Government Work Order Modal */}
      {activeWorkOrderDoc && (
        <GovernmentWorkOrderModal
          workOrder={activeWorkOrderDoc}
          onClose={() => setActiveWorkOrderDoc(null)}
        />
      )}
    </div>
  );
}
