"""
Adversarial Stress Test Suite for PWA Offline Bridge and Multilingual Localization.
Author: challenger_r2_2 (EMPIRICAL CHALLENGER)
Integrity Mode: Empirical Stress Testing & Fault Injection
"""

from __future__ import annotations

import base64
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
PWA_SCRIPT = REPO_ROOT / "apps" / "web-portal" / "scripts" / "pwa_offline_bridge.ts"

# Ensure tests/e2e is importable
sys.path.insert(0, str(REPO_ROOT))
from tests.e2e.pwa_bridge import PWAOfflineBridge


# ==============================================================================
# Helper to execute TS localization directly
# ==============================================================================

def run_ts_eval(code: str) -> Any:
    """Executes TypeScript code snippet inside apps/web-portal context using tsx."""
    npx_bin = "npx.cmd" if sys.platform == "win32" else "npx"
    wrapped_code = f"""
    import {{ translate, getLocalizedDomain, dictionaries, en, hi, te, mr, CANONICAL_DOMAINS }} from './src/app/i18n';
    async function run() {{
        {code}
    }}
    run().then(res => console.log(JSON.stringify(res))).catch(err => {{
        console.error(err);
        process.exit(1);
    }});
    """
    cmd = [npx_bin, "tsx", "-e", wrapped_code]
    res = subprocess.run(
        cmd,
        cwd=str(REPO_ROOT / "apps" / "web-portal"),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if res.returncode != 0:
        raise RuntimeError(f"TS eval failed ({res.returncode}):\n{res.stderr}\n{res.stdout}")
    output_lines = [l.strip() for l in res.stdout.strip().splitlines() if l.strip()]
    for line in reversed(output_lines):
        if (line.startswith("{") and line.endswith("}")) or (line.startswith("[") and line.endswith("]")) or line.startswith('"'):
            return json.loads(line)
    return res.stdout.strip()


# ==============================================================================
# Section 1: PWA Offline Bridge Concurrency & Mutex Locking
# ==============================================================================

class TestPWABridgeMutexStress:
    """Empirical adversarial stress testing of SyncMutex via PWAOfflineBridge."""

    @pytest.fixture(autouse=True)
    def setup_bridge(self):
        self.bridge = PWAOfflineBridge()
        self.bridge.reset()
        yield
        self.bridge.reset()

    def test_mutex_concurrency_low(self):
        """Verify mutex under 10 concurrent requests."""
        res = self.bridge.test_mutex(concurrency=10)
        assert res["acquired"] == 1, f"Expected 1 acquired, got {res['acquired']}"
        assert res["rejected"] == 9, f"Expected 9 rejected, got {res['rejected']}"

    def test_mutex_concurrency_high(self):
        """Verify mutex under 50 concurrent requests."""
        res = self.bridge.test_mutex(concurrency=50)
        assert res["acquired"] == 1, f"Expected 1 acquired, got {res['acquired']}"
        assert res["rejected"] == 49, f"Expected 49 rejected, got {res['rejected']}"

    def test_mutex_concurrency_extreme(self):
        """Verify mutex under 100 concurrent requests."""
        res = self.bridge.test_mutex(concurrency=100)
        assert res["acquired"] == 1, f"Expected 1 acquired, got {res['acquired']}"
        assert res["rejected"] == 99, f"Expected 99 rejected, got {res['rejected']}"


# ==============================================================================
# Section 2: Network Drop Simulations Mid-Sync
# ==============================================================================

class TestPWANetworkDropResilience:
    """Simulates connection drops during offline queue synchronization."""

    @pytest.fixture(autouse=True)
    def setup_bridge(self):
        self.bridge = PWAOfflineBridge()
        self.bridge.reset()
        yield
        self.bridge.reset()

    def test_network_drop_and_recovery_cycle(self):
        """Simulate enqueuing items, dropping network mid-sync, verifying non-loss, and recovery."""
        # Enqueue 3 surveys
        s1 = self.bridge.enqueue_survey("survey-drop-01", [{"questionId": "q1", "value": "val1"}])
        s2 = self.bridge.enqueue_survey("survey-drop-02", [{"questionId": "q2", "value": "val2"}])
        s3 = self.bridge.enqueue_survey("survey-drop-03", [{"questionId": "q3", "value": "val3"}])

        # Enqueue 2 evidence records
        e1 = self.bridge.enqueue_evidence("survey-drop-01", "Photo 1", "photo1.jpg", "image/jpeg")
        e2 = self.bridge.enqueue_evidence("survey-drop-02", "Photo 2", "photo2.jpg", "image/jpeg")

        counts_before = self.bridge.get_counts()
        assert counts_before["pendingSurveys"] == 3
        assert counts_before["pendingEvidence"] == 2
        assert counts_before["totalPending"] == 5

        # 1. Attempt sync with simulate_drop=True (simulates network severance)
        flush_drop = self.bridge.flush_queue(simulate_drop=True)
        summary = flush_drop["summary"]
        assert summary["success"] is False
        assert summary["surveysSynced"] == 0
        assert summary["evidenceSynced"] == 0

        # Verify ZERO data loss: records must revert to 'pending'
        surveys_after_drop = self.bridge.get_all_surveys()
        assert len(surveys_after_drop) == 3
        for s in surveys_after_drop:
            assert s["status"] == "pending", f"Survey {s['clientSubmissionId']} has status {s['status']}"
            assert s.get("errorMessage") is not None, "Error message should be recorded"

        evidence_after_drop = self.bridge.get_all_evidence()
        assert len(evidence_after_drop) == 2
        for e in evidence_after_drop:
            assert e["status"] == "pending", f"Evidence {e['clientEvidenceId']} has status {e['status']}"

        counts_after_drop = self.bridge.get_counts()
        assert counts_after_drop["pendingSurveys"] == 3
        assert counts_after_drop["pendingEvidence"] == 2

        # 2. Network restores: simulate successful sync
        flush_recovered = self.bridge.flush_queue(simulate_drop=False, mock_status=200)
        rec_summary = flush_recovered["summary"]
        assert rec_summary["success"] is True
        assert rec_summary["surveysSynced"] == 3
        assert rec_summary["evidenceSynced"] == 2

        # Verify state in database: all marked 'synced', pending count == 0
        counts_synced = self.bridge.get_counts()
        assert counts_synced["pendingSurveys"] == 0
        assert counts_synced["pendingEvidence"] == 0
        assert counts_synced["totalPending"] == 0

        surveys_final = self.bridge.get_all_surveys()
        assert all(s["status"] == "synced" for s in surveys_final)

        evidence_final = self.bridge.get_all_evidence()
        assert all(e["status"] == "synced" for e in evidence_final)

        # 3. Clean up synced records
        cleared = self.bridge.clear_synced()
        assert cleared["cleared"]["surveysCleared"] == 3
        assert cleared["cleared"]["evidenceCleared"] == 2
        assert len(self.bridge.get_all_surveys()) == 0
        assert len(self.bridge.get_all_evidence()) == 0


# ==============================================================================
# Section 3: Binary Blob Persistence and Retrieval
# ==============================================================================

class TestPWABinaryBlobPersistence:
    """Stress tests binary blob storage, payload diversity, and rehydration."""

    @pytest.fixture(autouse=True)
    def setup_bridge(self):
        self.bridge = PWAOfflineBridge()
        self.bridge.reset()
        yield
        self.bridge.reset()

    def test_binary_blob_edge_cases(self):
        """Test zero-byte, medium JPEG, octet-stream, and 512KB binary buffers."""
        # 1. Zero-byte blob
        empty_b64 = ""
        e_empty = self.bridge.enqueue_evidence(
            survey_id="survey-blob-01",
            title="Empty Note",
            file_name="empty.txt",
            file_type="text/plain",
            evidence_id="evi-empty-001",
            base64=empty_b64,
        )
        assert e_empty["clientEvidenceId"] == "evi-empty-001"
        assert e_empty["fileSize"] == 0

        # 2. JPEG photo simulation (magic bytes FF D8 FF E0)
        jpeg_bytes = bytes([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46] + [0x42] * 200)
        jpeg_b64 = base64.b64encode(jpeg_bytes).decode("ascii")
        e_jpeg = self.bridge.enqueue_evidence(
            survey_id="survey-blob-01",
            title="Water Colorimetry",
            file_name="strip.jpg",
            file_type="image/jpeg",
            evidence_id="evi-jpeg-002",
            base64=jpeg_b64,
        )
        assert e_jpeg["fileSize"] == len(jpeg_bytes)

        # 3. Arbitrary byte octet-stream (all 256 byte values)
        octet_bytes = bytes(range(256)) * 4  # 1024 bytes
        octet_b64 = base64.b64encode(octet_bytes).decode("ascii")
        e_octet = self.bridge.enqueue_evidence(
            survey_id="survey-blob-02",
            title="Raw Sensor Dump",
            file_name="sensor.bin",
            file_type="application/octet-stream",
            evidence_id="evi-octet-003",
            base64=octet_b64,
        )
        assert e_octet["fileSize"] == 1024

        # 4. Large 512KB payload
        large_bytes = os.urandom(512 * 1024)
        large_b64 = base64.b64encode(large_bytes).decode("ascii")
        e_large = self.bridge.enqueue_evidence(
            survey_id="survey-blob-03",
            title="High-Res Inspection",
            file_name="photo_highres.png",
            file_type="image/png",
            evidence_id="evi-large-004",
            base64=large_b64,
        )
        assert e_large["fileSize"] == 512 * 1024

        # Verify all 4 records persisted in IndexedDB state
        all_evidence = self.bridge.get_all_evidence()
        assert len(all_evidence) == 4
        by_id = {e["clientEvidenceId"]: e for e in all_evidence}

        assert by_id["evi-empty-001"]["fileSize"] == 0
        assert by_id["evi-jpeg-002"]["fileSize"] == len(jpeg_bytes)
        assert by_id["evi-octet-003"]["fileSize"] == 1024
        assert by_id["evi-large-004"]["fileSize"] == 512 * 1024

        # Flush queue: verify bridge rehydrates Blobs and uploads without crashing
        res = self.bridge.flush_queue(mock_status=200)
        assert res["summary"]["success"] is True
        assert res["summary"]["evidenceSynced"] == 4
        assert res["summary"]["evidenceFailed"] == 0


# ==============================================================================
# Section 4: Multilingual Localization Engine Adversarial Probing
# ==============================================================================

class TestLocalizationEdgeCases:
    """Stress tests translate(), getLocalizedDomain(), and dictionary parity."""

    def test_empty_string_and_whitespace_keys(self):
        """Test translating empty string or whitespace keys across all 4 locales."""
        ts_code = """
        const locales = ['en', 'hi', 'te', 'mr'];
        const results = {};
        for (const loc of locales) {
            results[loc] = {
                empty: translate(loc, ''),
                spaces: translate(loc, '   '),
                dots: translate(loc, '...'),
                dotsMiddle: translate(loc, 'nav..label'),
            };
        }
        return results;
        """
        results = run_ts_eval(ts_code)
        for loc in ["en", "hi", "te", "mr"]:
            assert results[loc]["empty"] == "", f"translate({loc}, '') should return empty string"
            assert results[loc]["spaces"] == "", f"translate({loc}, '   ') should return empty string"
            assert results[loc]["dots"] == "", f"translate({loc}, '...') should return empty string"
            assert results[loc]["dotsMiddle"] == "", f"translate({loc}, 'nav..label') should return empty string"

    def test_missing_keys_and_custom_fallbacks(self):
        """Test nonexistent keys with and without custom fallback string."""
        ts_code = """
        const locales = ['en', 'hi', 'te', 'mr'];
        const results = {};
        for (const loc of locales) {
            results[loc] = {
                noFallback: translate(loc, 'non.existent.path.here'),
                withFallback: translate(loc, 'non.existent.path.here', undefined, 'Default Fallback Value'),
                withInterpolatedFallback: translate(loc, 'missing.key', { name: 'Gopal' }, 'Hello {name}'),
            };
        }
        return results;
        """
        results = run_ts_eval(ts_code)
        for loc in ["en", "hi", "te", "mr"]:
            assert results[loc]["noFallback"] == ""
            assert results[loc]["withFallback"] == "Default Fallback Value"
            assert results[loc]["withInterpolatedFallback"] == "Hello Gopal"

    def test_prototype_pollution_and_builtins(self):
        """Test key paths matching JavaScript Object prototype properties."""
        ts_code = """
        const locales = ['en', 'hi', 'te', 'mr'];
        const results = {};
        for (const loc of locales) {
            results[loc] = {
                proto: translate(loc, '__proto__'),
                constructor: translate(loc, 'constructor'),
                toString: translate(loc, 'toString'),
                valueOf: translate(loc, 'valueOf'),
            };
        }
        return results;
        """
        results = run_ts_eval(ts_code)
        for loc in ["en", "hi", "te", "mr"]:
            assert results[loc]["proto"] == ""
            assert results[loc]["constructor"] == ""
            assert results[loc]["toString"] == ""
            assert results[loc]["valueOf"] == ""

    def test_invalid_and_unknown_locales(self):
        """Test unsupported language codes falling back cleanly to English."""
        ts_code = """
        const invalidLocales = ['fr', 'de', 'es', 'zh', 'ar', '', 'unknown_xyz', null, undefined];
        const results = {};
        for (const loc of invalidLocales) {
            results[String(loc)] = {
                overview: translate(loc as any, 'nav.links.overview.label'),
                syncStatus: translate(loc as any, 'sync.status.synced'),
            };
        }
        return results;
        """
        results = run_ts_eval(ts_code)
        for loc_key, val in results.items():
            # Must fall back to English values
            assert val["overview"] == "Overview", f"Locale {loc_key} failed to fallback to English 'Overview'"
            assert val["syncStatus"] == "Synced", f"Locale {loc_key} failed to fallback to English 'Synced'"

    def test_canonical_domain_isolation(self):
        """Verify canonical domain keys are strictly preserved and distinct across all 4 locales."""
        ts_code = """
        const domains = CANONICAL_DOMAINS;
        const locales = ['en', 'hi', 'te', 'mr'];
        const matrix = {};
        for (const d of domains) {
            matrix[d] = {};
            for (const loc of locales) {
                matrix[d][loc] = getLocalizedDomain(d, loc);
            }
        }
        return { domains, matrix };
        """
        data = run_ts_eval(ts_code)
        domains = data["domains"]
        expected = ["water_sanitation", "rural_healthcare", "rural_energy_livelihood", "agriculture"]
        assert domains == expected

        matrix = data["matrix"]
        for d in expected:
            en_label = matrix[d]["en"]["label"]
            hi_label = matrix[d]["hi"]["label"]
            te_label = matrix[d]["te"]["label"]
            mr_label = matrix[d]["mr"]["label"]

            assert en_label != "", f"Domain {d} en label empty"
            assert hi_label != "", f"Domain {d} hi label empty"
            assert te_label != "", f"Domain {d} te label empty"
            assert mr_label != "", f"Domain {d} mr label empty"

            # Check scripts are distinct for non-English
            assert hi_label != en_label, f"Hindi label should not equal English for {d}"
            assert te_label != en_label, f"Telugu label should not equal English for {d}"
            assert mr_label != en_label, f"Marathi label should not equal English for {d}"

    def test_complete_leaf_key_parity_across_all_locales(self):
        """Exhaustively verify that 100% of leaf keys in English exist and are non-empty in hi, te, mr."""
        ts_code = """
        function getLeafKeys(obj: any, prefix = ''): string[] {
            let keys: string[] = [];
            for (const [k, v] of Object.entries(obj)) {
                const full = prefix ? `${prefix}.${k}` : k;
                if (v && typeof v === 'object' && !Array.isArray(v)) {
                    keys = keys.concat(getLeafKeys(v, full));
                } else {
                    keys.push(full);
                }
            }
            return keys;
        }

        const enKeys = getLeafKeys(en);
        const report = {
            totalEnKeys: enKeys.length,
            missing: { hi: [], te: [], mr: [] },
            empty: { en: [], hi: [], te: [], mr: [] },
        };

        for (const k of enKeys) {
            for (const loc of ['en', 'hi', 'te', 'mr'] as const) {
                const val = translate(loc, k);
                if (!val || val.trim().length === 0) {
                    report.empty[loc].push(k);
                }
            }
            if (!translate('hi', k)) report.missing.hi.push(k);
            if (!translate('te', k)) report.missing.te.push(k);
            if (!translate('mr', k)) report.missing.mr.push(k);
        }

        return report;
        """
        report = run_ts_eval(ts_code)
        assert report["totalEnKeys"] > 50, f"Expected > 50 keys, got {report['totalEnKeys']}"
        assert report["missing"]["hi"] == [], f"Missing keys in Hindi: {report['missing']['hi']}"
        assert report["missing"]["te"] == [], f"Missing keys in Telugu: {report['missing']['te']}"
        assert report["missing"]["mr"] == [], f"Missing keys in Marathi: {report['missing']['mr']}"

        assert report["empty"]["en"] == [], f"Empty keys in English: {report['empty']['en']}"
        assert report["empty"]["hi"] == [], f"Empty keys in Hindi: {report['empty']['hi']}"
        assert report["empty"]["te"] == [], f"Empty keys in Telugu: {report['empty']['te']}"
        assert report["empty"]["mr"] == [], f"Empty keys in Marathi: {report['empty']['mr']}"
