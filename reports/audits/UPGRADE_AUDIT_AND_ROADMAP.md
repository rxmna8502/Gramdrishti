# System Upgrade Audit & Remediation Roadmap

> **Audit Framework:** `/ponytail [ULTRA]` (YAGNI Extremist: Deletion Before Addition, Minimal Working Software)  
> **Target Date:** 2026-10-05  
> **Status:** APPROVED ACTION SPECIFICATION  
> **Notion Synchronized Page:** [Rural Root Cause Discovery — Deep Research & Upgrade Roadmap (Notion)](https://app.notion.com/p/Rural-Root-Cause-Discovery-Deep-Research-Upgrade-Roadmap-Ponytail-ULTRA-3f0f99a7369a81f899d7e73e00acd1fd)

---

## 1. Executive Summary & Architecture Reality Check

The **AI Rural Root Cause Discovery System (GramDrishti)** collects rural survey records, water quality metrics, infrastructure failure reports, and citizen grievances to discover root causes and generate evidence-backed recommendations for government decision-makers.

A comprehensive architectural inspection of the codebase reveals that while the core workflow ([Identity](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/java/com/airural/platform/core/identity) -> [Survey](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/java/com/airural/platform/core/survey) -> [Evidence](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/java/com/airural/platform/core/evidence) -> [Decision](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/java/com/airural/platform/core/decision)) is functioning, the project suffers from **extreme architectural over-engineering, cosmetic microservice fragmentation, simulated implementations, and severe concurrency bottlenecks**.

```
CURRENT INFLATED TOPOLOGY (15 Containers):
[Web Portal :3000] [Admin Portal :3001]
       │                  │
       └─────────┬────────┘
                 ▼
         [Core Backend :8080] (Spring Boot - 22 Schemas, 191 JPA Entities)
        ┌────────┴──────────────────────────┐
        ▼                                   ▼
 [PostgreSQL:5432]                    [Redis:6379]
 [Kafka/Redpanda:9092]                [MinIO:9000]
 [Prometheus:9090]                    [Mailpit:8025]
        │
        ├──► [AI Inference :8101] ───► [Ollama :11434 (CPU Fallback)]
        │      (Global Thread Lock: Concurrency = 1)
        ├──► [RAG Service :8102] ───► [Qdrant :6333]
        │      (SHA-256 Token-Hash Stub + state.json)
        ├──► [Agent Orchestrator :8103] (88 LOC: Returns hardcoded mock JSON)
        ├──► [Reporting Service :8104]  (98 LOC: Emits corrupt plaintext '%PDF-1.4')
        └──► [Notification Service :8105] (93 LOC: Ephemeral in-memory list)
```

### Reality Comparison Table
| Component | Documented Enterprise Claim | Actual Codebase Reality | Ponytail [ULTRA] Diagnosis |
| :--- | :--- | :--- | :--- |
| **Backend Architecture** | "Spring Boot Modular Monolith" | Spawns **5 separate Python microservices**, **2 Next.js apps**, and **15 local Docker containers**. | **Over-engineered fragmentation.** Monolith split into single-file microservices for cosmetic architecture diagrams. |
| **Agent Orchestration** | "Multi-Agent System Orchestrator" | [agent-orchestrator/main.py](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/agent-orchestrator/src/agent_orchestrator/main.py#L71-L88) is 88 lines. It returns a static mock array of 5 steps. | **Dead weight (YAGNI).** Orchestrates zero real work; Spring backend already does sequencing. |
| **Notification Service** | "Auditable Notification Boundary" | [notification-service/main.py](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/notification-service/src/notification_service/main.py#L20-L88) is 93 lines. Stores deliveries in a Python in-memory list `DELIVERIES: list` lost on restart. | **Dead weight (YAGNI).** [core-backend](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/java/com/airural/platform/core/identity/infrastructure/SmtpEmailCodeSender.java) already has JavaMail/SMTP/Mailpit support. |
| **Reporting Service** | "High-Volume PDF/CSV Worker" | [reporting-service/main.py](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/reporting-service/src/reporting_service/main.py#L72-L84) is 98 lines. Concat strings and prepends `%PDF-1.4`. | **Corrupt stub.** Generates invalid PDF binaries. |
| **Admin Portal** | "Enterprise Administration Surface" | [apps/admin-portal/src/app/page.tsx](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/admin-portal/src/app/page.tsx#L1-L70) is 70 lines of static TSX with 6 hardcoded string cards. | **Redundant app.** Entire Next.js project, Dockerfile, build step, and port 3001 for 70 lines of static HTML. |
| **RAG Retrieval** | "Vector Semantic Search Engine" | [rag_service/main.py](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/rag-service/src/rag_service/main.py#L271-L287) uses a 96-dim SHA-256 token hashing formula and flat `state.json`. | **Zero semantic awareness.** Words with identical meanings have zero similarity. |
| **AI Inference Serving** | "High-Throughput Model Serving" | [ai_inference_service/main.py](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/ai-inference-service/src/ai_inference_service/main.py#L497-L515) wraps inference in `threading.Lock()`. | **Total serialization bottleneck.** Concurrency = 1. Concurrent requests queue to 13.4s+. |
| **Database Design** | "Enterprise Bounded Contexts" | 22 PostgreSQL Flyway schemas, 191 JPA entities, 186 repositories. | **Entity inflation.** >60% of entities (`finetuning`, `optimization`, `research_lab`) are speculative and unused. |

---

## 2. Ponytail Ultra Deletion Ledger (Kill Before Building)

> *Ponytail Rule:* Deletion over addition. Boring over clever. The fastest, most reliable code is the code that is never written. Stop at the first rung of the ladder: **Does this need to exist at all?**

```
TARGET STREAMLINED TOPOLOGY (9 Containers):
[Unified Web Portal :3000] (/app, /admin)
            │
            ▼
   [Core Backend :8080] (Spring Boot - Real PDF, Real Mail, Real Orchestration)
   ┌────────┴──────────────────────────┐
   ▼                                   ▼
 [PostgreSQL:5432]               [Redis:6379]
 [MinIO:9000]                    [Mailpit:8025]
 [Prometheus:9090]               [Kafka:9092]
   │
   ▼
 [Unified AI Service :8101] (Inference + Semantic RAG)
   │
   ├──► [Ollama :11434 (NVIDIA GPU Accelerated)]
   └──► [Qdrant :6333 (Direct Vector Storage)]
```

### ❌ Cut 1: Delete `services/agent-orchestrator` (88 LOC)
- **Why it exists:** Created to satisfy a speculative "multi-agent architecture" milestone.
- **Evidence of dead weight:**
  ```python
  # services/agent-orchestrator/src/agent_orchestrator/main.py:73-79
  steps = [
      {"agent": "Survey Agent", "action": "load_survey", "status": "ready", "target": request.survey_id},
      {"agent": "Knowledge Agent", "action": "retrieve_citations", "status": "ready"},
      {"agent": "Prediction Agent", "action": "run_inference", "status": "ready"},
      {"agent": "Recommendation Agent", "action": "rank_actions", "status": "ready"},
      {"agent": "Report Agent", "action": "generate_exports", "status": "ready"},
  ]
  ```
- **Action:** Delete `services/agent-orchestrator/`. Remove service from [docker-compose.yml](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/docker-compose.yml).
- **Gain:** Eliminates 1 Docker container, 1 Docker build, 1 virtualenv, 1 healthcheck polling loop, and port 8103.

### ❌ Cut 2: Delete `services/notification-service` (93 LOC)
- **Why it exists:** Placeholder for SMS/push notification delivery.
- **Evidence of dead weight:**
  ```python
  # services/notification-service/src/notification_service/main.py:20
  DELIVERIES: list[dict[str, Any]] = []
  ```
- **Action:** Delete `services/notification-service/`. The Java backend [core-backend](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend) already has production-capable `EmailAuthenticationService` and `SmtpEmailCodeSender` connected to Mailpit and standard SMTP.
- **Gain:** Eliminates 1 Docker container, 1 virtualenv, 1 healthcheck, and port 8105.

### ❌ Cut 3: Delete `services/reporting-service` (98 LOC)
- **Why it exists:** Meant to offload PDF rendering.
- **Evidence of failure:**
  ```python
  # services/reporting-service/src/reporting_service/main.py:75-76
  pdf_text = f"{request.title}\n\n{request.summary}\n\n{csv}"
  pdf_bytes = ("%PDF-1.4\n% Sprint 1 text report\n" + pdf_text + "\n%%EOF\n").encode()
  ```
  This emits pseudo-PDF strings that fail validation in standard PDF viewers.
- **Action:** Delete `services/reporting-service/`. Add OpenPDF (`com.github.librepdf:openpdf`) or iText to `core-backend/pom.xml` to generate compliant PDF documents in 15 lines of Java, or consolidate reporting into the AI service if visual graphs are needed.
- **Gain:** Eliminates 1 Docker container, 1 virtualenv, 1 healthcheck, and port 8104.

### ❌ Cut 4: Delete `apps/admin-portal`
- **Why it exists:** Planned admin console.
- **Evidence of dead weight:** The app contains exactly one view ([page.tsx](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/admin-portal/src/app/page.tsx)) containing 70 lines of static TSX with hardcoded cards.
- **Action:** Delete `apps/admin-portal/`. Consolidate any admin views as a route (`/admin`) inside [apps/web-portal](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal).
- **Gain:** Eliminates an entire second Next.js build, separate `node_modules` cache, Docker container, CI step, and port 3001.

### ❌ Cut 5: Freeze Speculative Database Schemas & Entities
- **Why it exists:** Premature architecture scaffolding for future research milestones.
- **Evidence of bloat:** [application.yml](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/resources/application.yml#L39) registers 22 Flyway schemas:
  `identity, audit, survey, evidence, geospatial, eventing, ai, agents, decision, reports, operations, datasets, knowledge, training, finetuning, evaluation, optimization, learning, serving, governance, model_release, research_lab`.
- **Action:** Freeze migrations and stop writing boilerplate JPA repositories for `finetuning`, `research_lab`, `optimization`, and `learning` until the core operational loop has paying users.

---

## 3. High-Priority Upgrade Register (Real Engineering Needs)

After cutting dead weight, the following 6 upgrades are required to take the platform to production reliability.

### 🚀 UPGRADE 1: Eliminate AI Inference Thread Lock & Enable Concurrency
- **File:** [ai_inference_service/main.py](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/ai-inference-service/src/ai_inference_service/main.py#L379-L380)
- **Problem:**
  ```python
  self._constrained_lock = threading.Lock()
  self._constrained_generation_lock = threading.Lock()
  ...
  with self._constrained_lock:
      with self._constrained_generation_lock:
          return self._call_ollama(...)
  ```
  Every request takes a process-wide thread lock. When 3 users analyze records concurrently, requests queue up to **13,380 ms**.
- **Remediation:**
  1. Remove `threading.Lock()` completely.
  2. Implement an asynchronous semaphore:
     ```python
     # ponytail: bounded semaphore matching Ollama concurrency limit
     self._semaphore = asyncio.Semaphore(int(os.getenv("MAX_CONCURRENT_INFERENCE", "4")))
     async with self._semaphore:
         return await self._async_call_ollama(...)
     ```
  3. Set `OLLAMA_NUM_PARALLEL=4` in container environment.
- **Expected Outcome:** Concurrent request latency drops from **13.4s to < 2.5s**.

---

### 🚀 UPGRADE 2: Replace SHA-256 Hash Stub with Real Semantic Embeddings
- **File:** [rag_service/main.py](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/rag-service/src/rag_service/main.py#L271-L287)
- **Problem:**
  ```python
  class DeterministicEmbeddingProvider:
      def embed(self, text: str) -> list[float]:
          tokens = _tokens(text)
          for token, count in tokens.items():
              digest = hashlib.sha256(f"...:{token}".encode()).digest()
              index = int.from_bytes(digest[:4], "big") % 96
  ```
  The RAG service computes SHA-256 modulo bucket hashes into 96 dimensions and writes document chunks to a flat [state.json](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/rag-service/src/rag_service/main.py#L217) file. It is completely blind to semantics: "borehole failure" and "well malfunction" have **zero similarity**.
- **Remediation:**
  1. Switch embedding provider to Ollama's native embedding endpoint using `nomic-embed-text` (768 dimensions) or Python `fastembed` (BGE-small-en).
  2. Index real dense vectors directly in Qdrant collections.
  3. Delete `JsonKnowledgeStore` (`state.json`) and rely on Qdrant as the authoritative vector index.
- **Expected Outcome:** Genuine semantic recall and citation grounding on rural agricultural queries.

---

### 🚀 UPGRADE 3: De-monolithize Web Portal Client State
- **Files:**
  - [apps/web-portal/src/app/page.tsx](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal/src/app/page.tsx) (3,756 lines)
  - [apps/web-portal/src/app/components/decision-support.tsx](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal/src/app/components/decision-support.tsx) (1,670 lines)
  - [apps/web-portal/src/app/globals.css](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal/src/app/globals.css) (65 KB)
- **Problem:** A single client component handles all state: survey CRUD, response submission, file uploads, RAG search, vision inspection, rubrics, decision trees, and account settings. Every minor state change re-evaluates 5,000+ lines of component tree.
- **Remediation:**
  1. Break the monolithic dashboard into standard Next.js App Router subroutes:
     - `/app/overview/page.tsx`
     - `/app/surveys/page.tsx`
     - `/app/evidence/page.tsx`
     - `/app/decisions/page.tsx`
     - `/app/governance/page.tsx`
  2. Use URL search params (`?surveyId=...`) for deep-linking instead of local storage workarounds.
  3. Purge redundant CSS rules in `globals.css`.
- **Expected Outcome:** Faster client re-renders, cleaner separation of concerns, and drastically reduced bundle size.

---

### 🚀 UPGRADE 4: Database Schema & Test Compatibility Hardening
- **Files:**
  - [V25__enterprise_rag_knowledge_retrieval.sql](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/resources/db/migration/V25__enterprise_rag_knowledge_retrieval.sql)
  - [PostgreSqlMigrationIntegrationTests.java](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/test/java/com/airural/platform/core/migration/PostgreSqlMigrationIntegrationTests.java)
- **Problem:**
  1. Migration `V25` calls PostgreSQL `gen_random_uuid()`, crashing H2 in-memory test profiles.
  2. Large structured payloads (trace graphs, survey JSON, hypotheses) are stored in `TEXT` columns instead of `JSONB`.
  3. Missing composite indexes on high-frequency query paths (`survey_submissions(survey_id, created_at)`).
- **Remediation:**
  1. Deprecate H2 for migration verification. Standardize all backend integration tests on Testcontainers PostgreSQL.
  2. Add migration converting `TEXT` JSON fields to `JSONB` with GIN indexing for fast querying.
  3. Add missing composite indexes for survey responses and evidence lookups.
- **Expected Outcome:** 100% reproducible integration tests and sub-millisecond query performance on nested JSON attributes.

---

### 🚀 UPGRADE 5: Local Hardware GPU Acceleration
- **File:** [docker-compose.yml](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/docker-compose.yml#L320-L329)
- **Problem:** Host hardware features an NVIDIA RTX 3050 (6GB), but Docker Compose Ollama service falls back to CPU (`library=cpu`, `cpu_avx2`). Model inference takes **4–9 seconds** per call on CPU.
- **Remediation:**
  Update `docker-compose.yml` to explicitly configure the NVIDIA runtime:
  ```yaml
  ollama:
    image: ollama/ollama:0.5.7
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: 1
              capabilities: [gpu]
    ports:
      - '11434:11434'
  ```
- **Expected Outcome:** Prompt latency drops from **4,000ms+ down to ~600ms** on RTX 3050 GPU.

---

### 🚀 UPGRADE 6: Fix Prettier Formatting CI Gate
- **Problem:** [P0_P1_CI_VALIDATION_REPORT.md](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/P0_P1_CI_VALIDATION_REPORT.md#L57) documents that GitHub Actions quality gate currently fails at `npm run format:check` because 41 files are not Prettier-clean.
- **Remediation:**
  Run formatting fix across all workspace packages:
  ```powershell
  npm run format:fix
  ```
  Add a pre-commit hook to maintain zero format drift.
- **Expected Outcome:** All CI jobs pass green on PRs and pushes to `main`.

---

## 4. Scorecard: Current vs. Target Post-Upgrade

| Architecture Dimension | Current State | Target Post-Upgrade | Operational Benefit |
| :--- | :--- | :--- | :--- |
| **Active Microservices** | 6 (Backend + 5 Python) | 2 (Backend + 1 AI Service) | **-66% operational overhead** |
| **Local Docker Containers** | 15 containers | 9 containers | **Saves ~4.5 GB RAM & 6 ports** |
| **Frontend Applications** | 2 Next.js apps | 1 Next.js app | **Single unified bundle** |
| **Inference Concurrency** | 1 (Thread lock serialized) | 4-8 parallel requests | **Latency drops from 13.4s to < 2.5s** |
| **RAG Embeddings** | 96-dim SHA-256 token hash | 768-dim `nomic-embed-text` | **Real semantic recall** |
| **Web Root File Size** | 3,756 lines (`page.tsx`) | < 300 lines per sub-route | **Clean modularity & fast load** |
| **PDF Generation** | Plaintext pseudo-PDF | Valid OpenPDF / iText binary | **Compliant document exports** |
| **CI Quality Gate** | Failing at format check | 100% Green on all checks | **Frictionless releases** |

---

## 5. Phased Execution Sequence

Stop at the shortest working diff for each phase:

```
Phase 1: Deletion of Phantom Services (Fastest Win)
  ├── 1.1: Remove agent-orchestrator, notification-service, reporting-service from docker-compose.yml
  ├── 1.2: Remove apps/admin-portal from package.json and docker-compose.yml
  └── 1.3: Run `docker compose up -d` -> Verify 9 containers start clean

Phase 2: AI Serving & Concurrency Fix
  ├── 2.1: Replace threading.Lock with asyncio.Semaphore in services/ai-inference-service/src/ai_inference_service/main.py
  ├── 2.2: Add NVIDIA device reservation to Ollama in docker-compose.yml
  └── 2.3: Benchmark with concurrent requests to confirm zero queueing

Phase 3: RAG Semantic Upgrade
  ├── 3.1: Configure Ollama nomic-embed-text in services/rag-service
  ├── 3.2: Write vectors directly to Qdrant collection
  └── 3.3: Delete state.json flat file persistence

Phase 4: Frontend De-monolithization & CI Cleanup
  ├── 4.1: Split page.tsx into /app/surveys, /app/evidence, /app/decisions routes
  ├── 4.2: Run `npm run format:fix` to clear the 41 Prettier lint errors
  └── 4.3: Push to GitHub -> Verify all 4 CI workflows pass green
```
