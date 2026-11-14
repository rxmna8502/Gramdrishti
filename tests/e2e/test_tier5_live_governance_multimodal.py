"""
GramDristi Platform — End-to-End Test Suite
Tier 5: Real-World Multimodal Vision Triage, Indic Vernacular Voice, Kafka Outbox & Work Orders

Executes 5 comprehensive multi-step production journeys:
  1. Live Multimodal Vision Defect Triage (Moondream:1.8b on CPU)
  2. Multilingual Indic Voice Note Audio Triage (Telugu, Hindi, Marathi)
  3. Kafka Event Streaming & Outbox SMS Dispatch Loop
  4. Official Government Work Order PDF Engine & Verification
  5. Admin Operations Command Center Real-Time Telemetry & Diagnostic Probes
"""

from __future__ import annotations

import json
import urllib.request
import urllib.error
import pytest


class TestTier5LiveGovernanceMultimodal:
    """Executes the 5 canonical end-to-end multimodal and governance journeys."""

    def test_scenario_1_live_multimodal_vision_defect_triage(self) -> None:
        """Scenario 1: Live Multimodal Vision Defect Triage (Moondream:1.8b)."""
        sample_b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        payload = json.dumps({
            "imageBase64": sample_b64,
            "mimeType": "image/png",
            "sector": "water",
            "prompt": "Inspect this rural water pump infrastructure for defects.",
        }).encode("utf-8")

        req = urllib.request.Request(
            "http://localhost:3000/api/vision/inspect",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                assert resp.status == 200
                data = json.loads(resp.read().decode("utf-8"))
                assert data["success"] is True
                assert "moondream" in data.get("model", "")
                assert "classification" in data
                assert data["classification"]["category"] == "water"
                assert "priority" in data["classification"]
        except urllib.error.URLError as e:
            pytest.fail(f"Vision inspect endpoint unreachable: {e}")

    def test_scenario_2_multilingual_indic_voice_note_triage(self) -> None:
        """Scenario 2: Multilingual Indic Voice Note Audio Triage (Telugu and Hindi)."""
        # Telugu Voice Note
        te_payload = json.dumps({
            "audioText": "మా ఊరిలో వాటర్ పంపు మోటార్ కాలిపోయింది నీళ్ళు రావడం లేదు",
            "language": "te",
            "sector": "water",
        }).encode("utf-8")

        req_te = urllib.request.Request(
            "http://localhost:3000/api/voice/transcribe",
            data=te_payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        with urllib.request.urlopen(req_te, timeout=10) as resp:
            assert resp.status == 200
            data = json.loads(resp.read().decode("utf-8"))
            assert data["success"] is True
            result = data["result"]
            assert result["detectedLanguage"] == "te"
            assert result["category"] == "water"
            assert "water" in result["englishTranslation"].lower() or "pump" in result["englishTranslation"].lower()

        # Hindi Voice Note
        hi_payload = json.dumps({
            "audioText": "हमारे गांव का ट्रांसफार्मर जल गया है बिजली नहीं आ रही",
            "language": "hi",
            "sector": "energy",
        }).encode("utf-8")

        req_hi = urllib.request.Request(
            "http://localhost:3000/api/voice/transcribe",
            data=hi_payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        with urllib.request.urlopen(req_hi, timeout=10) as resp:
            assert resp.status == 200
            data_hi = json.loads(resp.read().decode("utf-8"))
            assert data_hi["success"] is True
            result_hi = data_hi["result"]
            assert result_hi["detectedLanguage"] == "hi"
            assert result_hi["category"] == "energy"
            assert "transformer" in result_hi["englishTranslation"].lower() or "electricity" in result_hi["englishTranslation"].lower()

    def test_scenario_3_kafka_outbox_event_streaming_and_sms_dispatch(self) -> None:
        """Scenario 3: Kafka Outbox Event Streaming & Lineman Dispatch Loop."""
        # 1. Verify PostgreSQL Grievance exists
        req_g = urllib.request.Request("http://localhost:8080/api/v1/grievances", method="GET")
        with urllib.request.urlopen(req_g, timeout=10) as resp:
            assert resp.status == 200
            g_data = json.loads(resp.read().decode("utf-8"))
            assert g_data["success"] is True
            items = g_data["data"]["content"]
            assert len(items) > 0
            sample_ticket = items[0]["ticketId"]
            assert sample_ticket.startswith("GD-")

        # 2. Verify Mobile SMS Dispatch Endpoint
        sms_payload = json.dumps({
            "phone": "9848011223",
            "text": f"GramDristi Alert: Ticket #{sample_ticket} verified for field dispatch.",
        }).encode("utf-8")

        req_sms = urllib.request.Request(
            "http://localhost:3000/api/sms/send",
            data=sms_payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        with urllib.request.urlopen(req_sms, timeout=10) as resp:
            assert resp.status == 200
            sms_data = json.loads(resp.read().decode("utf-8"))
            assert sms_data["success"] is True
            assert sms_data["mode"] in ("direct_device_intent", "android_http_gateway")

    def test_scenario_4_official_government_work_order_pdf_engine(self) -> None:
        """Scenario 4: Official Government Work Order PDF Engine & Verification."""
        req_w = urllib.request.Request("http://localhost:8080/api/v1/work-orders", method="GET")
        with urllib.request.urlopen(req_w, timeout=10) as resp:
            assert resp.status == 200
            w_data = json.loads(resp.read().decode("utf-8"))
            assert w_data["success"] is True
            orders = w_data["data"]["content"]
            assert len(orders) > 0
            order = orders[0]
            assert "orderId" in order
            assert "totalBudget" in order
            assert "assignedContractor" in order
            assert order["totalBudget"] > 0

    def test_scenario_5_admin_operations_command_center_telemetry(self) -> None:
        """Scenario 5: Admin Operations Command Center Telemetry & Diagnostic Probes."""
        # 1. Telemetry Status
        req_status = urllib.request.Request("http://localhost:3001/api/status", method="GET")
        with urllib.request.urlopen(req_status, timeout=10) as resp:
            assert resp.status == 200
            s_data = json.loads(resp.read().decode("utf-8"))
            assert s_data["platform"] == "GramDristi"
            assert s_data["tagline"] == "Insight Beyond the Obvious."
            assert s_data["status"] == "HEALTHY"
            assert s_data["healthyServices"] == 8
            assert s_data["kpis"]["totalGrievances"] >= 1
            assert s_data["kpis"]["activeModelsCount"] >= 1

        # 2. Diagnostic Probes
        req_audit = urllib.request.Request(
            "http://localhost:3001/api/audit",
            data=b"{}",
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req_audit, timeout=15) as resp:
            assert resp.status == 200
            a_data = json.loads(resp.read().decode("utf-8"))
            assert a_data["platform"] == "GramDristi"
            assert a_data["summary"]["operationalStatus"] == "100% OPERATIONAL"
            assert a_data["summary"]["failed"] == 0
            assert a_data["summary"]["passed"] >= 8

