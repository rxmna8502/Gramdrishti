# Project: GramDrishti (AI Rural Root Cause Platform) — Production Readiness

## Architecture
- **Web Portal (`apps/web-portal`)**: Next.js 16 App Router frontend client with offline-first PWA shell, Service Worker caching, native IndexedDB persistence for survey and binary evidence queues, and typed multilingual vernacular localization (Hindi, Telugu, Marathi, English).
- **RAG Service (`services/rag-service`)**: Python FastAPI service providing hybrid retrieval (vector + keyword + metadata boost) and differential diagnostic verification over Qdrant vector database (`rural_knowledge_v1`, 96 dimensions, Cosine metric), enforcing strict negative constraints and citation verification.
- **Core Backend (`services/core-backend`)**: Spring Boot 3.3 Java 21 service managing enterprise authentication, survey definitions, evidence management, evaluation pipelines, and human quality review candidate approvals.
- **ML Platform (`ml-platform/training-pipelines`)**: PyTorch, HuggingFace, PEFT (LoRA), BitsAndBytes (4-bit NF4 QLoRA) fine-tuning pipeline automated to consume approved human evaluations and register fine-tuned models directly into local Ollama (`POST /api/create`).
- **Live Infrastructure**: Local Docker services comprising Qdrant (6333), Ollama (11434, Qwen 2.5 0.5B), PostgreSQL (5432), Redis (6379), MinIO (9000), and Notion workspace integration (`zupp_’s Space`).
- **Resilience / Expiration Strategy**: Notion subscription ends November 4, 2026. All guidelines and diagnostic knowledge are version-controlled in the repository (JSON/Markdown) and indexed in local Qdrant. Notion sync is an asynchronous, optional downstream export with non-blocking graceful fallback.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Water & Sanitation Guidelines | Institutional guidelines for JJM pipeline leaks/air-locks, fluoride/arsenic FTK testing & media exhaustion, and chlorination dosing standards | M1 | ORIGINAL_REQUEST §R1 |
| 2 | Rural Healthcare Guidelines | Guidelines for PHC essential drug stockouts, maternal anemia stratification, and IDSP waterborne disease outbreak clustering | M1 | ORIGINAL_REQUEST §R1 |
| 3 | Rural Energy & Livelihood Guidelines | Guidelines for solar microgrid inverter error codes and MGNREGA 4-stage wage delay diagnostic trees & error codes | M1 | ORIGINAL_REQUEST §R1 |
| 4 | Differential Rules & Negative Constraints | Explicit differential diagnostic rules and negative constraints preventing chemical/biological confusion and inappropriate treatments | M1 | ORIGINAL_REQUEST §R1 |
| 5 | Qdrant Differential Ingestion | Ingestion of all multi-domain guidelines into local Qdrant collection `rural_knowledge_v1` via `rag-service` | M1 | ORIGINAL_REQUEST §R1, R5 |
| 6 | Notion Dual-Sync & Offline Fallback | Synchronization of guidelines to Notion database `3eff99a7-369a-80d0-80e1-dfbe6b8465cd` with non-blocking offline error tolerance | M1 | ORIGINAL_REQUEST §R1, Dispatch |
| 7 | PWA Manifest & Service Worker Shell | Installable manifest and Service Worker caching app shell and static assets for zero-connectivity launch | M2 | ORIGINAL_REQUEST §R2 |
| 8 | IndexedDB Client Queueing | Native browser persistence for `survey_queue`, `evidence_queue` (binary Blobs), and `cached_surveys` | M2 | ORIGINAL_REQUEST §R2 |
| 9 | Network Status Detection & UI Banner | Real-time `isOnline` detection via browser events and periodic health check with visual status banner | M2 | ORIGINAL_REQUEST §R2 |
| 10 | Background Sync Manager | Automatic and manual queue flusher with idempotency tokens (`clientSubmissionId`, `clientEvidenceId`) and deduplication | M2 | ORIGINAL_REQUEST §R2 |
| 11 | Typed Vernacular Dictionaries | Zero-dependency typed i18n dictionary system supporting English (`en`), Hindi (`hi`), Telugu (`te`), and Marathi (`mr`) | M3 | ORIGINAL_REQUEST §R3 |
| 12 | Navigation Menu Localization | Multilingual translation of primary and secondary workspace navigation links and view titles | M3 | ORIGINAL_REQUEST §R3 |
| 13 | Problem Intake Form Localization | Multilingual labels and options for problem inputs, preserving backend canonical domain keys | M3 | ORIGINAL_REQUEST §R3 |
| 14 | Root Cause & Recommendation Cards Localization | Multilingual card headers, badges, sections, and confidence metrics in decision support views | M3 | ORIGINAL_REQUEST §R3 |
| 15 | Language Preference Persistence | Reactive persistence of user language selection in `localStorage` synchronized with `<html lang="...">` | M3 | ORIGINAL_REQUEST §R3 |
| 16 | Human Evaluation Candidate Ingestion | Automated extraction and validation of approved human quality review records from PostgreSQL | M4 | ORIGINAL_REQUEST §R4 |
| 17 | Automated LoRA/QLoRA Pipeline | Scheduled/automated execution of dataset building, LoRA fine-tuning, and adapter checkpoint artifact generation | M4 | ORIGINAL_REQUEST §R4 |
| 18 | Sovereign Ollama Model Registration | Automated Modelfile generation and registration of `gramdrishti-sovereign:0.5b` via Ollama REST API (`POST /api/create`) | M4 | ORIGINAL_REQUEST §R4, R5 |
| 19 | Live Multi-Service Integration | Live connectivity validation between Web Portal, Core Backend, RAG Service, Qdrant, Ollama, and Notion fallback | M5 | ORIGINAL_REQUEST §R5 |
| 20 | Dual-Track E2E & Adversarial Testing | Verification of 100% E2E test suite (Tiers 1-4) and white-box adversarial coverage hardening (Tier 5) | M5 | System Requirement |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | M1: Multi-Domain Knowledge Base & Qdrant Ingestion | Guidelines authoring (Water, Health, Energy), differential rules, negative constraints, Qdrant ingestion, and Notion dual-sync with offline fallback | none | DONE (worker_m1: 4fb370fb-e735-4573-9219-67421037f73e, 19/19 rag tests passed, 300 Qdrant points) |
| 2 | M2: Offline-First PWA Field Data Collection | Web App Manifest, Service Worker caching, IndexedDB survey/evidence queues, and background sync manager in `apps/web-portal` | none | DONE (worker_m2: 7b3ed5ce-d948-4b20-b821-df138b8be279, 76/76 vitest passed) |
| 3 | M3: Multilingual Vernacular Localization | Typed i18n dictionaries for English, Hindi, Telugu, Marathi; localized navigation, problem forms, recommendation cards, and language persistence | none | DONE (worker_m3: fe07de6a-7a40-4ca3-9d37-ed6f065225c1, 19/19 vitest passed) |
| 4 | M4: Automated Sovereign Fine-Tuning Pipeline | Automated approved candidate export, LoRA/QLoRA training execution, and local Ollama model registration | none | DONE (worker_m4: 6388b0c6-a270-4e5e-ad39-b00c5b78ee2d, 15/15 tests passed, model live in Ollama) |
| 5 | M5: E2E Verification & Adversarial Coverage Hardening | Dual-track full test suite pass (Tiers 1-4) and Tier 5 adversarial coverage hardening across live services | M1, M2, M3, M4 | IN_PROGRESS (203/203 E2E tests passed; gate reviews and adversarial hardening underway) |

## Interface Contracts

### M1 (Knowledge Base) ↔ RAG Service & Qdrant
- **Ingestion Payload**:
  - `document_id`: Deterministic UUID/string (e.g. `DOC-JJM-001`, `DOC-HEALTH-001`, `DOC-ENERGY-001`).
  - `title`, `domain` (`water_sanitation`, `rural_healthcare`, `rural_energy_livelihood`), `source`, `source_type` (`INSTITUTIONAL_GUIDELINE`).
  - `chunks`: List of `{ chunk_id, text, metadata: { section, differential_rules, negative_constraints } }`.
- **Differential Query Endpoint**: `POST http://localhost:8102/api/v1/rag/query`
  - Input: `{"query": string, "domain": string, "filters": {"governed_only": true}}`
  - Output: `{"answer": string, "citations": [{"chunk_id": string, "score": float, "text": string}], "negative_constraints_enforced": boolean}`

### M2 (Offline PWA) ↔ Core Backend
- **Survey Submission**: `POST http://localhost:8080/api/v1/surveys/{surveyId}/submissions`
  - Header: `X-Idempotency-Key: <clientSubmissionId>`
  - Body: `{"answers": [{"questionId": string, "value": string}]}`
- **Evidence Upload**: `POST http://localhost:8080/api/v1/evidence` (multipart/form-data)
  - Fields: `file` (Blob), `clientEvidenceId` (UUID), `surveyId`, `questionId`, `title`, `organizationId`

### M3 (Localization) ↔ Web Portal State
- **Language Key**: `'en'` | `'hi'` | `'te'` | `'mr'`
- **Persistence Storage**: `localStorage.getItem('gramdrishti.language')`
- **Canonical Domain Contract**: UI displays translated domain (e.g., "जल और स्वच्छता", "నీరు మరియు పారిశుధ్యం"), but API dispatches canonical string (`'water_sanitation'`).

### M4 (Fine-Tuning Pipeline) ↔ Local Ollama Instance
- **Registration Endpoint**: `POST http://localhost:11434/api/create`
  - Body:
    ```json
    {
      "name": "gramdrishti-sovereign:0.5b",
      "modelfile": "FROM qwen2.5:0.5b\nADAPTER <adapter_path>\nPARAMETER temperature 0.1\nSYSTEM \"You are GramDrishti Sovereign AI...\""
    }
    ```
  - Response: Streamed progress ending in `{"status": "success"}`.

## Code Layout
- `config/guidelines/`: Master version-controlled institutional guidelines (JSON/Markdown).
- `scripts/ingest_differential_knowledge.py`: Qdrant ingestion and resilient Notion dual-sync runner.
- `services/rag-service/tests/test_differential_rag.py`: Unit and differential retrieval tests.
- `apps/web-portal/public/manifest.json`: PWA Web App Manifest.
- `apps/web-portal/public/sw.js`: Service Worker caching script.
- `apps/web-portal/src/app/lib/offline-storage.ts`: Native IndexedDB storage wrapper.
- `apps/web-portal/src/app/lib/sync-manager.ts`: Background sync and retry coordinator.
- `apps/web-portal/src/app/i18n/`: Multilingual dictionaries and language context.
- `apps/web-portal/tests/pwa-offline.test.ts`: Offline queue and sync tests.
- `apps/web-portal/tests/localization.test.ts`: Vernacular translation and layout tests.
- `ml-platform/training-pipelines/run_automated_finetuning_pipeline.py`: Automated training and Ollama registration runner.
- `ml-platform/training-pipelines/tests/test_automated_finetuning.py`: Fine-tuning pipeline tests.
- `tests/e2e/`: End-to-end integration test runner and fixtures.
