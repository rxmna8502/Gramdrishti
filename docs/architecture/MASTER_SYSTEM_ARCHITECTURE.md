# GramDrishti: Master System Architecture Specification
**AI-Powered Rural Root Cause Analysis, Decision Support & Governance Platform**

---

## 1. Executive Summary & Core Mission

**GramDrishti** (*Village Vision*) is an enterprise-grade, offline-first civic decision-support platform designed to transform fragmented rural field observations into defensible, evidence-backed public actions. 

Rural administration in developing regions suffers from a fundamental systemic failure: field surveyors, panchayat secretaries, and ASHA/Anganwadi workers record observations in isolation (broken borewells, fluoride contamination, crop pests, clinic stockouts). These observations rarely connect to governing guidelines, statutory schemes, or causal diagnostics. Decisions are frequently made based on ad-hoc assumptions, leading to wasted capital, unaddressed root causes, and unaccountable public spending.

GramDrishti bridges this gap by unifying:
1. **Offline-First Vernacular Field Intelligence**: Multi-lingual PWA (Progressive Web App) functioning in dead zones with zero connectivity.
2. **Governed Multimodal RAG (Retrieval-Augmented Generation)**: Grounded in 107 verified Indian institutional policies (Jal Jeevan Mission, CGWB, NHM, MNRE).
3. **Causal Reasoning & Recommendation Intelligence**: Differentiating immediate symptoms from systemic root causes and mapping them to actionable government schemes.
4. **Sovereign Local Inference**: Complete privacy and zero cloud dependency via local fine-tuned language models (`gramdrishti-sovereign:0.5b`) and vision models (`moondream:1.8b`).
5. **Auditable Civic Governance & RBAC**: Every recommendation maintains an immutable cryptographic trace back to explicit source document IDs and human sign-offs.

---

## 2. End-to-End System Architecture

```mermaid
flowchart TB
    subgraph ClientLayer["Client Layer (Browser / Mobile PWA)"]
        UI["GramDrishti Web Portal\n(Next.js 16 + Turbopack)"]
        SW["Service Worker &\nOffline Cache"]
        IDB["Client IndexedDB\n(Surveys, Evidence, Drafts)"]
        I18N["Sovereign Vernacular Engine\n(en, hi, te, mr)"]
    end

    subgraph APIGateway["Ingress & Edge"]
        PROXY["Next.js API Gateway / Proxy\n(:3000)"]
    end

    subgraph CoreBackend["Core Enterprise Backend (:8080)"]
        direction TB
        SPRING["Spring Boot 3.3.2 Monolith\n(Java 21)"]
        AUTH["Identity & RBAC\n(JWT, Email OTP, 89 Capabilities)"]
        SURVEY_SVC["Survey & Field Engine"]
        DECISION_SVC["Root Cause & Recommendation Intelligence"]
        GROUNDING_VAL["Semantic Grounding Validator"]
        DATASET_SVC["Dataset Engineering & Governance"]
    end

    subgraph RAGSubsystem["Knowledge & Retrieval Engine (:8102)"]
        RAG_API["FastAPI Knowledge Service"]
        CHUNK["Structure-Preserving Chunking\n(1200 chars / 160 overlap)"]
        SCORING["Hybrid Scorer\n(Vector + Lexical BM25 + Trust Boost)"]
        GATE["Anti-Hallucination Gate\n(min_score >= 0.15)"]
    end

    subgraph AIServing["Local AI Serving Subsystem (:8101 & :11434)"]
        AI_GATEWAY["AI Inference Service\n(FastAPI Gateway :8101)"]
        OLLAMA["Ollama LLM Runtime (:11434)"]
        LLM["gramdrishti-sovereign:0.5b\n(Qwen2.5 0.5B Fine-Tuned Q4_K_M)"]
        VLM["moondream:1.8b\n(Multimodal Vision Model)"]
    end

    subgraph DataStorage["Data & State Persistence"]
        PG[("PostgreSQL 16\n(Core DB + Flyway V1-V36)")]
        QDRANT[("Qdrant Vector DB (:6333)\n(Collection: rural_knowledge_v1)")]
        REDIS[("Redis 7 (:6379)\n(Session & Rate Limiting)")]
        MINIO[("MinIO Object Storage (:9000)\n(Photos, Audio, PDF Artifacts)")]
        KAFKA[("Redpanda / Kafka (:9092)\n(Event Streaming)")]
        MAILPIT["Mailpit (:8025 / :1025)\n(Local SMTP Delivery)"]
    end

    UI --> PROXY
    PROXY --> SPRING
    PROXY --> RAG_API
    PROXY --> AI_GATEWAY

    SPRING --> PG
    SPRING --> REDIS
    SPRING --> MINIO
    SPRING --> KAFKA
    SPRING --> RAG_API
    SPRING --> AI_GATEWAY
    SPRING --> MAILPIT

    RAG_API --> QDRANT
    RAG_API --> AI_GATEWAY

    AI_GATEWAY --> OLLAMA
    OLLAMA --> LLM
    OLLAMA --> VLM
```

---

## 3. Subsystem Specifications

### 3.1. Frontend Web Portal & PWA Architecture
- **Directory**: [`apps/web-portal/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal)
- **Framework**: Next.js 16.3.5 (Turbopack, React 19, standalone output mode).
- **Offline & PWA Infrastructure**:
  - [`public/sw.js`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal/public/sw.js): Service worker intercepting network traffic, caching application bundles, and handling background sync.
  - [`src/app/lib/offline-storage.ts`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal/src/app/lib/offline-storage.ts): IndexedDB wrapper (`rural-intelligence-offline`) storing pending survey drafts, inspection images, and synchronization queues.
  - [`src/app/lib/sync-manager.ts`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal/src/app/lib/sync-manager.ts): Reconnection listener that automatically uploads local drafts to the backend upon network recovery.
- **Sovereign Vernacular Translation Engine**:
  - [`src/app/i18n/context.tsx`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal/src/app/i18n/context.tsx): `LanguageProvider` managing reactive state across English (`en`), Hindi (`hi`), Telugu (`te`), and Marathi (`mr`).
  - [`src/app/i18n/glossary.ts`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal/src/app/i18n/glossary.ts): Complete offline bilingual vocabulary table covering government terminology, diagnostic phases, metric cards, roles, and pipeline stages.
  - **Zero-Refresh DOM Mutation Observer**: Text nodes and form inputs (`placeholder`, `title`, `aria-label`) are intercepted and translated via a DOM tree walker without page reloads.
  - **Permanent Banner Suppression**: Google Translate iframe and `skiptranslate` banner frames are permanently hidden (`display: none !important; left: -9999px !important;`) and actively detached via layout observers, keeping civic interfaces clean and sovereign.
- **Workspace Views & RBAC Enforcement**:
  - Gated navigation dynamically renders views based on the user's granted permissions:
    - **Overview / Dashboard**: Operational health, system status, pipeline activity, role badges.
    - **Field Intelligence (`Survey`)**: Survey creation, versioning, question libraries, field submission collection.
    - **Evidence & RAG**: Multi-format document upload, automated checksumming, chunk citation exploration.
    - **Live Decision Trace**: Visual decision DAG tracing observation $\rightarrow$ RAG citation $\rightarrow$ root cause $\rightarrow$ policy recommendation.
    - **Multimodal Inspection Lab**: Crop leaf and infrastructure image analysis with bounding box visual inspection.
    - **Multimodal Evaluation Lab**: Human evaluator scoring of AI outputs against rubric dimensions.
    - **Governance & Datasets**: Training corpus provenance, audit logs, fine-tuning queue.

---

### 3.2. Core Backend Service
- **Directory**: [`services/core-backend/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend)
- **Runtime**: Java 21 LTS on Spring Boot 3.3.2.
- **Identity & Access Management (IAM)**:
  - **Authentication Modes**:
    1. PBKDF2 with HMAC-SHA512 password authentication.
    2. Passwordless 6-digit Email OTP challenges ([`EmailAuthenticationController.java`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/java/com/airural/platform/core/identity/web/EmailAuthenticationController.java)) delivered via local SMTP (Mailpit).
  - **RBAC Matrix**: 89 atomic permissions partitioned across 6 civic roles:
    - `ADMINISTRATOR`: Full platform configuration, user grants, audit trails.
    - `AI_OPERATOR`: Dataset curation, fine-tuning trigger, model checkpoint review.
    - `FIELD_OFFICER`: Survey response capture, field photo upload, draft submission.
    - `PROGRAM_DIRECTOR`: Policy option review, intervention budget approval.
    - `EVALUATOR`: Human quality rubric scoring, dataset sample verification.
    - `VIEWER`: Read-only access to governed decision reports.
- **Causal Reasoning & Recommendation Pipeline**:
  - [`RootCauseIntelligenceService.java`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/java/com/airural/platform/core/decision/application/RootCauseIntelligenceService.java): Deconstructs field symptoms into candidate root causes using causal DAG traversal.
  - [`RecommendationIntelligenceService.java`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/java/com/airural/platform/core/decision/application/RecommendationIntelligenceService.java): Synthesizes policy options, balancing capital cost, implementation timeline, and village feasibility.
  - [`SemanticGroundingValidator.java`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend/src/main/java/com/airural/platform/core/decision/application/SemanticGroundingValidator.java): Mandates that every generated recommendation possesses lexical and semantic grounding against retrieved evidence; ungrounded options are blocked upstream.
- **Database Architecture**:
  - PostgreSQL 16 with 36 Flyway migrations (`V1` to `V36`).
  - Core entities: `UserEntity`, `RoleEntity`, `OrganizationEntity`, `SurveyEntity`, `SubmissionEntity`, `EvidenceAssetEntity`, `DatasetEntity`, `FineTuningJobEntity`, `EmailChallengeEntity`, `AuditLogEntity`.

---

### 3.3. RAG Retrieval & Knowledge Subsystem
- **Directory**: [`services/rag-service/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/rag-service)
- **Framework**: Python 3.11 with FastAPI and Uvicorn.
- **Knowledge Base Composition**:
  - **107 active verified government & institutional documents** indexed in Qdrant (`rural_knowledge_v1`).
  - Strict metadata attached to each document: `document_id`, `source`, `publisher`, `publication_date`, `domain`, `trust_tier`, `checksum`.
- **Hybrid Retrieval Algorithm**:
  $$\text{FinalScore}(c) = \alpha \cdot \text{CosineSim}(\vec{q}, \vec{c}) + \beta \cdot \text{BM25Lexical}(q, c) + \gamma \cdot \text{TrustBoost}(c)$$
  - Lexical overlap is mandatory: without keyword presence, random hash collisions in vector space are discarded.
- **Anti-Hallucination Evidence Gate**:
  - If $\text{FinalScore} < 0.15$ or lexical overlap is zero, the service short-circuits and returns `support_status: "INSUFFICIENT_EVIDENCE"`. The LLM is never invoked, preventing speculative fabrication.
- **Negative-Constraint Verification**:
  - All generated responses undergo regex and citation audits ensuring every cited fact references a verified `sourceId` existing in the retrieved excerpt list.

---

### 3.4. Local AI Inference & Serving Subsystem
- **Directory**: [`services/ai-inference-service/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/ai-inference-service)
- **Gateway**: FastAPI reverse proxy providing timeout controls, retries, and strict schema validation.
- **Serving Engine**: Ollama runtime serving:
  - **`gramdrishti-sovereign:0.5b`**: Custom fine-tuned GGUF model based on Qwen2.5 0.5B Instruct. Trained on rural causal analysis and structured civic JSON output.
  - **`moondream:1.8b`**: Lightweight vision-language model performing image grounding (leaf spot detection, pump head rust, structural roof wear).

---

### 3.5. Model Training & Fine-Tuning Pipeline
- **Directory**: [`ml-platform/training-pipelines/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/ml-platform/training-pipelines)
- **Dataset Artifact**: [`dataset-v0.5-autotuned`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/artifacts/training/automated-finetuning/dataset/manifest.json) (95 curated examples with 66 train / 14 val / 15 test split).
- **Training Strategy**:
  - Parameter-Efficient Fine-Tuning (PEFT) using LoRA (Low-Rank Adaptation) and QLoRA (4-bit quantization).
  - Target modules: `q_proj`, `k_proj`, `v_proj`, `o_proj`, `gate_proj`, `up_proj`, `down_proj`.
  - Merged adapters exported directly to GGUF format for Ollama deployment.

---

## 4. End-to-End Decision Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Officer as Field Officer / Surveyor
    participant Web as Web Portal (PWA)
    participant Core as Core Backend (:8080)
    participant RAG as RAG Service (:8102)
    participant Qdrant as Qdrant Vector DB (:6333)
    participant AI as AI Serving / Ollama (:11434)
    actor Director as Program Director

    Officer->>Web: Input field observations & upload photo
    Note over Web: Offline IndexedDB caches record if network is down
    Web->>Core: Submit Survey Response & Evidence Asset
    Core->>RAG: Request Contextual Evidence (Query, Domain)
    RAG->>Qdrant: Hybrid Search (Vector + Lexical)
    Qdrant-->>RAG: Return Candidate Chunks & Citations
    RAG->>RAG: Evidence Gate check (score >= 0.15)
    RAG-->>Core: Validated Provenance Citations
    Core->>AI: Trigger Root Cause & Policy Inference
    AI-->>Core: Structured Causal Tree & Recommendations
    Core->>Core: Semantic Grounding Validator audit
    Core-->>Web: Present Evidence-Backed Decision Trace
    Director->>Web: Review & approve intervention plan
    Web->>Core: Commit human-signed civic action record
```

---

## 5. Security, Governance & Deployment Topology

### 5.1. Data Sovereignty & Zero Cloud Dependency
- GramDrishti contains zero dependencies on external commercial AI APIs (OpenAI, Anthropic, or cloud endpoints). All models, embeddings, databases, and authentication run on local hardware or self-hosted sovereign government data centers.

### 5.2. Docker Compose Infrastructure
The production and local development stacks run via Docker Compose:
- **`web-portal`**: Port 3000 (Next.js standalone Node.js container).
- **`core-backend`**: Port 8080 (Spring Boot Java 21 container).
- **`rag-service`**: Port 8102 (FastAPI Python Uvicorn container).
- **`ai-inference-service`**: Port 8101 (FastAPI AI gateway).
- **`ollama`**: Port 11434 (Local LLM/VLM runtime).
- **`postgres`**: Port 5432 (Relational state & RBAC).
- **`qdrant`**: Port 6333 (Vector embeddings).
- **`redis`**: Port 6379 (Session cache & rate limiting).
- **`object-storage` (MinIO)**: Port 9000/9001 (S3-compatible object store).
- **`kafka` (Redpanda)**: Port 9092 (Event streaming).
- **`mailpit`**: Port 8025/1025 (Development email inbox & SMTP).
- **`prometheus`**: Port 9090 (Telemetry & latency metrics).

---

## 6. Repository Navigation & Key Artifacts

| Component | Path | Description |
| :--- | :--- | :--- |
| **Web Portal** | [`apps/web-portal/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal) | Next.js frontend, PWA service worker, i18n dictionaries |
| **Sovereign Engine** | [`apps/web-portal/src/app/i18n/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/apps/web-portal/src/app/i18n) | Offline translation context, glossary, language selector |
| **Core Backend** | [`services/core-backend/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/core-backend) | Spring Boot 3 enterprise application, security, decision engine |
| **RAG Service** | [`services/rag-service/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/rag-service) | FastAPI RAG service, Qdrant integration, citation validation |
| **AI Serving** | [`services/ai-inference-service/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/services/ai-inference-service) | AI serving gateway, model proxy, structured inference |
| **Datasets** | [`artifacts/training/automated-finetuning/dataset/`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/artifacts/training/automated-finetuning/dataset) | Manifest v0.5, train/val/test splits, task distribution |
| **Docker Config** | [`docker-compose.yml`](file:///c:/Users/saira/OneDrive/Desktop/MyProps/CSP/docker-compose.yml) | Multi-container service topology and network definitions |

