'use client';

import React, { useState, useEffect, useCallback } from 'react';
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
  priority: string;
  status: string;
  aiRootCause: string;
  affectedPopulation: number;
  recommendedScheme: string;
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

export function GrievanceWorkOrderCenter() {
  const [grievances, setGrievances] = useState<GrievanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sectorFilter, setSectorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Lineman Dispatch Modal State
  const [dispatchModalTicket, setDispatchModalTicket] = useState<GrievanceItem | null>(null);
  const [availableLinemen, setAvailableLinemen] = useState<LinemanSummary[]>([]);
  const [selectedLinemanName, setSelectedLinemanName] = useState('Mahesh Goud');
  const [selectedLinemanPhone, setSelectedLinemanPhone] = useState('+91 94401 99887');
  const [etaHours, setEtaHours] = useState(2);
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<string | null>(null);

  // Work Order Tender Modal State
  const [activeWorkOrderDoc, setActiveWorkOrderDoc] = useState<WorkOrderDetails | null>(null);

  // Quick Issue Work Order State
  const [issuingTicket, setIssuingTicket] = useState<GrievanceItem | null>(null);
  const [isIssuingWo, setIsIssuingWo] = useState(false);

  const fetchGrievances = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (sectorFilter !== 'all') params.set('category', sectorFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (searchTerm.trim()) params.set('search', searchTerm.trim());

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

  // Load Linemen for Dispatch Modal
  const loadLinemen = async () => {
    try {
      const res = await fetch('http://localhost:8080/api/v1/grievances/linemen');
      if (res.ok) {
        const data = await res.json();
        setAvailableLinemen(data.data || []);
      }
    } catch {
      // Fallback predefined certified technicians
      setAvailableLinemen([
        { id: '1', name: 'Mahesh Goud', role: 'Certified Field Electrician', phone: '+91 94401 99887', village: 'Pipri', activeTickets: 2 },
        { id: '2', name: 'Srikanth Reddy', role: 'Hydraulic Pipe Fitter', phone: '+91 94401 23456', village: 'Pipri', activeTickets: 1 },
        { id: '3', name: 'Ramesh Naik', role: 'Junior Civil Technician', phone: '+91 94401 55667', village: 'Pipri', activeTickets: 0 },
      ]);
    }
  };

  const openDispatchModal = (item: GrievanceItem) => {
    setDispatchModalTicket(item);
    setDispatchNotice(null);
    void loadLinemen();
  };

  const handleDispatch = async () => {
    if (!dispatchModalTicket) return;
    setIsDispatching(true);
    setDispatchNotice(null);

    try {
      const res = await fetch(`/api/grievances/${dispatchModalTicket.ticketId}/dispatch`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          linemanName: selectedLinemanName,
          linemanPhone: selectedLinemanPhone,
          etaHours: etaHours,
          smsMessage: `GramDristi Alert: Lineman ${selectedLinemanName} dispatched for ticket #${dispatchModalTicket.ticketId}. ETA: ${etaHours} hours. Tracking: http://localhost:3000/report?ticket=${dispatchModalTicket.ticketId}`,
        }),
      });

      if (!res.ok) throw new Error('Dispatch failed');
      const updated = await res.json();
      setDispatchNotice(`Lineman ${selectedLinemanName} dispatched! Kafka outbox event published and citizen SMS queued.`);
      setTimeout(() => {
        setDispatchModalTicket(null);
        void fetchGrievances();
      }, 1800);
    } catch {
      setDispatchNotice('Failed to dispatch lineman. Please check backend connection.');
    } finally {
      setIsDispatching(false);
    }
  };

  const handleCreateWorkOrder = async (item: GrievanceItem) => {
    setIsIssuingWo(true);
    try {
      const res = await fetch('/api/work-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId: item.ticketId,
          assignedContractor: item.assignedLinemanName || 'Gram Panchayat Engineering Cell',
          contractorPhone: item.assignedLinemanPhone || '+91 94401 23456',
          slaHours: 48,
          approvedBy: 'District Collector & Panchayat Officer',
          totalBudget: 14200.0,
        }),
      });

      if (res.ok) {
        const orderData = await res.json();
        const wo = orderData.data;
        const details: WorkOrderDetails = {
          orderId: wo.orderId,
          ticketId: wo.ticketId,
          assetTag: wo.assetTag || item.assetTag,
          infraTitle: wo.infraTitle || item.infraTitle,
          scheme: wo.scheme || item.scheme,
          location: wo.location || `${item.village}, ${item.ward}`,
          district: wo.district || item.district,
          coordinates: wo.coordinates || '18.52043° N, 73.85674° E',
          complainantName: wo.complainantName || item.citizenName,
          complainantPhone: wo.complainantPhone || item.citizenPhone,
          aiRootCause: wo.aiRootCause || item.aiRootCause,
          assignedContractor: wo.assignedContractor,
          contractorPhone: wo.contractorPhone,
          slaHours: wo.slaHours,
          approvedBy: wo.approvedBy,
          totalBudget: Number(wo.totalBudget),
          budgetBreakdown: [
            { item: 'Component Overhaul / Rewinding', cost: 7500 },
            { item: 'Field Materials & Consumables', cost: 3200 },
            { item: 'Certified Lineman Skilled Labor', cost: 2500 },
            { item: 'Safety & Quality Certification', cost: 1000 },
          ],
          issuedDate: wo.dateIssued ? wo.dateIssued.split('T')[0] : new Date().toISOString().split('T')[0],
        };
        setActiveWorkOrderDoc(details);
        void fetchGrievances();
      }
    } catch (err) {
      console.warn('Failed to issue work order:', err);
    } finally {
      setIsIssuingWo(false);
      setIssuingTicket(null);
    }
  };

  const openWorkOrderDoc = (item: GrievanceItem) => {
    const details: WorkOrderDetails = {
      orderId: `GP-PIP-2026-${item.ticketId.slice(-3)}`,
      ticketId: item.ticketId,
      assetTag: item.assetTag,
      infraTitle: item.infraTitle,
      scheme: item.scheme,
      location: `${item.village}, ${item.ward}`,
      district: item.district,
      coordinates: '18.52043° N, 73.85674° E',
      complainantName: item.citizenName,
      complainantPhone: item.citizenPhone,
      aiRootCause: item.aiRootCause,
      assignedContractor: item.assignedLinemanName || 'Gram Panchayat Engineering Cell',
      contractorPhone: item.assignedLinemanPhone || '+91 94401 23456',
      slaHours: 48,
      approvedBy: 'District Collector & Panchayat Officer',
      totalBudget: 14200,
      budgetBreakdown: [
        { item: 'Component Overhaul / Rewinding', cost: 7500 },
        { item: 'Field Materials & Consumables', cost: 3200 },
        { item: 'Certified Lineman Skilled Labor', cost: 2500 },
        { item: 'Safety & Quality Certification', cost: 1000 },
      ],
      issuedDate: item.createdAt ? item.createdAt.split('T')[0] : new Date().toISOString().split('T')[0],
    };
    setActiveWorkOrderDoc(details);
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#173D32' }}>
              Citizen Grievances & Work Orders Control Center
            </h3>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '4px', background: '#DCFCE7', color: '#15803D' }}>
              POSTGRESQL LIVE
            </span>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '4px', background: '#E0F2FE', color: '#0369A1' }}>
              KAFKA STREAMING
            </span>
          </div>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#64748B' }}>
            Frontline village complaints, automated AI defect triage, field technician dispatch, and authorized public tenders.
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
          {loading ? 'Refreshing...' : 'Refresh Live Database'}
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
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#173D32' }}>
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
                      {item.assignedLinemanName && (
                        <div style={{ fontSize: '0.72rem', color: '#0369A1', marginTop: 3 }}>
                          Assigned: {item.assignedLinemanName}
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
                            onClick={() => handleCreateWorkOrder(item)}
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

                        <button
                          type="button"
                          onClick={() => openWorkOrderDoc(item)}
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
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Lineman Dispatch Modal */}
      {dispatchModalTicket && (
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
      )}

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
