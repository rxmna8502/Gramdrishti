'use client';

// Purpose: Officer Citizen Grievance Inbox & Work Order Operations Center for GramDristi.
// Why it exists: Empowers Gram Panchayat secretaries, Sarpanches, and Block Development Officers to review frontline citizen complaints, listen to audio notes, inspect photos, assign linemen, generate official work orders, and trigger SMS updates.
// Architecture fit: Bridges frontline citizen input from /report and the SMS Gateway into the GramDristi root-cause intelligence engine.

import React, { useState } from 'react';
import { WorkOrderModal, WorkOrderData } from './work-order-modal';
import { RuralGisMap, GisAssetPin } from './rural-gis-map';

export interface OfficerGrievance {
  id: string;
  citizenName: string;
  citizenPhone: string;
  village: string;
  ward: string;
  category: 'water' | 'energy' | 'irrigation' | 'roads';
  assetTag: string;
  infraTitle: string;
  scheme: string;
  description: string;
  submittedAt: string;
  status: 'pending' | 'dispatched' | 'work_order_issued' | 'resolved';
  priority: 'Normal' | 'High' | 'Emergency';
  aiRootCause: string;
  affectedPopulation: number;
  hasAudio: boolean;
  audioDurationSec?: number;
  assignedLineman?: {
    name: string;
    phone: string;
    etaHours: number;
  };
  workOrderId?: string;
  workOrderBudget?: number;
  lastSmsSent?: string;
}

const INITIAL_GRIEVANCES: OfficerGrievance[] = [
  {
    id: 'GD-CIV-22535',
    citizenName: 'Ramana',
    citizenPhone: '9182586145',
    village: 'Pipri Gram Panchayat',
    ward: 'Ward 03',
    category: 'water',
    assetTag: 'BW-704',
    infraTitle: 'Dual-Pump Borewell Standpost',
    scheme: 'Jal Jeevan Mission (JJM)',
    description: 'Borewell pump motor burned out after severe line voltage fluctuation. Drinking water supply cut off for 400+ residents.',
    submittedAt: '03 Nov 2026, 20:13 IST',
    status: 'dispatched',
    priority: 'High',
    aiRootCause: 'Phase unbalance on 11kV agricultural feeder caused thermal overload trip and secondary coil burnout.',
    affectedPopulation: 420,
    hasAudio: true,
    audioDurationSec: 14,
    assignedLineman: {
      name: 'Ramesh Naik',
      phone: '+91 94401 23456',
      etaHours: 3,
    },
    workOrderId: 'GP-PIP-2026-089',
    workOrderBudget: 14200,
    lastSmsSent: '03 Nov 2026, 20:23 IST (via Android Gateway)',
  },
  {
    id: 'GD-CIV-58291',
    citizenName: 'Suresh Reddy',
    citizenPhone: '9876543210',
    village: 'Vemulawada Rural',
    ward: 'North Feeder Zone',
    category: 'energy',
    assetTag: 'TX-102',
    infraTitle: '25 kVA Distribution Transformer',
    scheme: 'PM-KUSUM Feeder Solarization',
    description: 'Transformer leaking dielectric oil and smoking during afternoon pump cycle. Entire agricultural feeder tripped.',
    submittedAt: '02 Nov 2026, 14:45 IST',
    status: 'work_order_issued',
    priority: 'Emergency',
    aiRootCause: 'Concurrent motor inductive startup surges exceeded rated 25 kVA thermal dissipation limits.',
    affectedPopulation: 680,
    hasAudio: false,
    assignedLineman: {
      name: 'Mohan Krishna',
      phone: '+91 98480 11223',
      etaHours: 1,
    },
    workOrderId: 'GP-VEM-2026-042',
    workOrderBudget: 28500,
    lastSmsSent: '03 Nov 2026, 16:35 IST',
  },
  {
    id: 'GD-CIV-10943',
    citizenName: 'Lakshmi Bai',
    citizenPhone: '9988776655',
    village: 'Rampur Panchayat',
    ward: 'Ayacut Distributary',
    category: 'irrigation',
    assetTag: 'SG-405',
    infraTitle: 'Canal Distributary Sluice Gate #04',
    scheme: 'State Irrigation Ayacut Fund',
    description: 'Sluice gate spindle stuck due to silt and weed block. Tail-end paddy crops dying from water starvation.',
    submittedAt: '30 Oct 2026, 11:00 IST',
    status: 'resolved',
    priority: 'Normal',
    aiRootCause: 'Monsoon silt accumulation around gear mechanism without scheduled desiltation.',
    affectedPopulation: 290,
    hasAudio: true,
    audioDurationSec: 22,
    assignedLineman: {
      name: 'Anil Kumar',
      phone: '+91 99490 88776',
      etaHours: 0,
    },
    workOrderId: 'GP-RAM-2026-015',
    workOrderBudget: 8400,
    lastSmsSent: '02 Nov 2026, 17:10 IST',
  },
  {
    id: 'GD-CIV-88312',
    citizenName: 'B. Mallaiah',
    citizenPhone: '9440212345',
    village: 'Pipri Gram Panchayat',
    ward: 'Ward 01',
    category: 'roads',
    assetTag: 'RD-209',
    infraTitle: 'Gram Panchayat Approach Road Culvert',
    scheme: 'PMGSY Rural Connectivity',
    description: 'Heavy tractor traffic collapsed concrete pipe culvert wing wall. Narrow passage poses hazard to school bus.',
    submittedAt: '04 Nov 2026, 08:30 IST',
    status: 'pending',
    priority: 'High',
    aiRootCause: 'Subgrade soil scouring underneath reinforced culvert foundation after monsoon flash run-off.',
    affectedPopulation: 550,
    hasAudio: false,
  },
];

export function OfficerGrievanceFeed() {
  const [grievances, setGrievances] = useState<OfficerGrievance[]>(INITIAL_GRIEVANCES);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGrievance, setSelectedGrievance] = useState<OfficerGrievance>(INITIAL_GRIEVANCES[0]);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioProgress, setAudioProgress] = useState(0);

  // Fetch live grievances from PostgreSQL core-backend on mount
  React.useEffect(() => {
    const backendUrl = process.env.NEXT_PUBLIC_CORE_BACKEND_URL || 'http://localhost:8080';
    fetch(`${backendUrl}/api/v1/grievances?size=50`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (payload?.data?.content && Array.isArray(payload.data.content) && payload.data.content.length > 0) {
          const liveList: OfficerGrievance[] = payload.data.content.map((d: any) => ({
            id: d.ticketId,
            citizenName: d.citizenName,
            citizenPhone: d.citizenPhone,
            village: d.village,
            ward: d.ward || 'Ward 01',
            category: (d.category as any) || 'water',
            assetTag: d.assetTag,
            infraTitle: d.infraTitle,
            scheme: d.scheme,
            description: d.description,
            submittedAt: d.createdAt ? new Date(d.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Recently',
            status: (d.status as any) || 'pending',
            priority: (d.priority as any) || 'Normal',
            aiRootCause: d.aiRootCause || 'Under inspection.',
            affectedPopulation: d.affectedPopulation || 150,
            hasAudio: Boolean(d.voiceUrl),
            assignedLineman: d.assignedLineman ? {
              name: d.assignedLineman.name,
              phone: d.assignedLineman.phone,
              etaHours: d.linemanEtaHours || 3,
            } : undefined,
            workOrderId: d.stage >= 4 ? `GP-PIP-2026-${d.ticketId.slice(-3)}` : undefined,
            workOrderBudget: 14200,
            lastSmsSent: d.lastSmsSent,
          }));
          setGrievances(liveList);
          setSelectedGrievance(liveList[0]);
        }
      })
      .catch(() => {
        // Keep initial mock list on connection failure
      });
  }, []);

  // Work Order Modal State
  const [workOrderModalOpen, setWorkOrderModalOpen] = useState(false);
  const [currentWorkOrderData, setCurrentWorkOrderData] = useState<WorkOrderData | null>(null);

  // SMS Notification Toast
  const [smsNotification, setSmsNotification] = useState<string | null>(null);
  const [isSendingSms, setIsSendingSms] = useState(false);

  // Filtered List
  const filtered = grievances.filter((g) => {
    if (filterStatus !== 'all' && g.status !== filterStatus) return false;
    if (filterCategory !== 'all' && g.category !== filterCategory) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        g.id.toLowerCase().includes(q) ||
        g.citizenName.toLowerCase().includes(q) ||
        g.citizenPhone.includes(q) ||
        g.assetTag.toLowerCase().includes(q) ||
        g.village.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Handle Audio Note Play Simulation
  const handleToggleAudio = (id: string, durationSec: number = 15) => {
    if (playingAudioId === id) {
      setPlayingAudioId(null);
      setAudioProgress(0);
      return;
    }
    setPlayingAudioId(id);
    setAudioProgress(0);

    const interval = 200;
    const step = 100 / (durationSec * (1000 / interval));
    const timer = setInterval(() => {
      setAudioProgress((prev) => {
        if (prev >= 100) {
          clearInterval(timer);
          setPlayingAudioId(null);
          return 0;
        }
        return prev + step;
      });
    }, interval);
  };

  // Dispatch Lineman & Notify Citizen
  const handleDispatchLineman = async (grievance: OfficerGrievance) => {
    setIsSendingSms(true);
    const updatedLineman = {
      name: 'Ramesh Naik (Field Electrical Engg)',
      phone: '+91 94401 23456',
      etaHours: 2,
    };

    const smsText = `GramDristi Update: Lineman Ramesh Naik (+91 9440123456) dispatched for ticket #${grievance.id} at ${grievance.village}. Expected arrival within 2 hours.`;

    try {
      const gatewayUrl = typeof window !== 'undefined' ? localStorage.getItem('gramdristi_mobile_gateway_url') : null;
      await fetch('/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: grievance.citizenPhone,
          text: smsText,
          gatewayUrl: gatewayUrl || undefined,
        }),
      });
    } catch {
      // Fallback intent
    }

    // Sync dispatch to Spring Boot backend
    try {
      const backendUrl = process.env.NEXT_PUBLIC_CORE_BACKEND_URL || 'http://localhost:8080';
      await fetch(`${backendUrl}/api/v1/grievances/${grievance.id}/dispatch`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          linemanName: updatedLineman.name,
          linemanPhone: updatedLineman.phone,
          etaHours: 2,
          smsMessage: smsText,
        }),
      });
    } catch {
      // Offline fallback
    }

    setGrievances((prev) =>
      prev.map((g) =>
        g.id === grievance.id
          ? {
              ...g,
              status: 'dispatched',
              assignedLineman: updatedLineman,
              lastSmsSent: `Just now via SMS Gateway (+91 ${g.citizenPhone})`,
            }
          : g
      )
    );

    setSelectedGrievance((prev) =>
      prev.id === grievance.id
        ? {
            ...prev,
            status: 'dispatched',
            assignedLineman: updatedLineman,
            lastSmsSent: `Just now via SMS Gateway (+91 ${prev.citizenPhone})`,
          }
        : prev
    );

    setIsSendingSms(false);
    setSmsNotification(`SMS dispatched to ${grievance.citizenName} (+91 ${grievance.citizenPhone})`);
    setTimeout(() => setSmsNotification(null), 4000);
  };

  // Open Printable Work Order
  const handleOpenWorkOrder = (grievance: OfficerGrievance) => {
    const orderData: WorkOrderData = {
      orderId: grievance.workOrderId || `GP-PIP-2026-${grievance.id.slice(-3)}`,
      ticketId: grievance.id,
      assetId: grievance.assetTag,
      infraType: grievance.infraTitle,
      scheme: grievance.scheme,
      village: `${grievance.village}, ${grievance.ward}`,
      district: 'Rajanna Sircilla',
      coordinates: '18.52043 N, 73.85674 E',
      complainantName: grievance.citizenName,
      complainantPhone: `+91 ${grievance.citizenPhone}`,
      rootCause: grievance.aiRootCause,
      assignedContractor: grievance.assignedLineman?.name || 'Gram Panchayat Engineering Department',
      contractorPhone: grievance.assignedLineman?.phone || '+91 94401 23456',
      slaHours: grievance.priority === 'Emergency' ? 24 : 48,
      dateIssued: '04 Nov 2026',
      budgetBreakdown: [
        { item: 'Component Replacement / Overhaul', cost: 7500 },
        { item: 'Field Electrical Materials & Consumables', cost: 3200 },
        { item: 'Certified Lineman / Masonry Labor', cost: 2500 },
        { item: 'Site Inspection & Water Quality Audit', cost: 1000 },
      ],
      totalBudget: grievance.workOrderBudget || 14200,
    };

    // Persist work order to Spring Boot backend
    try {
      const backendUrl = process.env.NEXT_PUBLIC_CORE_BACKEND_URL || 'http://localhost:8080';
      fetch(`${backendUrl}/api/v1/work-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId: grievance.id,
          approvedBy: 'K. Venkateshwar Rao (Panchayat Secretary)',
          totalBudget: grievance.workOrderBudget || 14200,
          assignedContractor: grievance.assignedLineman?.name || 'Gram Panchayat Engineering Department',
          contractorPhone: grievance.assignedLineman?.phone || '+91 94401 23456',
          slaHours: grievance.priority === 'Emergency' ? 24 : 48,
        }),
      }).catch(() => {});
    } catch {
      // Offline fallback
    }

    setCurrentWorkOrderData(orderData);
    setWorkOrderModalOpen(true);
  };

  const getStatusBadge = (status: OfficerGrievance['status']) => {
    switch (status) {
      case 'pending':
        return { label: 'Pending Review', bg: '#fef2f2', color: '#991b1b', border: '#fecaca' };
      case 'dispatched':
        return { label: 'Lineman Dispatched', bg: '#fefce8', color: '#854d0e', border: '#fde047' };
      case 'work_order_issued':
        return { label: 'Work Order Issued', bg: '#eff6ff', color: '#1e40af', border: '#bfdbfe' };
      case 'resolved':
        return { label: 'Resolved & Verified', bg: '#f0fdf4', color: '#166534', border: '#bbf7d0' };
    }
  };

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Header Banner */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e8e5d9',
          borderRadius: 12,
          padding: '18px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <span
            style={{
              fontSize: 11,
              fontWeight: 800,
              textTransform: 'uppercase',
              color: '#173D32',
              letterSpacing: '0.06em',
            }}
          >
            Gram Panchayat Grievance & Work Order Inbox
          </span>
          <h2 style={{ fontSize: 20, fontWeight: 700, color: '#173D32', margin: '4px 0 2px 0' }}>
            Live Citizen Incident Feed & Field Operations
          </h2>
          <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
            Frontline complaints submitted via QR scan, audio notes, and the mobile SMS gateway across rural wards.
          </p>
        </div>

        {/* Quick Filter Counts */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 14px', textAlign: 'center' }}>
            <span style={{ display: 'block', fontSize: 11, color: '#64748b', fontWeight: 600 }}>Total Active</span>
            <strong style={{ fontSize: 16, color: '#0f172a' }}>{grievances.length}</strong>
          </div>
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 14px', textAlign: 'center' }}>
            <span style={{ display: 'block', fontSize: 11, color: '#991b1b', fontWeight: 600 }}>Pending</span>
            <strong style={{ fontSize: 16, color: '#991b1b' }}>
              {grievances.filter((g) => g.status === 'pending').length}
            </strong>
          </div>
          <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '8px 14px', textAlign: 'center' }}>
            <span style={{ display: 'block', fontSize: 11, color: '#166534', fontWeight: 600 }}>Resolved</span>
            <strong style={{ fontSize: 16, color: '#166534' }}>
              {grievances.filter((g) => g.status === 'resolved').length}
            </strong>
          </div>
        </div>
      </div>

      {/* SMS Alert Toast */}
      {smsNotification && (
        <div
          style={{
            background: '#f0fdf4',
            border: '1px solid #86efac',
            color: '#166534',
            padding: '12px 20px',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span>✓</span>
          <span>{smsNotification}</span>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
          background: '#ffffff',
          border: '1px solid #e8e5d9',
          borderRadius: 10,
          padding: 12,
        }}
      >
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by Ticket ID, citizen name, phone, or village..."
          style={{
            flex: 1,
            minWidth: 240,
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            fontSize: 13,
          }}
        />

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          style={{
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            fontSize: 13,
            background: '#ffffff',
            fontWeight: 600,
          }}
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="dispatched">Dispatched</option>
          <option value="work_order_issued">Work Order Issued</option>
          <option value="resolved">Resolved</option>
        </select>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          style={{
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            fontSize: 13,
            background: '#ffffff',
            fontWeight: 600,
          }}
        >
          <option value="all">All Sectors</option>
          <option value="water">Drinking Water</option>
          <option value="energy">Power & Feeder</option>
          <option value="irrigation">Irrigation</option>
          <option value="roads">Roads & Civil</option>
        </select>
      </div>

      {/* Main Grid: List on Left, Detail & Actions on Right */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* Left Column: Incident List */}
        <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
          {filtered.map((item) => {
            const badge = getStatusBadge(item.status);
            const isSelected = selectedGrievance.id === item.id;
            return (
              <div
                key={item.id}
                onClick={() => setSelectedGrievance(item)}
                style={{
                  background: isSelected ? '#f8fafc' : '#ffffff',
                  border: isSelected ? '2px solid #173D32' : '1px solid #e2e8f0',
                  borderRadius: 10,
                  padding: 16,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  boxShadow: isSelected ? '0 4px 12px rgba(23, 61, 50, 0.1)' : 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 13, color: '#173D32', fontFamily: 'ui-monospace, monospace' }}>
                      {item.id}
                    </strong>
                    <span
                      style={{
                        background: badge.bg,
                        color: badge.color,
                        border: `1px solid ${badge.border}`,
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 4,
                      }}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: '#94a3b8' }}>{item.submittedAt.split(',')[0]}</span>
                </div>

                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                  {item.infraTitle} ({item.assetTag})
                </div>

                <p style={{ margin: '0 0 10px 0', fontSize: 12, color: '#475569', lineHeight: 1.4 }}>
                  {item.description.slice(0, 110)}...
                </p>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b' }}>
                  <span>{item.village}, {item.ward}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {item.hasAudio && (
                      <span style={{ background: '#e0e7ff', color: '#3730a3', padding: '1px 5px', borderRadius: 3, fontWeight: 700 }}>
                        VOICE NOTE
                      </span>
                    )}
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>{item.citizenName}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Column: Selected Incident Detail & Operational Actions */}
        {selectedGrievance && (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e8e5d9',
              borderRadius: 12,
              padding: 22,
              display: 'grid',
              gap: 18,
              alignContent: 'start',
            }}
          >
            {/* Top Details */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontFamily: 'ui-monospace, monospace', color: '#173D32', fontWeight: 800 }}>
                  {selectedGrievance.id}
                </span>
                <span
                  style={{
                    background: selectedGrievance.priority === 'Emergency' ? '#fef2f2' : '#fefce8',
                    color: selectedGrievance.priority === 'Emergency' ? '#991b1b' : '#854d0e',
                    border: '1px solid #fde047',
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 4,
                  }}
                >
                  {selectedGrievance.priority} Priority
                </span>
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 700, color: '#173D32', margin: '0 0 4px 0' }}>
                {selectedGrievance.infraTitle}
              </h3>
              <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                Asset Tag: <strong>{selectedGrievance.assetTag}</strong> | Scheme: <strong>{selectedGrievance.scheme}</strong>
              </p>
            </div>

            {/* Complainant Card */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 12,
                display: 'grid',
                gap: 4,
                fontSize: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Complainant:</span>
                <strong style={{ color: '#0f172a' }}>{selectedGrievance.citizenName}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Phone:</span>
                <a href={`tel:+91${selectedGrievance.citizenPhone}`} style={{ color: '#166534', fontWeight: 700 }}>
                  +91 {selectedGrievance.citizenPhone}
                </a>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Location:</span>
                <span>{selectedGrievance.village}, {selectedGrievance.ward}</span>
              </div>
            </div>

            {/* Voice Note Player (if available) */}
            {selectedGrievance.hasAudio && (
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: 8,
                  padding: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#166534' }}>Citizen Audio Recording</span>
                    <span style={{ fontSize: 11, color: '#15803d' }}>({selectedGrievance.audioDurationSec}s)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAudio(selectedGrievance.id, selectedGrievance.audioDurationSec)}
                    style={{
                      background: playingAudioId === selectedGrievance.id ? '#991b1b' : '#166534',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 4,
                      padding: '4px 10px',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {playingAudioId === selectedGrievance.id ? 'Pause Audio' : 'Play Voice Note'}
                  </button>
                </div>

                {/* Audio Progress Bar */}
                <div style={{ height: 6, background: '#bbf7d0', borderRadius: 3, overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      background: '#166534',
                      width: `${playingAudioId === selectedGrievance.id ? audioProgress : 0}%`,
                      transition: 'width 0.2s linear',
                    }}
                  />
                </div>
              </div>
            )}

            {/* AI Root-Cause Hypothesis Box */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderLeft: '4px solid #173D32',
                borderRadius: 6,
                padding: 12,
                fontSize: 12,
              }}
            >
              <div style={{ fontWeight: 700, color: '#173D32', marginBottom: 4 }}>
                GramDristi Root-Cause Intelligence
              </div>
              <p style={{ margin: '0 0 6px 0', color: '#334155', lineHeight: 1.5 }}>
                {selectedGrievance.aiRootCause}
              </p>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                Estimated Beneficiary Impact: <strong>{selectedGrievance.affectedPopulation} residents</strong>
              </div>
            </div>

            {/* Lineman Assignment Box */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 14,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>
                Assigned Field Technician
              </div>
              {selectedGrievance.assignedLineman ? (
                <div style={{ fontSize: 12, color: '#334155', display: 'grid', gap: 4 }}>
                  <div>Name: <strong>{selectedGrievance.assignedLineman.name}</strong></div>
                  <div>Phone: <strong>{selectedGrievance.assignedLineman.phone}</strong></div>
                  <div>Status: Dispatched (ETA {selectedGrievance.assignedLineman.etaHours} hrs)</div>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  No technician dispatched yet. Click below to assign certified Gram Panchayat electrical crew.
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'grid', gap: 8 }}>
              {selectedGrievance.status === 'pending' && (
                <button
                  type="button"
                  disabled={isSendingSms}
                  onClick={() => handleDispatchLineman(selectedGrievance)}
                  style={{
                    background: '#166534',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 6,
                    padding: '10px 16px',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {isSendingSms ? 'Dispatching & Notifying Citizen...' : 'Dispatch Lineman & Send Citizen SMS'}
                </button>
              )}

              <button
                type="button"
                onClick={() => handleOpenWorkOrder(selectedGrievance)}
                style={{
                  background: '#173D32',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 6,
                  padding: '10px 16px',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span>Generate Official Gram Panchayat Work Order (PDF)</span>
              </button>

              {selectedGrievance.lastSmsSent && (
                <div style={{ fontSize: 11, color: '#166534', textAlign: 'center' }}>
                  Last SMS: {selectedGrievance.lastSmsSent}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Embedded Topographical Asset Layer */}
      <div style={{ marginTop: 12 }}>
        <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, color: '#173D32', margin: 0 }}>
            Rural Infrastructure GIS Layer (Asset Locations & Telemetry)
          </h3>
          <span style={{ fontSize: 12, color: '#64748b' }}>Interactive SVG Topography</span>
        </div>
        <RuralGisMap
          selectedAssetId={selectedGrievance?.assetTag}
          onSelectAsset={(pin: GisAssetPin) => {
            const match = grievances.find((g) => g.assetTag === pin.id);
            if (match) setSelectedGrievance(match);
          }}
        />
      </div>

      {/* Work Order Modal */}
      {currentWorkOrderData && (
        <WorkOrderModal
          isOpen={workOrderModalOpen}
          onClose={() => setWorkOrderModalOpen(false)}
          order={currentWorkOrderData}
        />
      )}
    </div>
  );
}

