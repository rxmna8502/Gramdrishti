'use client';

// Purpose: GramDristi Sovereign Knowledge Base & Multimodal RAG Ingestion Center.
// Why it exists: Provides an institutional repository for uploading and querying hydrological,
// engineering, and policy documents grounded in Qdrant vector storage with negative constraint enforcement.
// Architecture fit: Connects the Next.js web portal directly to services/rag-service.

import React, { useState, useEffect, useRef, useCallback } from 'react';

export interface IndexedDocument {
  document_id: string;
  title: string;
  source: string;
  source_url?: string;
  publisher: string;
  publication_date?: string;
  document_version: string;
  language: string;
  domain: string;
  document_type: string;
  chunk_count: number;
  checksum: string;
  ingestion_timestamp: string;
}

export interface RagCitation {
  chunk_id: string;
  document_id: string;
  title: string;
  section: string;
  page?: number | null;
  source: string;
  excerpt: string;
  score: number;
}

export interface RagQueryResult {
  query_id: string;
  query: string;
  support_status: 'SUPPORTED' | 'INSUFFICIENT_EVIDENCE' | 'NEGATIVE_CONSTRAINT_REFUSED';
  answer: string;
  citations: RagCitation[];
  retrieval_latency_ms: number;
  inference_latency_ms: number;
  negative_constraints_enforced: boolean;
  negative_constraint_violations?: string[];
}

export function KnowledgeRagCenter() {
  const [activeTab, setActiveTab] = useState<'ingest' | 'repository' | 'query'>('ingest');
  const [documents, setDocuments] = useState<IndexedDocument[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState('all');

  // Ingestion form state
  const [ingestMode, setIngestMode] = useState<'file' | 'text'>('file');
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docSource, setDocSource] = useState('');
  const [docPublisher, setDocPublisher] = useState('');
  const [docDomain, setDocDomain] = useState('water');
  const [docText, setDocText] = useState('');
  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestResult, setIngestResult] = useState<{ success: boolean; message: string; details?: any } | null>(null);

  // Query console state
  const [queryString, setQueryString] = useState(
    'How do you differentiate physical pipeline leaks from air-lock and what is the BIS fluoride limit?',
  );
  const [isQuerying, setIsQuerying] = useState(false);
  const [queryResult, setQueryResult] = useState<RagQueryResult | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchDocuments = useCallback(async () => {
    setIsLoadingDocs(true);
    try {
      const res = await fetch('/api/knowledge/documents');
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.documents || []);
      }
    } catch (err) {
      console.warn('Failed to fetch documents:', err);
    } finally {
      setIsLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // Handle Drag & Drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      setFileToUpload(droppedFile);
      if (!docTitle) {
        setDocTitle(droppedFile.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '));
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      setFileToUpload(selected);
      if (!docTitle) {
        setDocTitle(selected.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '));
      }
    }
  };

  // Submit Ingestion
  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsIngesting(true);
    setIngestResult(null);

    try {
      if (ingestMode === 'file') {
        if (!fileToUpload) {
          alert('Please select or drop a file to upload.');
          setIsIngesting(false);
          return;
        }

        const formData = new FormData();
        formData.append('file', fileToUpload);
        formData.append('title', docTitle || fileToUpload.name);
        formData.append('source', docSource || 'CIVIC-UPLOAD');
        formData.append('publisher', docPublisher || 'Gram Panchayat Technical Cell');
        formData.append('domain', docDomain);

        const res = await fetch('/api/knowledge/ingest', {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (res.ok && data.success) {
          setIngestResult({
            success: true,
            message: `Document "${docTitle || fileToUpload.name}" successfully indexed into Qdrant.`,
            details: data.document,
          });
          setFileToUpload(null);
          setDocTitle('');
          setDocSource('');
          setDocPublisher('');
          fetchDocuments();
        } else {
          setIngestResult({
            success: false,
            message: data.error || 'Failed to ingest file into RAG service.',
          });
        }
      } else {
        if (!docText.trim() || !docTitle.trim()) {
          alert('Please enter document title and content.');
          setIsIngesting(false);
          return;
        }

        const res = await fetch('/api/knowledge/ingest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: docTitle,
            text: docText,
            source: docSource || 'CIVIC-CIRCULAR',
            publisher: docPublisher || 'Panchayat Engineering Division',
            domain: docDomain,
          }),
        });

        const data = await res.json();
        if (res.ok && data.success) {
          setIngestResult({
            success: true,
            message: `Document "${docTitle}" indexed with ${data.document?.chunk_count || 'multiple'} chunks in Qdrant.`,
            details: data.document,
          });
          setDocTitle('');
          setDocText('');
          setDocSource('');
          setDocPublisher('');
          fetchDocuments();
        } else {
          setIngestResult({
            success: false,
            message: data.error || 'Failed to ingest document text.',
          });
        }
      }
    } catch (err: any) {
      setIngestResult({
        success: false,
        message: err.message || 'Network error communicating with knowledge service.',
      });
    } finally {
      setIsIngesting(false);
    }
  };

  // Run RAG Query
  const handleRunQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryString.trim()) return;

    setIsQuerying(true);
    setQueryResult(null);
    setQueryError(null);

    try {
      const res = await fetch('/api/knowledge/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryString.trim(),
          domain: domainFilter,
          governed_only: true,
          top_k: 5,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setQueryResult(data);
      } else {
        const err = await res.json().catch(() => ({}));
        setQueryError(err.error || 'Failed to execute query against RAG service.');
      }
    } catch (err: any) {
      setQueryError(err.message || 'Failed to communicate with RAG endpoint.');
    } finally {
      setIsQuerying(false);
    }
  };

  // Quick Preset Ingestion Templates
  const loadPreset = (preset: 'jjm' | 'mgnrega' | 'feeder') => {
    setIngestMode('text');
    if (preset === 'jjm') {
      setDocTitle('Jal Jeevan Mission Standard Technical Operating Procedure: Submersible Pump Silt Protection');
      setDocSource('JJM-SOP-2025-V2');
      setDocPublisher('Ministry of Jal Shakti, Rural Water Division');
      setDocDomain('water');
      setDocText(`# Jal Jeevan Mission SOP: Rural Borewell Submersible Protection
## 1. Operating Thresholds
Submersible pumps installed in deep fractured basalt must maintain a minimum suction head of 4.5 meters above the basalt silt bed. When water table drops below the static threshold, cavitation induces severe mechanical vibration, burning out motor coils within 72 hours.

## 2. Mandatory Remediation Protocol
- Install dual dry-run protection sensors at the starter control board.
- Where cavitation occurs, immediate priority is community groundwater recharge via upstream percolation trenches rather than continuous motor coil re-winding tenders.

## 3. Negative Constraints (Prohibited Practices)
- NEVER bypass or jumper the thermal overload protection relay during agricultural low-voltage fluctuations.
- DO NOT deploy high-RPM pumps in silty gravel aquifers without an authorized gravel-pack intake strainer.`);
    } else if (preset === 'mgnrega') {
      setDocTitle('MGNREGA Permissible Works: Water Conservation and Nala Check-Dam Desilting Guidelines');
      setDocSource('MGNREGA-WAT-2025-11');
      setDocPublisher('Ministry of Rural Development');
      setDocDomain('water');
      setDocText(`# MGNREGA Permissible Works: Aquifer Recharge
## 1. Permissible Expenditure
Gram Panchayats are authorized to allocate up to ₹5,00,000 under the Natural Resource Management (NRM) component for:
- Continuous Contour Trenches (CCT) along village watershed ridges.
- De-silting of masonry check-dams and percolation tanks.
- Deepening percolation shafts to expose basalt jointing fractures.

## 2. Labor and Material Convergence
70% of fund allocation must be disbursed toward local village shramdaan labor rosters, with 30% reserved for filter gravel, masonry reinforcement, and silt disposal.`);
    } else {
      setDocTitle('MSEDCL Rural Feeder Voltage Regulation and Distribution Transformer Maintenance Code');
      setDocSource('MSEDCL-TECH-2024-88');
      setDocPublisher('State Electricity Distribution Company');
      setDocDomain('energy');
      setDocText(`# Rural Distribution Feeder Maintenance Code
## 1. Voltage Fluctuation Limits
Agricultural feeders must deliver nominal 415V three-phase supply with an allowable tolerance of ±6%. Sustained drop below 340V causes disproportionate current draw, resulting in transformer fuse blown cycles and motor stator burnout.

## 2. Line Clearing & Load Balancing
Field linemen must balance single-phase household loads across all three feeder phases on a monthly basis to prevent neutral drift.`);
    }
  };

  const DOMAIN_ALIAS_GROUPS: Record<string, string[]> = {
    water: ['water', 'water_sanitation', 'sanitation'],
    water_sanitation: ['water', 'water_sanitation', 'sanitation'],
    sanitation: ['sanitation', 'water', 'water_sanitation'],
    health: ['health', 'healthcare', 'rural_healthcare'],
    healthcare: ['health', 'healthcare', 'rural_healthcare'],
    rural_healthcare: ['health', 'healthcare', 'rural_healthcare'],
    energy: ['energy', 'rural_energy_livelihood', 'livelihood'],
    rural_energy_livelihood: ['energy', 'rural_energy_livelihood', 'livelihood'],
    livelihood: ['livelihood', 'energy', 'rural_energy_livelihood'],
  };

  const filteredDocs = documents.filter((doc) => {
    const matchesSearch =
      doc.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
      doc.source.toLowerCase().includes(searchFilter.toLowerCase()) ||
      doc.publisher.toLowerCase().includes(searchFilter.toLowerCase());
    if (domainFilter === 'all') return matchesSearch;
    const normalizedFilter = domainFilter.toLowerCase();
    const normalizedDocDomain = (doc.domain || '').toLowerCase();
    const accepted = DOMAIN_ALIAS_GROUPS[normalizedFilter] || [normalizedFilter];
    const matchesDomain = accepted.includes(normalizedDocDomain);
    return matchesSearch && matchesDomain;
  });

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      {/* Top Banner and System Stats */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2ece4',
          borderRadius: 8,
          padding: '24px 28px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h3 style={{ fontSize: 22, fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
              Knowledge Base & Document Search
            </h3>
            <p style={{ fontSize: 13, color: '#64748b', margin: 0, maxWidth: 760, lineHeight: 1.5 }}>
              Upload official guidelines, circulars, and surveys so AI triage and recommendations stay grounded in verified documents.
            </p>
          </div>

          {/* Quick Metrics */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '10px 16px', minWidth: 120 }}>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Documents</span>
              <span style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>{documents.length}</span>
            </div>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '10px 16px', minWidth: 120 }}>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Indexed Chunks</span>
              <span style={{ fontSize: 20, fontWeight: 700, color: '#205f49' }}>
                {documents.reduce((acc, d) => acc + (d.chunk_count || 1), 0)}
              </span>
            </div>
          </div>
        </div>

        {/* Tab Controls */}
        <div style={{ display: 'flex', gap: 8, marginTop: 20, borderTop: '1px solid #f1f5f9', paddingTop: 16, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveTab('ingest')}
            style={{
              padding: '8px 18px',
              borderRadius: 6,
              border: activeTab === 'ingest' ? '1px solid #205f49' : '1px solid #e2ece4',
              background: activeTab === 'ingest' ? '#205f49' : '#ffffff',
              color: activeTab === 'ingest' ? '#ffffff' : '#475569',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Upload Document
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('repository')}
            style={{
              padding: '8px 18px',
              borderRadius: 6,
              border: activeTab === 'repository' ? '1px solid #205f49' : '1px solid #e2ece4',
              background: activeTab === 'repository' ? '#205f49' : '#ffffff',
              color: activeTab === 'repository' ? '#ffffff' : '#475569',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Indexed Documents ({documents.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('query')}
            style={{
              padding: '8px 18px',
              borderRadius: 6,
              border: activeTab === 'query' ? '1px solid #205f49' : '1px solid #e2ece4',
              background: activeTab === 'query' ? '#205f49' : '#ffffff',
              color: activeTab === 'query' ? '#ffffff' : '#475569',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Ask Knowledge Base
          </button>
        </div>
      </div>

      {/* Tab 1: Ingestion Form */}
      {activeTab === 'ingest' && (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2ece4',
            borderRadius: 8,
            padding: '24px 28px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div>
              <h4 style={{ fontSize: 16, fontWeight: 600, color: '#0f172a', margin: '0 0 4px 0' }}>
                Ingest Institutional Source Material
              </h4>
              <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                Upload official guidelines, circulars, hydrological surveys, or policy manuals (PDF, DOCX, TXT, MD).
              </p>
            </div>

            {/* Ingestion Mode Toggle */}
            <div style={{ display: 'flex', background: '#f1f5f9', borderRadius: 6, padding: 3 }}>
              <button
                type="button"
                onClick={() => setIngestMode('file')}
                style={{
                  padding: '5px 12px',
                  borderRadius: 4,
                  border: 'none',
                  background: ingestMode === 'file' ? '#ffffff' : 'transparent',
                  color: ingestMode === 'file' ? '#0f172a' : '#64748b',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                File Upload (PDF / Docs)
              </button>
              <button
                type="button"
                onClick={() => setIngestMode('text')}
                style={{
                  padding: '5px 12px',
                  borderRadius: 4,
                  border: 'none',
                  background: ingestMode === 'text' ? '#ffffff' : 'transparent',
                  color: ingestMode === 'text' ? '#0f172a' : '#64748b',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Paste Direct Text / SOP
              </button>
            </div>
          </div>

          {/* Quick Presets */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>LOAD BENCHMARK TEMPLATE:</span>
            <button
              type="button"
              onClick={() => loadPreset('jjm')}
              style={{
                padding: '4px 10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 4,
                fontSize: 11,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              JJM Borewell Pump Protection SOP
            </button>
            <button
              type="button"
              onClick={() => loadPreset('mgnrega')}
              style={{
                padding: '4px 10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 4,
                fontSize: 11,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              MGNREGA Check-Dam Desilting Guidelines
            </button>
            <button
              type="button"
              onClick={() => loadPreset('feeder')}
              style={{
                padding: '4px 10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 4,
                fontSize: 11,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              Feeder Voltage Maintenance Code
            </button>
          </div>

          <form onSubmit={handleIngest} style={{ display: 'grid', gap: 16 }}>
            {/* Drag & Drop Zone */}
            {ingestMode === 'file' ? (
              <div
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  border: '2px dashed #cbd5e1',
                  borderRadius: 8,
                  padding: '36px 20px',
                  textAlign: 'center',
                  background: fileToUpload ? '#f0fdf4' : '#f8fafc',
                  cursor: 'pointer',
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md,text/plain,application/pdf"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
                {fileToUpload ? (
                  <div>
                    <strong style={{ fontSize: 14, color: '#166534', display: 'block', marginBottom: 4 }}>
                      Selected: {fileToUpload.name}
                    </strong>
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      Size: {(fileToUpload.size / 1024).toFixed(1)} KB · Type: {fileToUpload.type || 'Document'} (Click to change)
                    </span>
                  </div>
                ) : (
                  <div>
                    <strong style={{ fontSize: 14, color: '#0f172a', display: 'block', marginBottom: 4 }}>
                      Drag and drop PDF, DOCX, Markdown, or TXT file here
                    </strong>
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      Supports technical circulars, hydrogeological reports, and scheme manuals up to 15MB.
                    </span>
                  </div>
                )}
              </div>
            ) : null}

            {/* Document Metadata Fields */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  DOCUMENT TITLE *
                </label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. CGWB Guidelines for Aquifer Recharge"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: '1px solid #cbd5e1',
                    borderRadius: 6,
                    fontSize: 13,
                    color: '#0f172a',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  SOURCE IDENTIFIER / ORDER NO.
                </label>
                <input
                  type="text"
                  value={docSource}
                  onChange={(e) => setDocSource(e.target.value)}
                  placeholder="e.g. CGWB-TECH-CIRC-2024-41"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: '1px solid #cbd5e1',
                    borderRadius: 6,
                    fontSize: 13,
                    color: '#0f172a',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  PUBLISHING AUTHORITY
                </label>
                <input
                  type="text"
                  value={docPublisher}
                  onChange={(e) => setDocPublisher(e.target.value)}
                  placeholder="e.g. Ministry of Jal Shakti"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: '1px solid #cbd5e1',
                    borderRadius: 6,
                    fontSize: 13,
                    color: '#0f172a',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  CIVIC DOMAIN
                </label>
                <select
                  value={docDomain}
                  onChange={(e) => setDocDomain(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: '1px solid #cbd5e1',
                    borderRadius: 6,
                    fontSize: 13,
                    color: '#0f172a',
                    outline: 'none',
                    background: '#ffffff',
                    boxSizing: 'border-box',
                  }}
                >
                  <option value="water">Drinking Water & Aquifers (JJM)</option>
                  <option value="energy">Rural Electrification & Feeders</option>
                  <option value="irrigation">Irrigation Canals & Weirs</option>
                  <option value="roads">Rural Roads & Culverts (PMGSY)</option>
                  <option value="health">Public Health & Sanitation</option>
                  <option value="schemes">Government Scheme Guidelines</option>
                </select>
              </div>
            </div>

            {/* Direct Text Input (if mode is text) */}
            {ingestMode === 'text' && (
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  DOCUMENT TEXT / STANDARD OPERATING PROCEDURE *
                </label>
                <textarea
                  rows={8}
                  required
                  value={docText}
                  onChange={(e) => setDocText(e.target.value)}
                  placeholder="Paste official circular or technical guidelines here. Use markdown headings (## Section) to organize chunks..."
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    border: '1px solid #cbd5e1',
                    borderRadius: 6,
                    fontSize: 13,
                    color: '#0f172a',
                    outline: 'none',
                    fontFamily: 'var(--font-mono)',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            )}

            {/* Ingestion Submit Button */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <button
                type="submit"
                disabled={isIngesting}
                style={{
                  padding: '9px 24px',
                  background: isIngesting ? '#94a3b8' : '#205f49',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 6,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: isIngesting ? 'not-allowed' : 'pointer',
                }}
              >
                {isIngesting ? 'Indexing Document...' : 'Upload & Index Document'}
              </button>
            </div>
          </form>

          {/* Feedback Receipt */}
          {ingestResult && (
            <div
              style={{
                marginTop: 20,
                padding: '14px 18px',
                borderRadius: 6,
                background: ingestResult.success ? '#f0fdf4' : '#fef2f2',
                border: ingestResult.success ? '1px solid #bbf7d0' : '1px solid #fecaca',
                color: ingestResult.success ? '#166534' : '#991b1b',
                fontSize: 13,
              }}
            >
              <strong>{ingestResult.success ? 'Ingestion Complete: ' : 'Error: '}</strong>
              {ingestResult.message}
              {ingestResult.details && (
                <div style={{ marginTop: 6, fontSize: 11, opacity: 0.9 }}>
                  Document ID: {ingestResult.details.document_id} · Chunks: {ingestResult.details.chunk_count} · SHA-256: {ingestResult.details.checksum?.slice(0, 16)}...
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Indexed Documents Repository */}
      {activeTab === 'repository' && (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2ece4',
            borderRadius: 8,
            padding: '24px 28px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h4 style={{ fontSize: 16, fontWeight: 600, color: '#0f172a', margin: '0 0 4px 0' }}>
                Indexed Institutional Documents
              </h4>
              <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                {filteredDocs.length} of {documents.length} verified documents in Qdrant vector collection `rural_knowledge_v1`.
              </p>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                placeholder="Search title, source, publisher..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                style={{
                  padding: '6px 12px',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  fontSize: 12,
                  outline: 'none',
                }}
              />
              <select
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                style={{
                  padding: '6px 10px',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  fontSize: 12,
                  background: '#ffffff',
                }}
              >
                <option value="all">All Domains</option>
                <option value="water">Water</option>
                <option value="energy">Energy</option>
                <option value="irrigation">Irrigation</option>
                <option value="health">Health</option>
                <option value="schemes">Schemes</option>
              </select>
            </div>
          </div>

          {isLoadingDocs ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
              Loading indexed knowledge documents...
            </div>
          ) : filteredDocs.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#64748b', fontSize: 13, border: '1px dashed #cbd5e1', borderRadius: 6 }}>
              No indexed documents matching your filter criteria.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '10px 12px', fontWeight: 600 }}>DOCUMENT TITLE</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600 }}>SOURCE / ORDER</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600 }}>DOMAIN</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600 }}>PUBLISHER</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600 }}>CHUNKS</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600 }}>CHECKSUM (SHA-256)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDocs.map((doc) => (
                    <tr key={doc.document_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 600, color: '#0f172a' }}>
                        {doc.title}
                      </td>
                      <td style={{ padding: '10px 12px', color: '#64748b', fontFamily: 'var(--font-mono)' }}>
                        {doc.source}
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            background: doc.domain === 'water' ? '#eff6ff' : '#f0fdf4',
                            color: doc.domain === 'water' ? '#1d4ed8' : '#15803d',
                            padding: '2px 8px',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 600,
                            textTransform: 'uppercase',
                          }}
                        >
                          {doc.domain}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', color: '#475569' }}>
                        {doc.publisher}
                      </td>
                      <td style={{ padding: '10px 12px', fontWeight: 600, color: '#0f172a' }}>
                        {doc.chunk_count || 1}
                      </td>
                      <td style={{ padding: '10px 12px', color: '#94a3b8', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                        {doc.checksum ? doc.checksum.slice(0, 14) + '...' : 'Recorded'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Differential RAG Query Console */}
      {activeTab === 'query' && (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2ece4',
            borderRadius: 8,
            padding: '24px 28px',
          }}
        >
          <div style={{ marginBottom: 18 }}>
            <h4 style={{ fontSize: 16, fontWeight: 600, color: '#0f172a', margin: '0 0 4px 0' }}>
              Search & Ask Questions
            </h4>
            <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
              Ask questions across your indexed documents. Answers are grounded in matching excerpts with citations.
            </p>
          </div>

          {/* Quick Query Starters */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>SAMPLE QUERIES:</span>
            {[
              {
                label: 'DOC-JJM-001: Leaks vs Air-Lock & Fluoride',
                domain: 'water',
                query: 'How do you differentiate physical pipeline leaks from air-lock and what is the BIS fluoride limit?',
              },
              {
                label: 'DOC-HEALTH-001: PHC Stockouts & Cold-Chain',
                domain: 'health',
                query: 'How do you diagnose PHC essential drug stockouts vs ILR cold-chain failure above 8°C for oxytocin?',
              },
              {
                label: 'DOC-ENERGY-001: Solar F01/F02 & MGNREGA ERR',
                domain: 'energy',
                query: 'What are solar microgrid inverter fault codes F01 F02 and MGNREGA wage delay ERR-01 through ERR-04?',
              },
            ].map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setDomainFilter(sample.domain);
                  setQueryString(sample.query);
                }}
                style={{
                  padding: '4px 10px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 4,
                  fontSize: 11,
                  color: '#334155',
                  cursor: 'pointer',
                }}
              >
                {sample.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleRunQuery} style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
            <select
              aria-label="Query domain filter"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
              style={{
                padding: '10px 12px',
                border: '1px solid #cbd5e1',
                borderRadius: 6,
                fontSize: 13,
                background: '#ffffff',
              }}
            >
              <option value="all">All Domains</option>
              <option value="water">Water &amp; Sanitation</option>
              <option value="health">Rural Healthcare</option>
              <option value="energy">Energy &amp; Livelihood</option>
              <option value="irrigation">Irrigation</option>
              <option value="schemes">Schemes</option>
            </select>
            <input
              type="text"
              value={queryString}
              onChange={(e) => setQueryString(e.target.value)}
              placeholder="Ask an institutional or technical question..."
              style={{
                flex: 1,
                minWidth: 240,
                padding: '10px 14px',
                border: '1px solid #cbd5e1',
                borderRadius: 6,
                fontSize: 13,
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={isQuerying}
              style={{
                padding: '10px 20px',
                background: isQuerying ? '#94a3b8' : '#1c3829',
                color: '#ffffff',
                border: 'none',
                borderRadius: 6,
                fontSize: 13,
                fontWeight: 600,
                cursor: isQuerying ? 'not-allowed' : 'pointer',
              }}
            >
              {isQuerying ? 'Retrieving & Verifying...' : 'Run RAG Query'}
            </button>
          </form>

          {queryError && (
            <div
              role="alert"
              style={{
                marginBottom: 16,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                padding: '12px 16px',
                borderRadius: 6,
                fontSize: 13,
              }}
            >
              {queryError}
            </div>
          )}

          {/* Query Results */}
          {queryResult && (
            <div style={{ display: 'grid', gap: 16 }}>
              {/* Answer Box */}
              <div
                style={{
                  background: queryResult.support_status === 'SUPPORTED' ? '#f0fdf4' : '#fef2f2',
                  border: queryResult.support_status === 'SUPPORTED' ? '1px solid #bbf7d0' : '1px solid #fecaca',
                  borderRadius: 8,
                  padding: '18px 20px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        background: queryResult.support_status === 'SUPPORTED' ? '#166534' : '#991b1b',
                        color: '#ffffff',
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 4,
                      }}
                    >
                      {queryResult.support_status}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>
                      Latency: {queryResult.retrieval_latency_ms}ms retrieval · {queryResult.inference_latency_ms}ms inference
                    </span>
                  </div>
                  {queryResult.negative_constraints_enforced && (
                    <span style={{ fontSize: 11, color: '#166534', fontWeight: 600 }}>
                      Negative Constraints Guardrail Active
                    </span>
                  )}
                </div>

                <p style={{ fontSize: 14, color: '#0f172a', lineHeight: 1.6, margin: 0 }}>
                  {queryResult.answer}
                </p>
              </div>

              {/* Citations Grid */}
              {queryResult.citations && queryResult.citations.length > 0 && (
                <div>
                  <h5 style={{ fontSize: 13, fontWeight: 600, color: '#0f172a', margin: '0 0 10px 0' }}>
                    Retrieved Grounding Citations ({queryResult.citations.length})
                  </h5>
                  <div style={{ display: 'grid', gap: 10 }}>
                    {queryResult.citations.map((c, idx) => (
                      <div
                        key={c.chunk_id || idx}
                        style={{
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: 6,
                          padding: '12px 16px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#0f172a' }}>
                            [{idx + 1}] {c.title} — {c.section}
                          </span>
                          <span style={{ fontSize: 11, background: '#e2ece4', color: '#166534', padding: '1px 6px', borderRadius: 4, fontWeight: 600 }}>
                            Match Score: {Math.round(c.score * 100)}%
                          </span>
                        </div>
                        <p style={{ fontSize: 12, color: '#475569', margin: 0, lineHeight: 1.4, fontFamily: 'var(--font-mono)' }}>
                          "{c.excerpt}"
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
