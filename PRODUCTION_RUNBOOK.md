# GramDristi Sovereign Platform - Production Operations Runbook
**Tagline: Insight Beyond the Obvious.**

---

## 1. Executive Charter & Production SLOs

GramDristi is a sovereign, local-first rural intelligence and civic governance platform engineered to detect systemic infrastructure failures, coordinate field technicians, calculate government Bill of Quantities (BOQ) tenders, and empower rural citizens across vernacular languages (Telugu, Hindi, Marathi, and English).

### Service Level Objectives (SLOs)
- **Platform Availability**: 99.95% uptime across core civic workflows.
- **API Latency (p95)**: < 1500 ms for relational intake; < 300 ms for edge cached assets.
- **Sovereign Vision Defect Triage**: < 5.0s on edge CPU; < 800 ms on GPU acceleration.
- **Event Streaming Durability**: 100% at-least-once transactional outbox delivery to Kafka/Redpanda.
- **Offline PWA Resilience**: Zero data loss for submissions made during intermittent rural network outages.

---

## 2. Microservice Fleet & Port Registry

The platform is deployed as 16 orchestrated containers. All inter-service communication inside Kubernetes or Docker Compose uses internal DNS.

| Service Name | Container / Service | Port | Health Check Endpoint | Role |
| :--- | :--- | :--- | :--- | :--- |
| **Web Portal** | `web-portal` | `3000` | `GET /api/health` | Citizen PWA, Edge Next.js Intake, Offline Sync Engine |
| **Admin Portal** | `admin-portal` | `3001` | `GET /api/health` | Executive Operations Command Center, Live Fleet Cockpit |
| **Core Backend** | `core-backend` | `8080` | `GET /actuator/health` | Spring Boot Monolith, Relational Store, Outbox Engine |
| **AI Inference** | `ai-inference-service`| `8101` | `GET /health/ready` | FastAPI LLM / Vision Gateway (Ollama Proxy) |
| **Vector RAG** | `rag-service` | `8102` | `GET /health/ready` | FastEmbed Neural Embeddings, Qdrant Vector Pipeline |
| **Agent Orchestrator** | `agent-orchestrator` | `8103` | `GET /health/ready` | Multi-Agent Swarm Simulation & Root Cause Engine |
| **Reporting Engine** | `reporting-service` | `8104` | `GET /health/ready` | Government Work Order PDF & BOQ Estimation Service |
| **Notification Engine**| `notification-service`| `8105` | `GET /health/ready` | SMS Dispatch & Mailpit Notification Worker |
| **Sovereign LLM** | `ollama` | `11434`| `GET /api/tags` | On-Premise Sovereign Models (`gramdrishti-sovereign`, `moondream:1.8b`) |
| **Vector DB** | `qdrant` | `6333` | `GET /collections` | Semantic Knowledge Base (`rural_knowledge_v1`) |
| **Relational DB** | `postgres` | `5432` | `pg_isready -U airural` | PostgreSQL 16 (Grievances, Work Orders, Linemen, RBAC) |
| **Distributed Cache**| `redis` | `6379` | `redis-cli ping` | Distributed Sessions, Rate Limits, Fast Cache |
| **Event Stream** | `kafka` | `9092` | `rpk cluster info` | Redpanda / Kafka Distributed Event Broker |
| **Object Store** | `object-storage` | `9000` | `curl :9000/minio/health/live`| MinIO S3-Compatible Storage for Photos & PDF Work Orders |
| **Notification Spool**| `mailpit` | `8025` | `GET /api/v1/messages` | Local SMTP Server & Web Inspection Console |
| **Telemetry Monitor**| `prometheus` | `9090` | `GET /-/healthy` | Metric Scraper & Observability Engine |

---

## 3. Deployment Procedures

### 3.1 Local & Edge Engine (Docker Compose)

1. **Prerequisites Verification**:
   Ensure Docker Desktop / Docker Engine (>= 24.0) and Compose V2 are installed.
2. **Launch Fleet with Profiles**:
   ```bash
   # Launch core infrastructure and executive portals
   docker compose --profile extra up -d --build
   ```
3. **Verify Fleet Health**:
   ```bash
   docker compose ps
   ```

### 3.2 Cloud-Native Kubernetes (Kustomize Base)

1. **Verify Manifest Rendering**:
   ```bash
   kubectl kustomize deploy/kubernetes/base
   ```
2. **Apply Base Topology**:
   ```bash
   kubectl apply -k deploy/kubernetes/base
   ```
3. **Validate Pod Readiness**:
   ```bash
   kubectl get pods -n airural -w
   ```

### 3.3 Production Helm Chart Deployment

1. **Lint Helm Chart**:
   ```bash
   helm lint deploy/helm/gramdrishti
   ```
2. **Install or Upgrade Release**:
   ```bash
   helm upgrade --install gramdrishti deploy/helm/gramdrishti \
     --namespace airural \
     --create-namespace \
     --values deploy/helm/gramdrishti/values.yaml
   ```

---

## 4. Operational Runbooks & Day-2 Management

### Runbook 4.1: Automated 16-Point Deep Platform Diagnostic Audit
Execute the deep platform audit probe suite to verify container health, actuator probes, database responsiveness, sovereign models, FastEmbed vectors, and edge portal routes:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/audit-platform.ps1
```
*Expected Output*: `Diagnostic Audit Summary: 16/16 PASS, 0 WARN, 0 FAIL. GramDristi Sovereign Platform is 100% OPERATIONAL`.

### Runbook 4.2: High-Concurrency Burst & Stress Benchmark
To validate transactional integrity, connection pooling, and multi-subscriber SSE fan-out under simulated peak rural reporting load:

```bash
python tests/performance/run_stress_benchmark.py
```
*Pass Criteria*:
- 50 concurrent submissions committed with 100% success rate.
- Median latency (p50) < 500 ms.
- 15/15 concurrent SSE subscribers receiving real-time events.
- Zero PostgreSQL connection leaks or Hikari pool exhaustion.

### Runbook 4.3: End-to-End Governance & Multimodal Test Suite
Execute the multi-tier E2E test harness covering all functional tiers:

```bash
# Execute Multimodal & Live Governance (Tier 5)
python tests/e2e/run_e2e_suite.py --tier 5

# Execute Full 208-Test Suite (Tiers 1-5)
python tests/e2e/run_e2e_suite.py
```

### Runbook 4.4: Frontend & Portal Vitest Suites
Run all unit and component tests across web and admin workspaces:

```bash
npm test
```
*Target*: 114 passing tests (`apps/web-portal`: 109, `apps/admin-portal`: 5).

---

## 5. Real-Time Telemetry & Command Center Monitoring

1. **Executive Command Center UI**:
   - Access URL: `http://localhost:3001`
   - Real-time fleet health grid, live KPI counters, active grievance table, and sovereign AI telemetry.
   - **Real-Time Stream Tab**: Connects via persistent HTTP Server-Sent Events (`/api/status/stream`), displaying live civic events (`grievance.created`, `grievance.dispatched`, `workorder.created`) and keep-alive heartbeats without polling.
2. **Citizen Web Portal & PWA**:
   - Access URL: `http://localhost:3000`
   - Public Intake Form: `http://localhost:3000/report`
   - Real-time offline indicator, multilingual localized interface (Telugu, Hindi, Marathi, English), and IndexedDB offline submission queue.
3. **Prometheus Telemetry Scraper**:
   - Access URL: `http://localhost:9090`
   - Target metrics: Spring Boot JVM memory (`jvm_memory_used_bytes`), HTTP request duration (`http_server_requests_seconds`), Hikari connection pool (`hikaricp_connections_active`).

---

## 6. Incident Response & Disaster Recovery (DR)

### Incident 6.1: Outbox Event Publishing Stalled
- **Symptom**: New grievances appear in PostgreSQL, but notification SMS and telemetry events stop propagating.
- **Root Cause**: Kafka broker connectivity failure or network partitioning.
- **Remediation**:
  1. Check Kafka container health:
     ```bash
     docker compose ps kafka
     ```
  2. Inspect core-backend outbox failure logs:
     ```bash
     docker compose logs --tail=100 core-backend | grep -i "outbox"
     ```
  3. Query pending outbox records via REST:
     ```bash
     curl -s http://localhost:8080/api/v1/events/outbox
     ```
  4. Trigger event replay for dead-lettered events:
     ```bash
     curl -X POST http://localhost:8080/api/v1/events/replay \
       -H "Content-Type: application/json" \
       -d '{"eventId": "<FAILED_EVENT_UUID>"}'
     ```

### Incident 6.2: Sovereign Neural Model Slowdown or OOM
- **Symptom**: Multimodal vision defect inspection (`/api/vision/inspect`) times out (> 45s).
- **Root Cause**: Ollama cold start or CPU thermal throttling.
- **Remediation**:
  1. Check loaded Ollama models:
     ```bash
     curl -s http://localhost:11434/api/tags
     ```
  2. Pre-warm vision model in memory:
     ```bash
     curl -X POST http://localhost:11434/api/generate \
       -d '{"model": "moondream:1.8b", "prompt": "warmup", "keep_alive": "60m"}'
     ```
  3. Verify Ollama memory usage:
     ```bash
     docker stats --no-stream ai-rural-root-cause-platform-ollama-1
     ```

### Incident 6.3: Relational Database Recovery & Schema Rollback
- **Symptom**: Flyway migration error or database connection refusal.
- **Remediation**:
  1. Verify PostgreSQL container status:
     ```bash
     docker compose exec postgres pg_isready -U airural
     ```
  2. Perform database backup dump:
     ```bash
     docker compose exec postgres pg_dump -U airural -d airural > backup_$(date +%F_%T).sql
     ```
  3. Review Flyway schema history:
     ```sql
     SELECT installed_rank, version, description, success FROM identity.flyway_schema_history ORDER BY installed_rank DESC LIMIT 10;
     ```

---

## 7. Security, Identity & Cryptographic Governance

1. **Passwordless Email Challenge Authentication**:
   - Authentication relies on cryptographic one-time token challenges delivered via SMTP (Mailpit in development; SES/SendGrid in production).
   - Zero persistent citizen passwords stored in the database.
2. **Cryptographic Work Order Verification**:
   - Every official Gram Panchayat tender generated by `reporting-service` includes an immutable SHA-256 verification hash and embedded verification QR code.
   - Validation endpoint verifies document integrity against the PostgreSQL relational state.
3. **Zero Secrets in Source**:
   - Strict adherence to runtime environment variable injection. All secrets must be provided via Kubernetes Secrets or Docker Compose environment variables.

