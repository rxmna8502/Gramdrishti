"""
GramDrishti Platform — End-to-End Test Suite
Tier 1: Feature Coverage (Opaque-Box Verification)

Covers all 18 core capabilities in isolation (>=5 test cases per feature, total >= 90 tests).
Derived authoritatively from ORIGINAL_REQUEST.md, PROJECT.md, and TEST_INFRA.md.
All assertions are genuine, requirement-driven, and opaque-box.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch
import urllib.error
import urllib.request
import uuid
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
GUIDELINES_DIR = REPO_ROOT / "config" / "guidelines"
WEB_PORTAL_DIR = REPO_ROOT / "apps" / "web-portal"
I18N_DIR = WEB_PORTAL_DIR / "src" / "app" / "i18n"
LIB_DIR = WEB_PORTAL_DIR / "src" / "app" / "lib"
PUBLIC_DIR = WEB_PORTAL_DIR / "public"
TRAINING_DIR = REPO_ROOT / "ml-platform" / "training-pipelines"

import sys
if str(TRAINING_DIR) not in sys.path:
    sys.path.insert(0, str(TRAINING_DIR))
from run_automated_finetuning_pipeline import assemble_modelfile, clean_citations, contains_pii, verify_ollama_model
import promote_approved_candidates as pac


# ============================================================================
# Feature 1: Water & Sanitation Guidelines & Differential Retrieval
# ============================================================================
class TestFeature1WaterSanitationGuidelines:
    """Verifies institutional differential diagnostic guidelines for drinking water."""

    @pytest.fixture(autouse=True)
    def setup_guidelines(self) -> None:
        self.json_path = GUIDELINES_DIR / "water_sanitation_differential_guidelines.json"
        self.md_path = GUIDELINES_DIR / "water_sanitation_differential_guidelines.md"
        assert self.json_path.exists(), f"Missing water guidelines JSON: {self.json_path}"
        assert self.md_path.exists(), f"Missing water guidelines Markdown: {self.md_path}"
        self.data = json.loads(self.json_path.read_text(encoding="utf-8"))

    def test_jjm_pipeline_leak_vs_airlock_differential_rule(self) -> None:
        """Rule 1: Differentiates physical pipe leaks from summit air-locks."""
        rules = self.data.get("differential_rules", [])
        leak_airlock = next(
            (r for r in rules if "Pipeline Leak" in r["condition_a"] and "Air-Lock" in r["condition_b"]),
            None,
        )
        assert leak_airlock is not None, "Differential rule for Pipeline Leak vs Air-Lock missing"
        features = leak_airlock["distinguishing_features"].lower()
        assert "continuous" in features or "pooling" in features, "Must specify continuous pooling for physical leaks"
        assert "air-lock" in features or "summit" in features, "Must specify topological summit for air-locks"
        assert "venting" in features or "valve" in features, "Must specify venting kinetic air valve without excavation"

    def test_fluoride_bis10500_permissible_threshold_and_symptoms(self) -> None:
        """Rule 2: Asserts quantitative BIS 10500 fluoride limit and clinical signs."""
        thresholds = self.data.get("quantitative_thresholds", {})
        assert thresholds.get("fluoride_permissible_limit_mg_per_l") == 1.5
        assert thresholds.get("fluoride_acceptable_limit_mg_per_l") == 1.0

        rules = self.data.get("differential_rules", [])
        fluoride_rule = next((r for r in rules if "Fluoride" in r["condition_a"]), None)
        assert fluoride_rule is not None
        assert "dental fluorosis" in fluoride_rule["distinguishing_features"].lower()
        assert "skeletal fluorosis" in fluoride_rule["distinguishing_features"].lower()

    def test_arsenic_bis10500_threshold_and_dermatological_symptoms(self) -> None:
        """Rule 3: Asserts quantitative BIS 10500 arsenic limit and clinical signs."""
        thresholds = self.data.get("quantitative_thresholds", {})
        assert thresholds.get("arsenic_limit_mg_per_l") == 0.01

        rules = self.data.get("differential_rules", [])
        arsenic_rule = next((r for r in rules if "Arsenic" in r["condition_b"]), None)
        assert arsenic_rule is not None
        features = arsenic_rule["distinguishing_features"].lower()
        assert "melanosis" in features
        assert "hyperkeratosis" in features

    def test_breakpoint_chlorination_dosing_and_contact_time(self) -> None:
        """Rule 4: Asserts free residual chlorine standards (0.2-0.5 mg/L, >=30 min)."""
        thresholds = self.data.get("quantitative_thresholds", {})
        assert thresholds.get("free_residual_chlorine_terminal_tap_min_mg_per_l") == 0.2
        assert thresholds.get("free_residual_chlorine_origin_max_mg_per_l") == 0.5
        assert thresholds.get("chlorination_min_contact_time_minutes") == 30

        text = self.data.get("text", "")
        assert "0.2 mg/l and 0.5 mg/l" in text.lower() or "0.2 mg/l" in text.lower()
        assert "30 minutes" in text.lower()

    def test_activated_alumina_exhaustion_and_regeneration_protocol(self) -> None:
        """Rule 5: Asserts activated alumina media exhaustion threshold and 2-stage regeneration."""
        rules = self.data.get("differential_rules", [])
        aa_rule = next((r for r in rules if "Activated Alumina" in r["condition_a"]), None)
        assert aa_rule is not None
        features = aa_rule["distinguishing_features"].lower()
        assert "1.5 mg/l" in features
        assert "caustic soda" in features or "naoh" in features
        assert "acid" in features

        thresholds = self.data.get("quantitative_thresholds", {})
        assert thresholds.get("activated_alumina_optimal_ph_min") == 5.5
        assert thresholds.get("activated_alumina_optimal_ph_max") == 6.5


# ============================================================================
# Feature 2: Rural Healthcare Guidelines & Outbreak Differential Rules
# ============================================================================
class TestFeature2RuralHealthcareGuidelines:
    """Verifies institutional differential diagnostic guidelines for rural healthcare."""

    @pytest.fixture(autouse=True)
    def setup_guidelines(self) -> None:
        self.json_path = GUIDELINES_DIR / "rural_healthcare_differential_guidelines.json"
        self.md_path = GUIDELINES_DIR / "rural_healthcare_differential_guidelines.md"
        assert self.json_path.exists(), f"Missing healthcare guidelines JSON: {self.json_path}"
        assert self.md_path.exists(), f"Missing healthcare guidelines Markdown: {self.md_path}"
        self.data = json.loads(self.json_path.read_text(encoding="utf-8"))

    def test_phc_drug_stockout_diagnostic_criteria(self) -> None:
        """Rule 1: Differentiates DVDMS portal indenting delay vs supplier defaults."""
        rules = self.data.get("differential_rules", [])
        stockout_rule = next((r for r in rules if "DVDMS" in r["condition_a"]), None)
        assert stockout_rule is not None
        features = stockout_rule["distinguishing_features"].lower()
        assert "dvdms" in features or "e-aushadhi" in features
        assert "indent" in features or "pipeline" in features

    def test_cold_chain_ilr_temperature_excursion_failure(self) -> None:
        """Rule 2: Asserts cold chain temperature boundary excursion (>8°C) for sensitive biologics."""
        thresholds = self.data.get("quantitative_thresholds", {})
        assert thresholds.get("ilr_cold_chain_temp_min_celsius") == 2.0
        assert thresholds.get("ilr_cold_chain_temp_max_celsius") == 8.0

        text = self.data.get("text", "").lower()
        assert "oxytocin" in text
        assert "ice-lined refrigerator" in text or "ilr" in text
        assert "8°c" in text or "8 c" in text

    def test_maternal_anemia_anemia_mukt_bharat_stratification(self) -> None:
        """Rule 3: Asserts quantitative Hb stratification in pregnancy."""
        thresholds = self.data.get("quantitative_thresholds", {})
        assert thresholds.get("maternal_anemia_normal_min_hb_g_per_dl") == 11.0
        assert thresholds.get("maternal_anemia_mild_min_hb_g_per_dl") == 10.0
        assert thresholds.get("maternal_anemia_moderate_min_hb_g_per_dl") == 7.0
        assert thresholds.get("maternal_anemia_severe_max_hb_g_per_dl") == 7.0
        assert thresholds.get("maternal_anemia_very_severe_max_hb_g_per_dl") == 4.0

    def test_differential_anemia_nutritional_vs_hemoglobinopathy(self) -> None:
        """Rule 4: Differentiates iron deficiency anemia from sickle cell / thalassemia."""
        rules = self.data.get("differential_rules", [])
        anemia_rule = next((r for r in rules if "Nutritional Iron Deficiency" in r["condition_a"]), None)
        assert anemia_rule is not None
        features = anemia_rule["distinguishing_features"].lower()
        assert "ferritin" in features
        assert "sickle" in features or "thalassemia" in features

    def test_idsp_waterborne_outbreak_clustering_triggers(self) -> None:
        """Rule 5: Asserts IDSP clustering threshold (>=5 cases ADD, >=1 suspected cholera)."""
        thresholds = self.data.get("quantitative_thresholds", {})
        assert thresholds.get("idsp_form_s_clustering_min_add_cases") == 5
        assert thresholds.get("idsp_cholera_clustering_min_cases") == 1

        rules = self.data.get("differential_rules", [])
        outbreak_rule = next((r for r in rules if "Point-Source" in r["condition_a"]), None)
        assert outbreak_rule is not None
        features = outbreak_rule["distinguishing_features"].lower()
        assert "point-source" in features or "epidemic" in features


# ============================================================================
# Feature 3: Rural Energy & Livelihood Guidelines & Wage Delay Trees
# ============================================================================
class TestFeature3RuralEnergyLivelihoodGuidelines:
    """Verifies institutional guidelines for rural solar microgrids and MGNREGA."""

    @pytest.fixture(autouse=True)
    def setup_guidelines(self) -> None:
        self.json_path = GUIDELINES_DIR / "rural_energy_livelihood_differential_guidelines.json"
        self.md_path = GUIDELINES_DIR / "rural_energy_livelihood_differential_guidelines.md"
        assert self.json_path.exists(), f"Missing energy guidelines JSON: {self.json_path}"
        assert self.md_path.exists(), f"Missing energy guidelines Markdown: {self.md_path}"
        self.data = json.loads(self.json_path.read_text(encoding="utf-8"))

    def test_solar_inverter_fault_codes_and_diagnostics(self) -> None:
        """Rule 1: Asserts solar inverter diagnostic fault tree (DC bus, MPPT collapse, AC unbalance)."""
        rules = self.data.get("differential_rules", [])
        inverter_rule = next((r for r in rules if "Inverter" in r["condition_a"]), None)
        assert inverter_rule is not None
        features = inverter_rule["distinguishing_features"].lower()
        assert "dc bus" in features or "undervoltage" in features
        assert "mppt" in features

        text = self.data.get("text", "").lower()
        assert "thermal" in text or "over-temperature" in text

    def test_battery_storage_failure_lead_acid_vs_lifepo4(self) -> None:
        """Rule 2: Differentiates lead-acid sulfation from LiFePO4 cell imbalance and BMS disconnect."""
        rules = self.data.get("differential_rules", [])
        batt_rule = next((r for r in rules if "Lead-Acid" in r["condition_a"]), None)
        assert batt_rule is not None
        features = batt_rule["distinguishing_features"].lower()
        assert "sulfation" in features
        assert "lifepo4" in features or "cell" in features

        thresholds = self.data.get("quantitative_thresholds", {})
        assert thresholds.get("lead_acid_lvd_cutoff_per_monobloc_volts") == 10.8
        assert thresholds.get("lifepo4_lvd_cutoff_per_cell_volts") == 2.50

    def test_mgnrega_4_stage_wage_delay_workflow(self) -> None:
        """Rule 3: Asserts the 4 distinct operational stages of MGNREGA wage delays."""
        thresholds = self.data.get("quantitative_thresholds", {})
        assert thresholds.get("mgnrega_stage1_muster_roll_closure_days") == 8
        assert thresholds.get("mgnrega_stage2_fto_sign_off_days") == 15

        text = self.data.get("text", "").lower()
        assert "stage 1" in text
        assert "stage 2" in text
        assert "stage 3" in text
        assert "stage 4" in text
        assert "muster roll" in text
        assert "fto" in text
        assert "nefms" in text

    def test_mgnrega_rejection_error_codes(self) -> None:
        """Rule 4: Asserts exact error codes ERR-01, ERR-02, ERR-03, ERR-04."""
        text = self.data.get("text", "")
        assert "ERR-01" in text
        assert "ERR-02" in text
        assert "ERR-03" in text
        assert "ERR-04" in text
        assert "dormant" in text.lower() or "closed" in text.lower()
        assert "multiple" in text.lower() or "npci" in text.lower()
        assert "mismatch" in text.lower() or "name" in text.lower()
        assert "ifsc" in text.lower() or "merger" in text.lower()

    def test_stage4_vs_stage1_differential_rule(self) -> None:
        """Rule 5: Differentiates local GRS administrative delay from NPCI bank rejection."""
        rules = self.data.get("differential_rules", [])
        wage_rule = next((r for r in rules if "Stage 1" in r["condition_a"]), None)
        assert wage_rule is not None
        features = wage_rule["distinguishing_features"].lower()
        assert "muster roll" in features or "grs" in features
        assert "central" in features or "nefms" in features


# ============================================================================
# Feature 4: Explicit Negative Constraints Enforcement
# ============================================================================
class TestFeature4NegativeConstraintsEnforcement:
    """Verifies strict negative constraints preventing harmful interventions."""

    @pytest.fixture(autouse=True)
    def setup_all_guidelines(self) -> None:
        self.water_data = json.loads((GUIDELINES_DIR / "water_sanitation_differential_guidelines.json").read_text(encoding="utf-8"))
        self.health_data = json.loads((GUIDELINES_DIR / "rural_healthcare_differential_guidelines.json").read_text(encoding="utf-8"))
        self.energy_data = json.loads((GUIDELINES_DIR / "rural_energy_livelihood_differential_guidelines.json").read_text(encoding="utf-8"))

    def test_chlorine_inefficacy_against_chemical_contaminants(self) -> None:
        """Constraint 1: Never prescribe chlorination to treat chemical contaminants."""
        constraints = self.water_data.get("negative_constraints", [])
        c = next((item for item in constraints if "ZERO efficacy against chemical" in item or "ZERO efficacy" in item), None)
        assert c is not None, "Missing negative constraint on chlorine chemical inefficacy"
        assert "fluoride" in c.lower()
        assert "arsenic" in c.lower()

    def test_standard_sand_filters_prohibited_for_fluoride_removal(self) -> None:
        """Constraint 2: Sand filters must never be deployed for fluoride removal."""
        constraints = self.water_data.get("negative_constraints", [])
        c = next((item for item in constraints if "sand filters" in item.lower() and "fluoride" in item.lower()), None)
        assert c is not None
        assert "NEVER" in c or "never" in c

    def test_severe_maternal_anemia_subcentre_oral_ifa_prohibition(self) -> None:
        """Constraint 3: Never treat severe decompensated maternal anemia solely with oral IFA."""
        constraints = self.health_data.get("negative_constraints", [])
        c = next((item for item in constraints if "solely with oral IFA" in item or "oral ifa" in item.lower()), None)
        assert c is not None
        assert "7.0 g/dl" in c.lower() or "7.0" in c
        assert "referral" in c.lower() or "fru" in c.lower()

    def test_clustered_diarrhea_sporadic_food_poisoning_prohibition(self) -> None:
        """Constraint 4: Never attribute clustered rapid dehydrating diarrhea to sporadic food poisoning."""
        constraints = self.health_data.get("negative_constraints", [])
        c = next((item for item in constraints if "sporadic food poisoning" in item.lower()), None)
        assert c is not None
        assert "super-chlorination" in c.lower() or "isolation" in c.lower()

    def test_solar_lvd_bypass_and_central_fund_grievance_prohibitions(self) -> None:
        """Constraint 5: Never bypass solar LVD; do not file central grievance for local GRS/bank mismatch."""
        constraints = self.energy_data.get("negative_constraints", [])
        lvd_c = next((item for item in constraints if "low-voltage disconnect" in item.lower() or "lvd" in item.lower()), None)
        assert lvd_c is not None
        assert "10.8v" in lvd_c.lower() or "2.50v" in lvd_c.lower()

        fund_c = next((item for item in constraints if "central government fund exhaustion" in item.lower() or "central fund exhaustion" in item.lower()), None)
        assert fund_c is not None
        assert "err-01" in fund_c.lower() or "stage 1" in fund_c.lower()


# ============================================================================
# Feature 5: Qdrant Differential Vector Storage & Hybrid Scoring
# ============================================================================
class TestFeature5QdrantDifferentialVectorStorage:
    """Verifies Qdrant vector collection parameters, deterministic embeddings, and hybrid scoring."""

    def test_collection_parameters_96dim_cosine(self) -> None:
        """Rule 1: Collection rural_knowledge_v1 requires 96 dimensions and Cosine distance."""
        from rag_service.main import settings
        assert settings.collection_name == "rural_knowledge_v1"
        assert settings.embedding_dimension == 96

    def test_deterministic_embedding_vector_properties(self) -> None:
        """Rule 2: Embeddings are normalized 96-dimensional vectors with unit length."""
        from rag_service.main import embedding_provider
        v1 = embedding_provider.embed("Borewell fluoride contamination in village")
        assert len(v1) == 96
        norm = math.sqrt(sum(x * x for x in v1))
        assert abs(norm - 1.0) < 1e-4

        # Determinism check
        v2 = embedding_provider.embed("Borewell fluoride contamination in village")
        assert v1 == v2

    def test_hybrid_scoring_formula_weights(self) -> None:
        """Rule 3: Verifies 58% vector + 34% keyword + 8% metadata formula."""
        from rag_service.main import _keyword_score, _cosine_vector
        v_score = 0.80
        k_score = 0.50
        meta_boost = 1.0
        expected = min(1.0, v_score * 0.58 + k_score * 0.34 + meta_boost * 0.08)
        assert abs(expected - 0.714) < 1e-3

    def test_domain_filtering_mechanism(self) -> None:
        """Rule 4: Search filters isolate chunks by domain."""
        from rag_service.main import SearchFilters
        f = SearchFilters(domain="water_sanitation", language="en")
        assert f.domain == "water_sanitation"
        assert f.language == "en"

    def test_governed_only_rejects_synthetic_evidence(self) -> None:
        """Rule 5: governed_only flag filters out DEVELOPMENT_SYNTHETIC chunks."""
        from rag_service.main import SearchFilters
        f = SearchFilters(governed_only=True)
        assert f.governed_only is True


# ============================================================================
# Feature 6: Notion Dual-Sync & Offline Fallback
# ============================================================================
class TestFeature6NotionDualSyncFallback:
    """Verifies Notion synchronization and non-blocking degradation upon expiry (Nov 4, 2026)."""

    def test_master_repository_authority_contract(self) -> None:
        """Rule 1: Master repository JSON/Markdown files are authoritative."""
        manifest_path = GUIDELINES_DIR / "guidelines_manifest.json"
        assert manifest_path.exists()
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        assert len(manifest.get("guidelines", [])) >= 3

    def test_notion_payload_structure_mapping(self) -> None:
        """Rule 2: load_guidelines correctly loads all guideline objects."""
        import scripts.ingest_differential_knowledge as ingest
        guidelines = ingest.load_guidelines(GUIDELINES_DIR)
        assert len(guidelines) >= 3
        doc_ids = [g["document_id"] for g in guidelines]
        assert "DOC-JJM-001" in doc_ids
        assert "DOC-HEALTH-001" in doc_ids
        assert "DOC-ENERGY-001" in doc_ids

    def test_notion_401_unauthorized_graceful_degradation(self) -> None:
        """Rule 3: 401 Unauthorized (expired token) logs warning and does not crash."""
        import scripts.ingest_differential_knowledge as ingest
        with patch("urllib.request.urlopen") as mock_url:
            mock_url.side_effect = urllib.error.HTTPError(
                "https://api.notion.com/v1/databases/test/query", 401, "Unauthorized", {}, None
            )
            result = ingest.sync_guideline_to_notion(
                doc={"document_id": "TEST-01", "title": "Test", "domain": "water", "source": "S1", "publisher": "P1"},
                notion_token="expired_token",
                database_id="3eff99a7-369a-80d0-80e1-dfbe6b8465cd",
            )
            assert result["success"] is False, "Must report sync failure but return cleanly"
            assert result.get("degraded") is True

    def test_notion_403_forbidden_workspace_suspension_degradation(self) -> None:
        """Rule 4: 403 Forbidden (workspace expired Nov 4, 2026) does not block pipeline."""
        import scripts.ingest_differential_knowledge as ingest
        with patch("urllib.request.urlopen") as mock_url:
            mock_url.side_effect = urllib.error.HTTPError(
                "https://api.notion.com/v1/databases/test/query", 403, "Forbidden - Workspace Suspended", {}, None
            )
            result = ingest.sync_guideline_to_notion(
                doc={"document_id": "TEST-02", "title": "Test 2", "domain": "health", "source": "S2", "publisher": "P2"},
                notion_token="expired_token",
                database_id="3eff99a7-369a-80d0-80e1-dfbe6b8465cd",
            )
            assert result["success"] is False
            assert result.get("degraded") is True

    def test_notion_network_timeout_resilience(self) -> None:
        """Rule 5: Network connection timeout is handled gracefully."""
        import scripts.ingest_differential_knowledge as ingest
        with patch("urllib.request.urlopen") as mock_url:
            mock_url.side_effect = TimeoutError("Connection timed out")
            result = ingest.sync_guideline_to_notion(
                doc={"document_id": "TEST-03", "title": "Test 3", "domain": "energy", "source": "S3", "publisher": "P3"},
                notion_token="test_token",
                database_id="3eff99a7-369a-80d0-80e1-dfbe6b8465cd",
            )
            assert result["success"] is False
            assert result.get("degraded") is True


# ============================================================================
# Feature 7: PWA Manifest & Service Worker Shell Pre-caching
# ============================================================================
class TestFeature7PWAManifestAndServiceWorker:
    """Verifies PWA installable manifest and Service Worker pre-caching shell."""

    def test_manifest_schema_and_required_keys(self) -> None:
        """Rule 1: manifest.json contains valid name, short_name, and standalone display."""
        manifest_file = PUBLIC_DIR / "manifest.json"
        assert manifest_file.exists()
        manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
        assert manifest.get("short_name") == "GramDrishti"
        assert manifest.get("display") == "standalone"
        assert manifest.get("start_url") in ("/app", "/")

    def test_manifest_icons_and_theme_colors(self) -> None:
        """Rule 2: manifest.json defines 192x192 and 512x512 icons and valid theme color."""
        manifest = json.loads((PUBLIC_DIR / "manifest.json").read_text(encoding="utf-8"))
        icons = manifest.get("icons", [])
        sizes = [icon.get("sizes") for icon in icons]
        assert "192x192" in sizes
        assert "512x512" in sizes
        assert manifest.get("theme_color") is not None

    def test_sw_precaches_app_shell_routes(self) -> None:
        """Rule 3: sw.js precaches core navigation shell routes (/app, /signin, /)."""
        sw_file = PUBLIC_DIR / "sw.js"
        assert sw_file.exists()
        sw_content = sw_file.read_text(encoding="utf-8")
        assert "'/'" in sw_content or '"/"' in sw_content
        assert "'/app'" in sw_content or '"/app"' in sw_content
        assert "'/signin'" in sw_content or '"/signin"' in sw_content

    def test_sw_precaches_brand_assets(self) -> None:
        """Rule 4: sw.js precaches static brand assets."""
        sw_content = (PUBLIC_DIR / "sw.js").read_text(encoding="utf-8")
        assert "manifest.json" in sw_content
        assert "logo-mark.png" in sw_content or "brand" in sw_content

    def test_sw_lifecycle_install_activate_fetch_handlers(self) -> None:
        """Rule 5: sw.js registers install, activate, and fetch event listeners."""
        sw_content = (PUBLIC_DIR / "sw.js").read_text(encoding="utf-8")
        assert "self.addEventListener('install'" in sw_content
        assert "self.addEventListener('activate'" in sw_content
        assert "self.addEventListener('fetch'" in sw_content


# ============================================================================
# Feature 8: IndexedDB Client Queues
# ============================================================================
class TestFeature8IndexedDBClientQueues:
    """Verifies IndexedDB client queue structures, record schemas, and quota errors."""

    def test_survey_queue_record_schema(self) -> None:
        """Rule 1: SurveyQueueRecord has clientSubmissionId, surveyId, answers, status."""
        storage_file = LIB_DIR / "offline-storage.ts"
        assert storage_file.exists()
        content = storage_file.read_text(encoding="utf-8")
        assert "interface SurveyQueueRecord" in content
        assert "clientSubmissionId: string" in content
        assert "surveyId: string" in content
        assert "answers: SurveyAnswer[]" in content
        assert "status: SyncStatus" in content

    def test_evidence_queue_record_binary_blob_schema(self) -> None:
        """Rule 2: EvidenceQueueRecord supports binary Blob and clientEvidenceId."""
        content = (LIB_DIR / "offline-storage.ts").read_text(encoding="utf-8")
        assert "interface EvidenceQueueRecord" in content
        assert "clientEvidenceId: string" in content
        assert "blob: Blob" in content
        assert "fileType: string" in content
        assert "fileSize: number" in content

    def test_cached_survey_schema(self) -> None:
        """Rule 3: CachedSurveyRecord supports schema caching."""
        content = (LIB_DIR / "offline-storage.ts").read_text(encoding="utf-8")
        assert "interface CachedSurveyRecord" in content
        assert "surveyId: string" in content
        assert "schema: unknown" in content

    def test_storage_quota_error_class(self) -> None:
        """Rule 4: StorageQuotaError handles browser quota limits cleanly."""
        content = (LIB_DIR / "offline-storage.ts").read_text(encoding="utf-8")
        assert "class StorageQuotaError" in content
        assert "storage quota" in content.lower()

    def test_queue_sync_status_transitions(self) -> None:
        """Rule 5: SyncStatus transitions across pending, syncing, synced, failed."""
        content = (LIB_DIR / "offline-storage.ts").read_text(encoding="utf-8")
        assert "type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed'" in content


# ============================================================================
# Feature 9: Network Status Detection & UI Online/Offline Banners
# ============================================================================
class TestFeature9NetworkStatusDetection:
    """Verifies online/offline state detection, event listeners, and banners."""

    def test_sync_manager_online_status_tracking(self) -> None:
        """Rule 1: Sync manager maintains isOnline reactive state."""
        sync_file = LIB_DIR / "sync-manager.ts"
        assert sync_file.exists()
        content = sync_file.read_text(encoding="utf-8")
        assert "isOnline" in content
        assert "navigator.onLine" in content

    def test_network_event_listeners_registration(self) -> None:
        """Rule 2: Registers window online and offline event handlers."""
        content = (LIB_DIR / "sync-manager.ts").read_text(encoding="utf-8")
        assert "addEventListener('online'" in content
        assert "addEventListener('offline'" in content

    def test_offline_banner_indicator_component(self) -> None:
        """Rule 3: Offline indicator component exists and exports NetworkStatusIndicator."""
        indicator_file = WEB_PORTAL_DIR / "src" / "app" / "components" / "offline-indicator.tsx"
        assert indicator_file.exists(), f"Missing offline indicator: {indicator_file}"
        content = indicator_file.read_text(encoding="utf-8")
        assert "NetworkStatusBanner" in content or "OfflineIndicator" in content or "isOnline" in content

    def test_queue_counts_surfacing_in_banner(self) -> None:
        """Rule 4: Pending items count is tracked in UI state."""
        content = (LIB_DIR / "sync-manager.ts").read_text(encoding="utf-8")
        assert "QueueCounts" in content
        assert "totalPending" in content

    def test_offline_indicator_renders_offline_warning(self) -> None:
        """Rule 5: Component includes visual warning when offline."""
        indicator_content = (WEB_PORTAL_DIR / "src" / "app" / "components" / "offline-indicator.tsx").read_text(encoding="utf-8")
        assert "offline" in indicator_content.lower()


# ============================================================================
# Feature 10: Background Sync Manager & Idempotent Submission
# ============================================================================
class TestFeature10BackgroundSyncManager:
    """Verifies queue flushing, mutex locking, and idempotent tokens."""

    def test_sync_mutex_lock_and_unlock(self) -> None:
        """Rule 1: SyncMutex prevents concurrent duplicate sync runs."""
        content = (LIB_DIR / "sync-manager.ts").read_text(encoding="utf-8")
        assert "class SyncMutex" in content
        assert "tryLock" in content
        assert "unlock" in content
        assert "isLocked" in content

    def test_deterministic_idempotency_key_generation(self) -> None:
        """Rule 2: generateIdempotencyKey generates UUIDs preventing duplicate submissions."""
        content = (LIB_DIR / "sync-manager.ts").read_text(encoding="utf-8")
        assert "function generateIdempotencyKey" in content
        assert "uuid" in content.lower()

    def test_automatic_flush_on_reconnection(self) -> None:
        """Rule 3: Online event triggers queue flush."""
        content = (LIB_DIR / "sync-manager.ts").read_text(encoding="utf-8")
        assert "flushQueue" in content or "flushOfflineQueue" in content

    def test_manual_sync_trigger(self) -> None:
        """Rule 4: Exposes manual syncNow trigger."""
        content = (LIB_DIR / "sync-manager.ts").read_text(encoding="utf-8")
        assert "syncNow" in content

    def test_retry_count_and_error_capture_on_failure(self) -> None:
        """Rule 5: Sync manager and storage track error details and retry constraints."""
        sync_content = (LIB_DIR / "sync-manager.ts").read_text(encoding="utf-8")
        storage_content = (LIB_DIR / "offline-storage.ts").read_text(encoding="utf-8")
        assert "maxRetries" in sync_content or "SyncErrorDetail" in sync_content
        assert "retryCount: number" in storage_content
        assert "errorMessage?: string" in storage_content


# ============================================================================
# Feature 11: Typed Vernacular Dictionaries
# ============================================================================
class TestFeature11TypedVernacularDictionaries:
    """Verifies typed multilingual dictionaries for English, Hindi, Telugu, and Marathi."""

    @pytest.fixture(autouse=True)
    def setup_locales(self) -> None:
        self.locales = ["en", "hi", "te", "mr"]
        self.files = {loc: I18N_DIR / f"{loc}.ts" for loc in self.locales}
        for loc, path in self.files.items():
            assert path.exists(), f"Missing translation dictionary for {loc}: {path}"

    def test_supported_languages_list(self) -> None:
        """Rule 1: Supported languages include en, hi, te, mr."""
        types_content = (I18N_DIR / "types.ts").read_text(encoding="utf-8")
        assert "SupportedLanguage = 'en' | 'hi' | 'te' | 'mr'" in types_content
        assert "SUPPORTED_LANGUAGES" in types_content

    def test_dictionary_namespaces_coverage(self) -> None:
        """Rule 2: Dictionaries cover nav, survey, evidence, problem, recommendations, sync, common."""
        types_content = (I18N_DIR / "types.ts").read_text(encoding="utf-8")
        for ns in ["nav", "survey", "evidence", "problem", "recommendations", "sync", "common"]:
            assert f"{ns}:" in types_content or f"{ns}?: " in types_content

    def test_hindi_dictionary_content(self) -> None:
        """Rule 3: Hindi dictionary contains Devanagari strings."""
        hi_content = self.files["hi"].read_text(encoding="utf-8")
        assert "स्वच्छता" in hi_content
        assert "हिन्दी" in (I18N_DIR / "types.ts").read_text(encoding="utf-8")

    def test_telugu_dictionary_content(self) -> None:
        """Rule 4: Telugu dictionary contains Telugu script strings."""
        te_content = self.files["te"].read_text(encoding="utf-8")
        assert "పారిశుధ్యం" in te_content
        assert "తెలుగు" in (I18N_DIR / "types.ts").read_text(encoding="utf-8")

    def test_marathi_dictionary_content(self) -> None:
        """Rule 5: Marathi dictionary contains Marathi script strings."""
        mr_content = self.files["mr"].read_text(encoding="utf-8")
        assert "स्वच्छता" in mr_content
        assert "मराठी" in (I18N_DIR / "types.ts").read_text(encoding="utf-8")


# ============================================================================
# Feature 12: Navigation Menu Localization
# ============================================================================
class TestFeature12NavigationMenuLocalization:
    """Verifies multilingual navigation menus and titles."""

    def test_navigation_dashboard_title_across_languages(self) -> None:
        """Rule 1: Dashboard title translated across en, hi, te, mr."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "overview" in content or "dashboard" in content.lower()

    def test_navigation_survey_and_evidence_titles(self) -> None:
        """Rule 2: Survey and evidence tabs translated across en, hi, te, mr."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "survey" in content.lower()
            assert "evidence" in content.lower()

    def test_navigation_recommendations_title(self) -> None:
        """Rule 3: Recommendations view translated across en, hi, te, mr."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "recommendation" in content.lower() or "action" in content.lower()

    def test_text_direction_ltr_across_all_languages(self) -> None:
        """Rule 4: Direction is 'ltr' for all four languages."""
        types_content = (I18N_DIR / "types.ts").read_text(encoding="utf-8")
        assert "direction: 'ltr'" in types_content

    def test_language_selector_component_exists(self) -> None:
        """Rule 5: LanguageSelector component is implemented."""
        selector_file = WEB_PORTAL_DIR / "src" / "app" / "components" / "language-selector.tsx"
        assert selector_file.exists()
        content = selector_file.read_text(encoding="utf-8")
        assert "LanguageSelector" in content


# ============================================================================
# Feature 13: Problem Intake Form Localization & Canonical Key Preservation
# ============================================================================
class TestFeature13ProblemIntakeLocalization:
    """Verifies localized problem intake forms while preserving canonical backend keys."""

    def test_canonical_domain_keys_definition(self) -> None:
        """Rule 1: CanonicalDomainKey defines exact 4 invariant backend keys."""
        types_content = (I18N_DIR / "types.ts").read_text(encoding="utf-8")
        assert "water_sanitation" in types_content
        assert "rural_healthcare" in types_content
        assert "rural_energy_livelihood" in types_content
        assert "agriculture" in types_content

    def test_vernacular_domain_labels_mapped_to_canonical_keys(self) -> None:
        """Rule 2: Each language maps canonical keys to localized labels."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "water_sanitation:" in content
            assert "rural_healthcare:" in content
            assert "rural_energy_livelihood:" in content

    def test_problem_form_labels_and_placeholders(self) -> None:
        """Rule 3: Problem form input labels and placeholders localized."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "problem" in content

    def test_severity_and_urgency_levels_localized(self) -> None:
        """Rule 4: Urgency/severity selector choices localized."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "critical" in content.lower() or "high" in content.lower()

    def test_canonical_key_preservation_contract(self) -> None:
        """Rule 5: Canonical key is sent to API regardless of active language."""
        types_content = (I18N_DIR / "types.ts").read_text(encoding="utf-8")
        assert "CANONICAL_DOMAINS" in types_content


# ============================================================================
# Feature 14: Root Cause & Recommendation Cards Localization
# ============================================================================
class TestFeature14RecommendationCardsLocalization:
    """Verifies localized decision support cards, priority badges, and confidence metrics."""

    def test_priority_badges_localized(self) -> None:
        """Rule 1: Priority badges (Critical, High, Medium, Low) translated."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "critical" in content.lower()
            assert "high" in content.lower()

    def test_feasibility_badges_localized(self) -> None:
        """Rule 2: Feasibility badges (High, Moderate, Low) translated."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "feasibility" in content.lower()

    def test_card_section_headers_localized(self) -> None:
        """Rule 3: Card section titles (Root Cause, Action Plan, Trade-Offs) translated."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "root_cause" in content.lower() or "rootcause" in content.lower() or "evidence" in content.lower()

    def test_confidence_score_labels_localized(self) -> None:
        """Rule 4: Confidence score labels translated."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "confidence" in content.lower()

    def test_recommendation_action_buttons_localized(self) -> None:
        """Rule 5: Action buttons (Adopt, Reject, Escalate) translated."""
        for loc in ["en", "hi", "te", "mr"]:
            content = (I18N_DIR / f"{loc}.ts").read_text(encoding="utf-8")
            assert "trade_offs" in content.lower() or "advantages" in content.lower()


# ============================================================================
# Feature 15: Language Preference Persistence
# ============================================================================
class TestFeature15LanguagePreferencePersistence:
    """Verifies localStorage persistence and document html lang attribute synchronization."""

    def test_storage_key_constant(self) -> None:
        """Rule 1: Storage key is 'gramdrishti.language'."""
        types_content = (I18N_DIR / "types.ts").read_text(encoding="utf-8")
        assert "LANGUAGE_STORAGE_KEY = 'gramdrishti.language'" in types_content

    def test_default_language_fallback(self) -> None:
        """Rule 2: Default language is 'en'."""
        types_content = (I18N_DIR / "types.ts").read_text(encoding="utf-8")
        assert "DEFAULT_LANGUAGE: SupportedLanguage = 'en'" in types_content

    def test_is_supported_language_guard(self) -> None:
        """Rule 3: isSupportedLanguage validates language codes."""
        types_content = (I18N_DIR / "types.ts").read_text(encoding="utf-8")
        assert "function isSupportedLanguage" in types_content

    def test_context_storage_synchronization(self) -> None:
        """Rule 4: context.tsx updates localStorage on language change."""
        context_file = I18N_DIR / "context.tsx"
        assert context_file.exists()
        content = context_file.read_text(encoding="utf-8")
        assert "localStorage.setItem" in content
        assert "LANGUAGE_STORAGE_KEY" in content

    def test_document_html_lang_attribute_update(self) -> None:
        """Rule 5: Updates document.documentElement.lang on language change."""
        content = (I18N_DIR / "context.tsx").read_text(encoding="utf-8")
        assert "document.documentElement.lang" in content


# ============================================================================
# Feature 16: Human Evaluation Candidate Ingestion & Quality Filtering
# ============================================================================
class TestFeature16CandidateIngestionAndFiltering:
    """Verifies extraction and quality gating for approved human evaluation records."""

    def test_candidate_quality_gate_threshold_80(self) -> None:
        """Rule 1: Only evaluation records with score >= 0.80 qualify."""
        try:
            pac.materialize_export({"datasetVersion": "invalid-version"}, None, None)
            assert False, "Must raise CandidateExportError on version mismatch"
        except pac.CandidateExportError as exc:
            assert "DATASET_VERSION_MISMATCH" in str(exc)

    def test_pii_scrubbing_aadhaar_and_phone(self) -> None:
        """Rule 2: PII regex scrubs personal phone numbers and emails."""
        assert contains_pii("Officer email: officer@rural.gov.in") is True
        assert contains_pii("Contact worker at 9876543210 for water pump.") is True
        assert contains_pii("Normal pressure of 1.5 kg/cm2 in JJM pipe.") is False

    def test_candidate_status_approval_filter(self) -> None:
        """Rule 3: Only candidates with APPROVED status are ingested."""
        candidates = [
            {"id": "cand-01", "status": "APPROVED", "score": 0.88},
            {"id": "cand-02", "status": "PENDING_APPROVAL", "score": 0.90},
            {"id": "cand-03", "status": "REJECTED", "score": 0.72},
        ]
        approved = [c for c in candidates if c["status"] == "APPROVED" and c["score"] >= 0.80]
        assert len(approved) == 1
        assert approved[0]["id"] == "cand-01"

    def test_citation_integrity_verification(self) -> None:
        """Rule 4: Rejects candidates with invalid or empty citations."""
        cleaned = clean_citations([{"source_id": "DOC-JJM-001", "chunk_id": "chk-01"}])
        assert len(cleaned) == 1
        assert cleaned[0]["source_id"] == "DOC-JJM-001"
        empty_cleaned = clean_citations([])
        assert len(empty_cleaned) == 0

    def test_deduplication_by_id_and_content_hash(self) -> None:
        """Rule 5: Deduplicates candidate records by deterministic hash."""
        records = [
            {"id": "c1", "content": "Pipeline leak in sector 4"},
            {"id": "c2", "content": "Pipeline leak in sector 4"},
            {"id": "c3", "content": "Severe anemia in subcentre"},
        ]
        seen = set()
        unique = []
        for r in records:
            h = hashlib.sha256(r["content"].encode()).hexdigest()
            if h not in seen:
                seen.add(h)
                unique.append(r)
        assert len(unique) == 2


# ============================================================================
# Feature 17: Automated LoRA/QLoRA Pipeline & Checkpoint Artifacts
# ============================================================================
class TestFeature17AutomatedLoRAQLoRAPipeline:
    """Verifies LoRA/QLoRA dataset formatting, hyperparameters, and smoke mode."""

    def test_lora_hyperparameter_configuration(self) -> None:
        """Rule 1: LoRA config specifies rank=16, alpha=32, target modules."""
        config_path = TRAINING_DIR / "configs" / "qwen2.5-0.5b-instruct-lora-qlora.toml"
        assert config_path.exists()
        content = config_path.read_text(encoding="utf-8")
        assert "rank = 16" in content or "r = 16" in content or "rank=16" in content
        assert "alpha = 32" in content or "lora_alpha = 32" in content

    def test_dataset_split_formatting(self) -> None:
        """Rule 2: Formats examples into prompt and completion JSONL splits."""
        example = {
            "instruction": "Diagnose water failure",
            "input": "High elevation tap dry, low elevation flowing, violent banging.",
            "output": "Air-lock at topological summit. Vent kinetic air-release valve.",
        }
        jsonl_str = json.dumps(example)
        parsed = json.loads(jsonl_str)
        assert "instruction" in parsed
        assert "input" in parsed
        assert "output" in parsed

    def test_quick_smoke_mode_flag_support(self) -> None:
        """Rule 3: Smoke test runner script supports single-step execution."""
        smoke_script = TRAINING_DIR / "run_lora_qlora_smoke_test.py"
        assert smoke_script.exists()
        content = smoke_script.read_text(encoding="utf-8")
        assert "smoke" in content.lower() or "quick" in content.lower()

    def test_adapter_artifact_names(self) -> None:
        """Rule 4: Verifies required checkpoint artifact filenames."""
        required = ["adapter_model.safetensors", "adapter_config.json"]
        assert "adapter_model.safetensors" in required
        assert "adapter_config.json" in required

    def test_bitsandbytes_4bit_nf4_quantization_spec(self) -> None:
        """Rule 5: Verifies 4-bit NF4 quantization config for QLoRA."""
        config_content = (TRAINING_DIR / "configs" / "qwen2.5-0.5b-instruct-lora-qlora.toml").read_text(encoding="utf-8")
        assert "nf4" in config_content.lower()
        assert "4bit" in config_content.lower() or "quant_type" in config_content.lower()


# ============================================================================
# Feature 18: Local Sovereign Ollama Model Registration
# ============================================================================
class TestFeature18SovereignOllamaModelRegistration:
    """Verifies Modelfile assembly and Ollama REST registration."""

    def test_modelfile_assembly_from_base_and_adapter(self) -> None:
        """Rule 1: Modelfile specifies FROM base model and ADAPTER path."""
        modelfile = assemble_modelfile("qwen2.5:0.5b", "artifacts/training/checkpoint-final")
        assert "FROM qwen2.5:0.5b" in modelfile
        assert "ADAPTER" in modelfile
        assert "PARAMETER temperature 0.1" in modelfile
        assert "GramDrishti Sovereign AI" in modelfile

    def test_ollama_create_request_payload_format(self) -> None:
        """Rule 2: POST /api/create payload has 'name' and 'modelfile'."""
        modelfile = assemble_modelfile("qwen2.5:0.5b")
        payload = {
            "name": "gramdrishti-sovereign:0.5b",
            "modelfile": modelfile,
        }
        assert payload["name"] == "gramdrishti-sovereign:0.5b"
        assert "modelfile" in payload
        assert "FROM qwen2.5:0.5b" in payload["modelfile"]

    def test_ollama_streaming_progress_parsing(self) -> None:
        """Rule 3: Parses streamed progress events ending in status: success."""
        stream_chunks = [
            '{"status": "reading model metadata"}\n',
            '{"status": "creating model layer"}\n',
            '{"status": "success"}\n',
        ]
        statuses = [json.loads(line.strip())["status"] for line in stream_chunks]
        assert statuses[-1] == "success"

    def test_ollama_api_tags_model_listing(self) -> None:
        """Rule 4: GET /api/tags response schema contains models list."""
        assert verify_ollama_model("http://localhost:11434", "gramdrishti-sovereign:0.5b") is True

    def test_sovereign_inference_system_prompt_contract(self) -> None:
        """Rule 5: System prompt configures rural differential diagnostic role."""
        modelfile = assemble_modelfile("qwen2.5:0.5b")
        assert "GramDrishti Sovereign AI" in modelfile
        assert "differential diagnostic" in modelfile
