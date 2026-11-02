# GramDrishti: Master Project Strategy, System Architecture & Design Specification

> **Document Version:** 1.0.0  
> **Date:** November 2026  
> **Status:** Strategic Blueprint & Architecture Roadmap  
> **Aesthetic Philosophy:** Notion-grade minimalism, clean lines, high-contrast typography, zero gradients, zero emojis.

---

## 1. Executive Summary & Core Mission

**GramDrishti** is an AI-powered rural root-cause intelligence and public grievance platform designed for Indian civic administration. 

Existing public grievance mechanisms (such as generic government ticketing systems) fail rural communities because they treat complaints as isolated, disconnected tickets. A villager reports a broken tap; a technician replaces a washer. Two days later, another villager 500 meters away reports a burnt motor; an electrician rewinds the coil. Neither worker realizes that both failures stem from a falling regional water table.

GramDrishti shifts rural governance from **reactive symptom patching** to **systemic root-cause resolution** by:
1. Providing a frictionless, **universal geolocated citizen intake** (no login required, mobile-friendly, multilingual).
2. Implementing a **Spatial & Causal Complaint Clustering Engine** that automatically links nearby grievances across time and geography.
3. Diagnosing root problems through **sovereign, local multimodal AI** grounded in 107+ Indian national rural development schemes (Jal Jeevan Mission, MGNREGA, PMGSY, etc.).
4. Delivering a clean, calm, **Notion-grade institutional interface** free of developer jargon, tacky gradients, and cartoon emojis.

---

## 2. User Roles & Experiences

Instead of exposing internal technical mechanics to all users, GramDrishti defines four clearly delineated roles:

### 2.1 The Citizen (Public / Villager)
- **Mental Model:** *"My tap is throwing brown water / my crop has blight / my road is flooded. Fix it."*
- **Access Level:** Zero authentication needed. Accessible via QR code at the Gram Panchayat office or via mobile browser / PWA.
- **Key Actions:**
  - Auto-captures phone GPS location (with manual Village/Ward override).
  - Selects broad civic category (Water & Sanitation, Agriculture, Power & Feeders, Roads & Drainage).
  - Attaches inspection photograph and/or records a vernacular audio voice note.
  - Submits and receives a clean tracking reference code via SMS / on-screen card.
- **What is Hidden:** All internal AI parameters, vector scores, RBAC capabilities, and administrative workflows.

### 2.2 The Field Worker (Gram Sevak / Junior Engineer / ASHA Worker)
- **Mental Model:** *"What issues are within walking/driving distance of where I am standing right now?"*
- **Access Level:** Authenticated field login with offline PWA synchronization.
- **Key Features:**
  - **Nearby Issue Radar:** Uses the worker's live GPS to display all open grievances within their immediate walking vicinity (50m–250m radius).
  - **Batch Inspection:** Allows resolving multiple related issues in a single field visit.
  - **Evidence Capture:** Takes geotagged before-and-after photos to verify ground truth.

### 2.3 The Block Development Officer (BDO) / District Collector
- **Mental Model:** *"Where are the systemic failures in my block, and which government program funds the real solution?"*
- **Access Level:** Executive administrative workspace.
- **Key Features:**
  - **Cluster Incident Dashboard:** Aggregated views of interrelated complaints.
  - **AI Diagnostic Dossier:** Explains the physical root cause linking the complaints (e.g., aquifer depletion, phase drop on feeder line).
  - **Policy & Budget Mapping:** Recommends exact scheme codes (e.g., JJM Aquifer Recharge, MGNREGA check-dam construction).

### 2.4 The Platform Auditor / Governance Officer
- **Mental Model:** *"Are AI recommendations compliant with official policy manuals, and is every human approval auditable?"*
- **Access Level:** Privileged compliance dashboard.
- **Key Features:**
  - Cryptographic verification of model inferences and retrieval citations.
  - Complete prompt/response provenance logs.
  - *Note:* Technical traces and raw RBAC matrices are kept strictly inside this governance portal and out of daily operational dashboards.

---

## 3. The Core Innovation: Spatial & Causal Complaint Clustering

### 3.1 The Problem of Fragmented Rural Reporting
In rural India, a single Gram Sevak or Junior Engineer oversees 5 to 15 villages and hamlets. They cannot survey every street simultaneously. Field workers only learn of issues from whoever approaches them in person. This creates massive blind spots:
- Marginalized hamlets remain unvisited.
- Symptoms are treated in isolation.
- Public funds are wasted on repetitive, ineffective repairs.

### 3.2 How Spatial & Causal Clustering Works

```
[ New Citizen Complaint: Muddy Water & Air Cavitation ]
                 │
                 ▼
┌─────────────────────────────────────────────────────────────┐
│             SPATIAL & TEMPORAL CLUSTERING ENGINE            │
│  - Radius: 1.5 km                                           │
│  - Time Window: 7 Days                                      │
│  - Domain: Drinking Water Infrastructure                    │
└─────────────────────────────────────────────────────────────┘
                 │
                 ├── + 400m away · Tap pressure low (2 days ago)
                 ├── + 850m away · Burnt pump motor (4 days ago)
                 └── + 1.2km away · Silt in irrigation well (Yesterday)
                 │
                 ▼
┌─────────────────────────────────────────────────────────────┐
│                 AI ROOT CAUSE DIAGNOSTIC                    │
│  "4 concurrent reports across 1.2km indicate local shallow  │
│   aquifer depletion (water table dropped below 420ft).      │
│   NOT an isolated pump seal failure."                       │
└─────────────────────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────┐
│              ADMINISTRATIVE POLICY RESOLUTION               │
│  Recommend: Ground-water recharge check-dam under           │
│             Jal Jeevan Mission (JJM) / MGNREGA              │
│  Budget Code: JJM-AQUIFER-RECHARGE-2026                     │
└─────────────────────────────────────────────────────────────┘
```

### 3.3 Multi-Domain Cross-Correlation
The clustering engine does not just link identical complaints; it detects **indirect cross-domain connections**:
- **Health + Water:** Multiple acute gastroenteritis reports at a Primary Health Centre correlated with an overflowing drainage canal 600m upstream from the village drinking well.
- **Power + Agriculture:** Five farmer borewell motor failures correlated with a flickering transformer on Feeder Line 3, identifying low phase voltage rather than defective motors.

---

## 4. Retiring the "Select Survey" Bottleneck: Universal Geocoded Intake

### 4.1 Why the Old Survey Paradigm Failed
The legacy system forced users to choose from an arbitrary list of survey forms:
- `ROADS ARE FULLY DRAINED`
- `Village Water Reliability Survey`
- `Qwen Acceptance Survey 1786174731` (Developer test remnant)
- `Runtime Recovery Survey 5a9c411f` (Developer test remnant)
- `Page 1 of NaN`

This was an artifact of academic questionnaire software. Citizens do not "take a survey" when their tap is broken; they file a real-time grievance.

### 4.2 The Universal Intake Standard
We replace all disjointed survey templates with **one common, standardized intake**:
1. **Precise Geolocation:** Automatically stamped via browser GPS coordinates `(Latitude, Longitude)` with village and ward fallback.
2. **Standardized Categorization:** Water, Agriculture, Power, Roads, Sanitation, Health.
3. **Multimodal Evidence:** High-resolution photo upload + vernacular audio note or text description.
4. **Instant Tracking:** Generates a persistent grievance reference without requiring prior registration.

---

## 5. UI/UX Architecture: Notion-Grade Minimalist Design

### 5.1 Design Tenets
- **Strictly No Gradients:** No glossy gradients or rainbow color transitions.
- **Strictly No Emojis & Cartoon Symbols:** No generic emojis (💧, 🚨, ⚠️, 🛠️).
- **Hairline Precision Borders:** $1\text{px}$ crisp borders (`#e2ece4`) providing clean structural definition.
- **Generous Whitespace & Calm Flat Surfaces:** Off-white backgrounds and soft sage cards for high legibility in direct sunlight.
- **Typography First:** High-contrast, clean sans-serif typography with clear typographic hierarchy.

### 5.2 Color Palette Tokens

| Semantic Token | Hex Code | Purpose / Usage |
| :--- | :--- | :--- |
| **Primary Brand Slate** | `#1c3829` | Deep institutional forest slate for headers and primary action buttons. |
| **Card Surface Neutral** | `#ffffff` | Pure crisp white for primary content surfaces. |
| **Background Tint** | `#f8faf8` | Subtle, muted off-white/sage background. |
| **Subtle Card Wash** | `#f2f6f3` | Secondary metadata boxes and hover states. |
| **Border Line** | `#e2ece4` | Clean $1\text{px}$ architectural divider rules. |
| **Text Primary** | `#122017` | High-contrast deep slate for maximum readability. |
| **Text Muted** | `#526658` | Secondary labels, timestamps, and metadata tags. |
| **Urgent Indicator** | `#7d2222` | Restrained iron crimson for critical cluster alerts (`#fdf2f2` wash). |
| **Attention Indicator** | `#8d4b1a` | Muted terracotta for pending inspections (`#fcf5ee` wash). |
| **Stable Indicator** | `#184b2c` | Deep pine for resolved actions (`#edf6f0` wash). |

### 5.3 Geometric & Text-Based Visual Markers
To replace emojis and graphic icons, the UI uses **structural typographic elements**:
- **Data Pills:** `[ 1.4 KM RADIUS ]`, `[ 4 LINKED REPORTS ]`, `[ HIGH CONFIDENCE ]`
- **Geometric Dot Pins:** Minimal $6\text{px}$ solid circular nodes in semantic status colors.
- **Indented Connector Trees:** Clean CSS hairline branch rules showing hierarchy between parent incidents and linked child reports.
- **Concentric SVG Radar Rings:** Mathematical 50m, 100m, 250m faint circles for geographic orientation instead of bloated third-party map tiles.

---

## 6. End-to-End System Architecture

```mermaid
graph TD
    subgraph ClientLayer["Frontend: Next.js 14 PWA (Port 3000)"]
        UI_Citizen["Universal Citizen Public Intake (/report)"]
        UI_Field["Field Worker Dashboard & Nearby Radar (/app)"]
        UI_Admin["Cluster Intelligence & Root Cause Dossier"]
        I18N["Zero-Refresh Vernacular Engine (HI, TE, MR, EN)"]
    end

    subgraph CoreBackend["Core Backend: Spring Boot 3 (Port 8080)"]
        AuthService["Authentication & RBAC (89 Privileges)"]
        GeoService["PostGIS Geolocation & Radius Query Engine"]
        ClusterEngine["Spatial-Temporal Complaint Linkage Service"]
        AuditService["Immutable Civic Decision & Audit Ledger"]
    end

    subgraph AIRAGService["AI & Knowledge Layer: FastAPI (Port 8102)"]
        Qdrant["Qdrant Vector DB (107 Indian Policy Documents)"]
        VisionModel["Moondream 1.8B / Vision LLM (Local Inspection)"]
        ReasonerModel["GramDrishti-Sovereign 0.5B / Qwen (Root Cause)"]
    end

    subgraph DataStore["Data Storage Layer"]
        Postgres["PostgreSQL + PostGIS (Port 5432)"]
    end

    UI_Citizen -->|Anonymous HTTPS| CoreBackend
    UI_Field -->|JWT Token / PWA Offline Cache| CoreBackend
    UI_Admin -->|RBAC Admin Session| CoreBackend
    CoreBackend -->|Spatial Queries & Grievances| Postgres
    CoreBackend -->|Contextual Evidence Request| AIRAGService
    AIRAGService --> Qdrant
    AIRAGService --> VisionModel
    AIRAGService --> ReasonerModel
```

### 6.1 Technical Highlights
- **Zero-Refresh Vernacular Localization:** Custom React Context and dictionary walker that dynamically updates every label, tab, button, and dynamic string without triggering page reloads.
- **Sovereign Local Inference:** Runs entirely on local edge/server hardware using Ollama (`gramdrishti-sovereign:0.5b` and `moondream:1.8b`) with zero dependency on proprietary external cloud APIs.
- **Authoritative RAG:** 107 Indian policy documents indexed in Qdrant (`rural_knowledge_v1`) to prevent hallucinations and ensure all recommended actions cite valid government schemes.
- **Dockerized Container Mesh:** Fully orchestrated via Docker Compose (`web-portal`, `core-backend`, `rag-service`, `qdrant`, `ollama`, `mailpit`, `postgres`).

---

## 7. Implementation Roadmap & Guardrails

1. **Phase 1: Universal Geocoded Citizen Intake (`/report`)**
   - Clean, lightweight form with auto-GPS capture.
   - Category selection, photo upload, vernacular voice/text note.
   - Notion-grade typography and palette (zero emojis, zero gradients).

2. **Phase 2: Spatial & Temporal Clustering Backend Engine**
   - Haversine / PostGIS radius queries linking complaints within $1.5\text{km}$ and 7 days.
   - Grouping related complaints into a unified "Incident Cluster" record.

3. **Phase 3: Officer Cluster Dossier & Field Radar**
   - Replaces the cluttered developer trace with clean diagnostic cards: *Observed Ground Truth*, *Linked Evidence Network*, *Root Cause & Scheme Recommendation*.
   - Hides technical pipeline internals (`GRANTED CAPABILITIES`, vector cosine numbers) behind an optional auditor view.

4. **Phase 4: Field Verification & Deployment**
   - Zero-breakage regression testing (all unit test suites maintained).
   - Notion documentation sync.

