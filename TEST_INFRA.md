# E2E Test Infra: GramDrishti Platform

## Test Philosophy
- Opaque-box, requirement-driven verification derived from ORIGINAL_REQUEST.md.
- Independent from internal service implementation; exercises public API contracts, CLI endpoints, and live browser interfaces.
- Methodology: Category-Partition + Boundary Value Analysis (BVA) + Pairwise Combinatorial Testing + Real-World Workload Testing across 5 tiers:
  - **Tier 1**: Feature Coverage (>=5 test cases per feature covering happy paths in isolation).
  - **Tier 2**: Boundary & Corner Cases (>=5 test cases per feature covering empty inputs, extreme values, network drops, storage exhaustion).
  - **Tier 3**: Cross-Feature Interactions (pairwise combinations, e.g. offline queueing + vernacular form inputs + subsequent backend sync).
  - **Tier 4**: Real-World Application Scenarios (end-to-end multi-step rural field deployment scenarios).
  - **Tier 5**: White-box Adversarial Coverage Hardening (initiated by Challengers after Tiers 1-4 pass 100%).

## Feature Inventory & Test Mapping
| # | Feature | Source | Tier 1 (>=5) | Tier 2 (>=5) | Tier 3 (Pairwise) | Tier 4 (Scenario) |
|---|---------|--------|:------------:|:------------:|:-----------------:|:-----------------:|
| 1 | Water & Sanitation Guidelines & Differential Retrieval | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ | ✓ |
| 2 | Rural Healthcare Guidelines & Outbreak Differential Rules | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ | ✓ |
| 3 | Rural Energy & Livelihood Guidelines & Wage Delay Trees | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ | ✓ |
| 4 | Explicit Negative Constraints Enforcement | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ | ✓ |
| 5 | Qdrant Differential Vector Storage & Hybrid Scoring | ORIGINAL_REQUEST §R1, R5 | 5 | 5 | ✓ | ✓ |
| 6 | Notion Dual-Sync with Offline & Expiration Resilient Fallback | ORIGINAL_REQUEST §R1, Dispatch | 5 | 5 | ✓ | ✓ |
| 7 | PWA Manifest & Service Worker Shell Pre-caching | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ | ✓ |
| 8 | IndexedDB Client Queues (`survey_queue`, `evidence_queue`) | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ | ✓ |
| 9 | Network Status Detection & UI Online/Offline Banners | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ | ✓ |
| 10 | Background Sync Manager & Idempotent Submission | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ | ✓ |
| 11 | Typed Vernacular Dictionaries (en, hi, te, mr) | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ | ✓ |
| 12 | Navigation Menu & Header Localization | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ | ✓ |
| 13 | Problem Intake Form Localization & Canonical Key Preservation | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ | ✓ |
| 14 | Root Cause & Recommendation Cards Localization | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ | ✓ |
| 15 | Language Preference Persistence across Sessions | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ | ✓ |
| 16 | Human Evaluation Candidate Ingestion & Quality Filtering | ORIGINAL_REQUEST §R4 | 5 | 5 | ✓ | ✓ |
| 17 | Automated LoRA/QLoRA Pipeline & Checkpoint Artifacts | ORIGINAL_REQUEST §R4 | 5 | 5 | ✓ | ✓ |
| 18 | Local Sovereign Ollama Model Registration (`/api/create`) | ORIGINAL_REQUEST §R4, R5 | 5 | 5 | ✓ | ✓ |

## Test Architecture
- **E2E Test Runner**: `tests/e2e/run_e2e_suite.py` and `apps/web-portal/tests/pwa-offline.test.ts` + `localization.test.ts`.
- **Pass/Fail Semantics**: All tests must exit 0 with 0 failures, 0 regressions, and clean assertions.
- **Directory Layout**:
  ```
  tests/
  ├── e2e/
  │   ├── test_tier1_feature_coverage.py
  │   ├── test_tier2_boundary_corner.py
  │   ├── test_tier3_pairwise_combinations.py
  │   ├── test_tier4_real_world_workloads.py
  │   └── run_e2e_suite.py
  ```

## Real-World Application Scenarios (Tier 4)
1. **Scenario A: Zero-Connectivity Water Contamination Field Survey**:
   Field worker opens PWA offline, completes a JJM fluorosis survey in Telugu, attaches water sample photo (Blob in IndexedDB), walks back into network coverage, sync manager detects connectivity and flushes survey to backend without data loss.
2. **Scenario B: Outbreak Surveillance Differential Diagnostics**:
   PHC worker submits acute diarrhoeal clustering query in Hindi. RAG retrieves IDSP outbreak guidelines, enforces negative constraint (never treat as sporadic food poisoning; trigger immediate super-chlorination), and presents recommendation card in Hindi.
3. **Scenario C: MGNREGA Wage Rejection & Root Cause Analysis**:
   Gram Panchayat surveyor queries stage-4 wage delay in Marathi. Diagnostic tree pinpoints Aadhaar demographic mismatch (`ERR-03`), prevents incorrect central fund grievance, and outputs actionable grievance escalation.
4. **Scenario D: Sovereign Model Adaptation Cycle**:
   Human evaluator approves high-scoring rural diagnostic decisions in the evaluation lab; automated pipeline triggers LoRA adaptation and registers `gramdrishti-sovereign:0.5b` with local Ollama; subsequent diagnostic inference utilizes adapted sovereign model.
5. **Scenario E: Resilient Notion Degradation**:
   Platform executes ingestion and diagnostic querying while Notion API is simulated as unreachable/expired; local Qdrant and repository storage continue operating with zero degradation or platform crashes.

## Coverage Thresholds
- **Tier 1**: >=90 tests (18 features × 5)
- **Tier 2**: >=90 tests (18 features × 5)
- **Tier 3**: >=18 pairwise tests
- **Tier 4**: >=5 comprehensive application scenarios
- **Total Minimum Target**: >=203 test cases across Tiers 1-4
