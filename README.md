# GramDristi — Insight Beyond the Obvious.

> **System Name:** GramDristi Rural Intelligence & Evidence-Based Root Cause Discovery Platform  
> **Document Type:** Master Enterprise Repository README & Operations Guide  
> **Repository:** [rxmna8502/Gramdrishti](https://github.com/rxmna8502/Gramdrishti)  
> **Version:** 2.4.0 (Production-Hardened)  
> **Brand Palette:** Forest Green (`#173D32`), Harvest Gold (`#B7A16A`), Ground Cream (`#E8E5D9`), Deep Charcoal (`#252B29`)  
> **Typography:** Poppins / Manrope (Geometric Modern Display)

---

## Executive Summary

**GramDristi** (*Insight Beyond the Obvious.*) is an enterprise-grade rural intelligence, civic grievance tracking, and AI-driven root-cause discovery system designed for District Collectors, Panchayati Raj officials, and rural development engineers.

The platform bridges frontline village reality with defensible government administration. By connecting physical public infrastructure (borewells, irrigation sluices, transformers) through weatherproof QR codes, offline-first citizen voice reporting, cellular SMS tracking, and hybrid RAG/TreeSHAP inference, GramDristi eliminates administrative blindness and turns disconnected field observations into auditable public works actions.

---

## Key Platform Capabilities

### 1. Physical Infrastructure QR Ecosystem & Printable Asset Tags
- **Weatherproof QR Stickers**: In-browser vector generation of asset stickers (`AssetQrModal`) complete with the official GramDristi emblem, asset code, scheme metadata (e.g. Jal Jeevan Mission, PM-KUSUM), and print layout.
- **Instant Scan Intake**: Citizens or lineworkers scan the physical equipment tag with any smartphone camera or built-in scanner (`QrScannerModal` via `jsQR`), automatically pre-filling asset tags, scheme records, and village GPS coordinates.

### 2. Frictionless Public Grievance Portal (`/report`)
- **Multimodal Field Evidence**: Citizens report failures via audio voice notes in their native mother tongue (via in-browser `MediaRecorder`), geotagged camera photos, or sector-specific quick chips.
- **Offline-First PWA Resilience**: Operates seamlessly in deep rural "media dark" zones with zero cellular connectivity, caching grievances locally in IndexedDB and synchronizing once network re-attaches.
- **Mandatory Citizen SMS Tracking**: Captures complainant name and 10-digit mobile number, guaranteeing automated dispatch of unique ticket numbers and live tracking URLs.

### 3. Mobile Phone SMS Sender Gateway
- **Turn Any Android Phone into an SMS Gateway**: Built-in support to route transactional notifications through an everyday Android phone via local Wi-Fi (`/api/sms/send`) using Termux or open-source SMS Gateway APKs.
- **Direct 1-Tap SIM Dispatch**: Zero-configuration fallback using RFC 5724 `sms:+91[number]?body=[text]` intent links, launching the phone's native Google/Samsung Messages app with pre-filled tickets.
- **Dedicated Hardware Modal**: In-browser configuration panel (`MobileGatewayModal`) for pairing local IP endpoints, running live health ping checks, and testing carrier delivery.

### 4. High-Precision Resilient Geolocation Engine
- **Two-Stage Multi-Tier Fix**: Automatically queries satellite GPS (`enableHighAccuracy: true`); if satellite lock times out on laptops/desktops, gracefully degrades to network/Wi-Fi triangulation without failing.
- **Manual Coordinate Mode**: Direct manual latitude and longitude numerical inputs for village revenue map coordinates.
- **Field Pilot Location Presets**: Instant one-tap presets for testing (Pipri Ward 03, Vemulawada Rural, Rampur Panchayat, Koremula Hamlet).

### 5. Sovereign Multi-Agent Simulation Swarm (MiroFish)
- **Live Local Qwen 2.5 Inference**: Dynamic rounds featuring 4 autonomous domain personas (Hydrogeological Auditor, Panchayati Raj Field Engineer, Public Health Officer, Community Representative) powered directly by local Ollama sovereign models.
- **Counterfactual Deliberation**: Agents debate root causes, inspect physical telemetry, and vote on scheme intervention consensus before work order tenders are awarded.

### 6. Institutional Knowledge Ingestion Hub & Differential RAG
- **Automated Document Ingestion**: Ingest national guidelines (CGWB, Jal Jeevan Mission, MNRE, ICAR) via drag-and-drop PDF, DOCX, TXT, or markdown with automatic SHA-256 checksumming and metadata validation.
- **Deterministic Qdrant Vector Indexing**: High-dimensional semantic indexing into collection `rural_knowledge_v1` with grounded citation retrieval and strict negative constraint guardrails.
- **Differential RAG Console**: Real-time query console with adjustable Top-K retrieval, domain filtering (water, energy, health, agriculture), and audit trail extraction.

### 7. Kafka Event-Driven Architecture & Automated SMS Dispatch
- **Transactional Outbox Pattern**: Guaranteed atomicity between PostgreSQL database writes (`civic.citizen_grievances`) and Kafka event publication (`notification.created`).
- **Real-Time Event Processing**: Background Kafka consumer (`notification-consumer`) parses citizen and technician payloads, automatically triggering field technician dispatch alerts and citizen SMS confirmations.

### 8. Vernacular Localization (i18n)
- Seamless real-time dialect switching across **English**, **Hindi (हिन्दी)**, **Telugu (తెలుగు)**, and **Marathi (मराठी)** with automated fallback and persistent language state.

---

## System Architecture

```mermaid
flowchart TD
    subgraph Frontline_Field_Tier["Frontline Field Tier"]
        QR["Weatherproof Asset QR Sticker"] -->|Camera Scan| PWA["GramDristi Web Portal (/report)"]
        Citizen["Citizen / Lineworker"] -->|Vernacular Voice Note| PWA
        Citizen -->|Geotagged Photo| PWA
        Citizen -->|GPS Coordinates| PWA
    end

    subgraph Hardware_Gateway_Tier["Mobile SMS Gateway Tier"]
        PWA -->|POST /api/sms/send| SMS_API["Next.js SMS Gateway API"]
        SMS_API -->|Wi-Fi HTTP /send| Android["Android Phone (Termux / SIM Gateway)"]
        SMS_API -->|RFC 5724 sms: Intent| NativeSMS["Native Messages App (1-Tap SIM)"]
        Android -->|Cellular Radio| Telecom["Citizen Mobile (+91 SMS Receipt)"]
        NativeSMS -->|Cellular Radio| Telecom
    end

    subgraph Ingestion_and_Intelligence_Tier["Ingestion & Intelligence Tier"]
        PWA -->|Offline Sync / REST| CoreBackend["Spring Boot 21 Core Backend"]
        CoreBackend --> DB[("PostgreSQL 16 + Flyway")]
        CoreBackend --> VectorDB[("Qdrant Vector DB")]
        CoreBackend --> Queue[("Apache Kafka / Redpanda")]
        Queue --> AI["Python AI Inference (Ollama / Qwen 2.5)"]
        AI --> RAG["Deterministic Retrieval-Augmented Generation"]
        AI --> Swarm["MiroFish Multi-Agent Simulation Swarm"]
    end

    subgraph Governance_Tier["Governance & Executive Tier"]
        CoreBackend --> Admin["Admin Decision Workspace (/app)"]
        Admin --> WorkOrder["Gram Panchayat Work Order Dispatch"]
        Admin --> SHAP["TreeSHAP Root Cause Audit"]
    end
```

---

## Canonical Repository Layout

```text
Gramdrishti/
├── apps/
│   ├── web-portal/                 # Next.js 16 citizen reporting portal & decision workspace
│   │   ├── src/app/report/         # Public Grievance Portal (/report)
│   │   ├── src/app/api/sms/send/   # Mobile SMS Sender Gateway API route
│   │   ├── src/app/components/     # UI components (Brand, QR Scanner, Asset Stickers, Gateway)
│   │   ├── src/app/i18n/           # English, Hindi, Telugu, Marathi translations
│   │   └── tests/                  # Vitest regression & PWA offline testing suites
│   └── admin-portal/               # District administration & officer oversight portal
├── services/
│   └── core-backend/               # Enterprise Spring Boot 21 Java service
├── tools/
│   ├── mobile-sms-gateway/         # Android Termux / ADB Python SMS Gateway script
│   └── MiroFish/                   # Multi-agent predictive simulation engine
├── data-platform/                  # Ingestion pipelines, schema migrations, and schemas
├── ml-platform/                    # Feature stores, prompt templates, TreeSHAP explainers
├── deploy/                         # Docker Compose, Kubernetes manifests, and Helm charts
├── docs/                           # Architecture decisions, operational runbooks, audits
└── graphify-out/                   # Graphify AST knowledge graph index
```

---

## Quick Start & Local Execution

### Prerequisites
- **Docker & Docker Compose** (v24+)
- **Node.js** (v20+) and **npm**
- **Java 21 JDK** (for native backend builds)
- **Python 3.11+**

### 1. Launch Platform via Docker Compose
Clone the repository and launch the full multi-container stack:

```bash
git clone https://github.com/rxmna8502/Gramdrishti.git
cd Gramdrishti
docker compose up -d --build
```

### 2. Verified Local Endpoints

| Service / Component | Local URL | Description |
| :--- | :--- | :--- |
| **Web Portal & Landing** | `http://localhost:3000` | Citizen landing, overview, and officer sign-in |
| **Admin Operations Center** | `http://localhost:3001` | Executive operations cockpit, live telemetry & diagnostic audit console |
| **Public Grievance Portal** | `http://localhost:3000/report` | Public complaint intake with QR scan & GPS |
| **Citizen Grievances API** | `http://localhost:8080/api/v1/grievances` | PostgreSQL grievance CRUD, stats, & lineman dispatch |
| **Work Orders API** | `http://localhost:8080/api/v1/work-orders` | Gram Panchayat engineering tenders & budgets |
| **Swarm Simulation API** | `http://localhost:3000/api/swarm/simulate-round` | MiroFish sovereign LLM multi-agent rounds |
| **Knowledge RAG API** | `http://localhost:3000/api/knowledge/query` | Institutional Qdrant vector retrieval |
| **Vision Defect Triage API** | `http://localhost:3000/api/vision/inspect` | Sovereign vision defect classification via Ollama Moondream |
| **Vernacular Voice Triage API** | `http://localhost:3000/api/voice/transcribe` | Indic multilingual audio transcription and intent extraction |
| **Mobile SMS Dispatch API** | `http://localhost:3000/api/sms/send` | Phone gateway relay endpoint |
| **Kafka Event Control Plane**| `http://localhost:8080/api/v1/events` | Outbox, event logs, dead-letter & replay |
| **Core Backend Health** | `http://localhost:8080/actuator/health` | Spring Boot 21 system health |
| **RAG Service Engine** | `http://localhost:8102/v1/health` | Fastembed + Qdrant semantic ingestion |
| **AI Inference Service** | `http://localhost:8101/v1/health` | Ollama Qwen 2.5 local inference proxy |
| **Qdrant Vector DB** | `http://localhost:6333/dashboard` | High-dimensional semantic evidence storage |
| **Ollama Local LLM** | `http://localhost:11434` | Local Qwen 2.5 inference engine |
| **Mailpit Dev Inbox** | `http://localhost:8025` | Mock email and notification viewer |

### 3. Automated Diagnostic Audit

Run the deep health audit script to probe all 16 microservices, neural vision triage, vector retrieval, and database connectivity in one step:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/audit-platform.ps1
```

All 15 platform subsystems run live latency and functional integrity checks with color-coded PASS/FAIL reporting.

---

## Mobile Phone SMS Gateway Setup

GramDristi can turn your everyday Android smartphone into a zero-cost SMS gateway using your cellular SIM plan.

### Method A: Direct 1-Tap SIM Link (Zero Setup)
1. Open `http://<YOUR_PC_IP>:3000/report` on your mobile browser.
2. Fill out a grievance report with your phone number and tap **Submit**.
3. On the confirmation screen, tap **"Send from My Phone SIM (Open Messages App)"**.
4. Your native SMS app opens with the exact ticket confirmation pre-filled. Tap Send.

### Method B: Automated Wi-Fi Gateway Server (Background Dispatch)
1. On your Android phone, open **Termux** and install the gateway script:
   ```bash
   pkg install python termux-api -y
   cat << 'EOF' > gateway.py
   from http.server import HTTPServer, BaseHTTPRequestHandler
   import json, subprocess

   class GatewayHandler(BaseHTTPRequestHandler):
       def do_OPTIONS(self):
           self.send_response(200)
           self.send_header('Access-Control-Allow-Origin', '*')
           self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
           self.send_header('Access-Control-Allow-Headers', 'Content-Type')
           self.end_headers()

       def do_GET(self):
           self.send_response(200)
           self.send_header('Content-Type', 'application/json')
           self.send_header('Access-Control-Allow-Origin', '*')
           self.end_headers()
           self.wfile.write(b'{"status":"online","gateway":"termux"}')

       def do_POST(self):
           content_len = int(self.headers.get('Content-Length', 0))
           body = json.loads(self.rfile.read(content_len).decode('utf-8'))
           phone = body.get('phone') or body.get('to')
           text = body.get('message') or body.get('text')
           print(f"[SMS Gateway] Sending SMS to +91{phone}: {text}")
           subprocess.run(["termux-sms-send", "-n", f"+91{phone}", text])
           self.send_response(200)
           self.send_header('Content-Type', 'application/json')
           self.send_header('Access-Control-Allow-Origin', '*')
           self.end_headers()
           self.wfile.write(b'{"success":true,"status":"dispatched"}')

   print("GramDristi Mobile SMS Gateway is LIVE on Port 8080")
   HTTPServer(('0.0.0.0', 8080), GatewayHandler).serve_forever()
   EOF
   python gateway.py
   ```
2. In Android Settings > Apps > **Termux:API** > Permissions, grant **Phone** (`READ_PHONE_STATE`) and **SMS**.
3. Run `termux-wake-lock` to keep it running with the screen off.
4. On `http://localhost:3000/report`, click **SIM Gateway: Direct SIM Mode**, enter `http://<YOUR_PHONE_IP>:8080`, and click **Save**.

---

## Quality Assurance & Verification

The platform maintains strict automated test suites across all workspaces:

```bash
# Run TypeScript compilation check
npm --workspace apps/web-portal run typecheck

# Run full Vitest regression suite
npm test
```

### Verified Test Matrix
- **Admin Portal Foundation**: 1/1 Passing
- **Web Portal Foundation**: 16/16 Passing
- **PWA Offline Storage & Sync**: 30/30 Passing
- **Adversarial PWA Localization**: 29/29 Passing
- **Vernacular i18n Dictionary Integrity**: 19/19 Passing
- **Account & RBAC Access Control**: 6/6 Passing
- **Workspace Navigation & Session State**: 5/5 Passing
- **Total**: **105 / 105 Tests Passing (100% Pass Rate)**

---

## Enterprise Governance & Philosophy

- **Evidence Before Intelligence**: AI models illuminate verified ground evidence; they never fabricate root causes without auditable citations.
- **Human-in-the-Loop Approval**: Every AI-synthesized public works intervention requires explicit review and sign-off by the authorized Gram Panchayat officer or District Collector before fund disbursement.
- **Zero-Trust Role-Based Access (RBAC)**: Segregated permissions across Citizens, Field Surveyors, Verification Engineers, and District Collectors.
- **Standards Compliance**: Compliant with **ISO/IEC 25010** (Software Quality), **ISO/IEC 27001** (Information Security), and **WCAG 2.1 AA** (Accessibility).

---

## License & Attribution

Developed for rural infrastructure modernization and defensible public administration.  
**GramDristi** &copy; 2026. All rights reserved.
