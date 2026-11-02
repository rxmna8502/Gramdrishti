"""
Purpose: Verifies multi-domain institutional differential diagnostic knowledge base ingestion,
retrieval precision, explicit negative constraints enforcement, and Notion offline resilience.

Domains covered:
  1. Drinking Water & Sanitation (JJM pipeline leak vs air-lock, Fluoride/Arsenic FTK & media exhaustion, Chlorination standards)
  2. Rural Healthcare (PHC essential drug stockouts, Maternal anemia tracking, Waterborne outbreak surveillance)
  3. Rural Energy & Livelihood (Solar microgrid inverter diagnostics, MGNREGA 4-stage wage delay trees & ERR codes)

Resilience & Expiration (Nov 4, 2026):
  Verifies that Notion dual-sync failure or subscription expiration does NOT crash ingestion or retrieval,
  and local vector storage remains fully operational.
"""

from __future__ import annotations

import json
import urllib.error
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from rag_service.main import app, knowledge_store
from scripts.ingest_differential_knowledge import (
    ingest_all,
    ingest_document_to_rag,
    load_guidelines,
    sync_guideline_to_notion,
)

GUIDELINES_DIR = Path(__file__).resolve().parent.parent.parent.parent / "config" / "guidelines"


@pytest.fixture(autouse=True)
def reset_store() -> None:
    """Reset knowledge store before each test to guarantee test isolation."""
    knowledge_store.reset()


def test_differential_guidelines_load_and_validate() -> None:
    """Verify that all authored institutional guidelines exist and pass strict schema validation."""
    guidelines = load_guidelines(GUIDELINES_DIR)
    assert len(guidelines) >= 3, f"Expected at least 3 guidelines, found {len(guidelines)}"

    doc_ids = {doc["document_id"] for doc in guidelines}
    assert "DOC-JJM-001" in doc_ids
    assert "DOC-HEALTH-001" in doc_ids
    assert "DOC-ENERGY-001" in doc_ids

    domains = {doc["domain"] for doc in guidelines}
    assert "water_sanitation" in domains
    assert "rural_healthcare" in domains
    assert "rural_energy_livelihood" in domains

    for doc in guidelines:
        assert doc["approved_source"] is True
        assert len(doc["title"]) > 10
        assert len(doc["source"]) > 5
        assert len(doc["publisher"]) > 5
        assert len(doc["text"]) > 500
        assert len(doc.get("differential_rules", [])) >= 2
        assert len(doc.get("negative_constraints", [])) >= 2
        assert len(doc.get("quantitative_thresholds", {})) >= 3


def test_ingest_all_differential_guidelines_into_rag() -> None:
    """Verify ingestion of all guidelines into RAG service via TestClient and assert chunking & embeddings."""
    client = TestClient(app)
    guidelines = load_guidelines(GUIDELINES_DIR)

    for doc in guidelines:
        resp = client.post(
            "/v1/documents",
            json={
                "document_id": doc["document_id"],
                "title": doc["title"],
                "source": doc["source"],
                "source_url": doc.get("source_url"),
                "publisher": doc["publisher"],
                "publication_date": doc.get("publication_date"),
                "document_version": doc.get("document_version", "1.0.0"),
                "language": doc.get("language", "en"),
                "domain": doc["domain"],
                "document_type": "guideline",
                "approved_source": True,
                "text": doc["text"],
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["document_id"] == doc["document_id"]
        assert data["chunk_count"] >= 3
        assert data["embedding_dimension"] == 96

    assert len(knowledge_store.documents) == 3
    assert len(knowledge_store.chunks) >= 12

    # Verify embeddings are non-zero 96-dim unit vectors
    for chunk in knowledge_store.chunks.values():
        assert len(chunk.embedding) == 96
        norm = sum(x * x for x in chunk.embedding)
        assert 0.95 <= norm <= 1.05


def test_repeated_ingestion_is_idempotent() -> None:
    """Verify that repeated ingestion of identical documents does not duplicate chunks."""
    client = TestClient(app)
    guidelines = load_guidelines(GUIDELINES_DIR)
    target = guidelines[0]

    payload = {
        "document_id": target["document_id"],
        "title": target["title"],
        "source": target["source"],
        "publisher": target["publisher"],
        "domain": target["domain"],
        "approved_source": True,
        "text": target["text"],
    }

    first = client.post("/v1/documents", json=payload)
    assert first.status_code == 200
    chunk_count_1 = first.json()["chunk_count"]

    second = client.post("/v1/documents", json=payload)
    assert second.status_code == 200
    chunk_count_2 = second.json()["chunk_count"]

    assert chunk_count_1 == chunk_count_2
    assert len(knowledge_store.documents) == 1


def _populate_knowledge_store() -> None:
    """Helper to populate knowledge store with all 3 domain guidelines."""
    client = TestClient(app)
    for doc in load_guidelines(GUIDELINES_DIR):
        client.post(
            "/v1/documents",
            json={
                "document_id": doc["document_id"],
                "title": doc["title"],
                "source": doc["source"],
                "publisher": doc["publisher"],
                "domain": doc["domain"],
                "approved_source": True,
                "text": doc["text"],
            },
        )


def test_differential_retrieval_water_sanitation() -> None:
    """Verify differential retrieval for Drinking Water & Sanitation (JJM leaks vs air-lock, Fluoride/Arsenic)."""
    _populate_knowledge_store()
    client = TestClient(app)

    # 1. Pipeline leak vs air-lock
    resp = client.post(
        "/v1/search",
        json={
            "query": "physical pipeline leak vs air-lock air-valve failure acoustic hiss water hammer",
            "top_k": 3,
            "filters": {"domain": "water_sanitation"},
        },
    )
    assert resp.status_code == 200
    citations = resp.json()["citations"]
    assert citations
    assert citations[0]["document_id"] == "DOC-JJM-001"
    matched_text = " ".join(f"{c['section']} {c['excerpt']}".lower() for c in citations)
    assert "air-lock" in matched_text or "air-valve" in matched_text
    assert "kinetic air-release" in matched_text or "acoustic" in matched_text

    # 2. Fluoride and Arsenic quantitative limits & media exhaustion
    resp_chem = client.post(
        "/v1/search",
        json={
            "query": "fluoride 1.5 mg/L arsenic 0.01 mg/L activated alumina exhaustion caustic soda co-precipitation",
            "top_k": 3,
            "filters": {"domain": "water_sanitation"},
        },
    )
    assert resp_chem.status_code == 200
    citations_chem = resp_chem.json()["citations"]
    assert citations_chem
    assert citations_chem[0]["document_id"] == "DOC-JJM-001"
    matched_chem = " ".join(c["excerpt"] for c in citations_chem)
    assert "1.5 mg/L" in matched_chem
    assert "0.01 mg/L" in matched_chem
    assert "Activated alumina" in matched_chem or "activated alumina" in matched_chem

    # 3. Breakpoint chlorination standards
    resp_chlor = client.post(
        "/v1/search",
        json={
            "query": "breakpoint chlorination free residual chlorine 0.2 0.5 mg/L contact time 30 minutes",
            "top_k": 3,
            "filters": {"domain": "water_sanitation"},
        },
    )
    assert resp_chlor.status_code == 200
    citations_chlor = resp_chlor.json()["citations"]
    assert citations_chlor
    matched_chlor = " ".join(c["excerpt"] for c in citations_chlor)
    assert "0.2" in matched_chlor and "0.5" in matched_chlor


def test_differential_retrieval_rural_healthcare() -> None:
    """Verify differential retrieval for Rural Healthcare (PHC stockouts, Maternal anemia, IDSP outbreak)."""
    _populate_knowledge_store()
    client = TestClient(app)

    # 1. PHC stockouts and cold-chain failure
    resp_stockout = client.post(
        "/v1/search",
        json={
            "query": "PHC essential drug stockouts DVDMS indenting delay supplier default ILR cold-chain failure 8°C oxytocin",
            "top_k": 3,
            "filters": {"domain": "rural_healthcare"},
        },
    )
    assert resp_stockout.status_code == 200
    citations = resp_stockout.json()["citations"]
    assert citations
    assert citations[0]["document_id"] == "DOC-HEALTH-001"
    matched_stock = " ".join(c["excerpt"].lower() for c in citations)
    assert "dvdms" in matched_stock or "stockout" in matched_stock
    assert "oxytocin" in matched_stock or "cold-chain" in matched_stock

    # 2. Maternal Anemia Mukt Bharat tracking & hemoglobinopathies
    resp_anemia = client.post(
        "/v1/search",
        json={
            "query": "Anemia Mukt Bharat maternal anemia severe 7.0 g/dL nutritional iron deficiency vs sickle cell thalassemia",
            "top_k": 3,
            "filters": {"domain": "rural_healthcare"},
        },
    )
    assert resp_anemia.status_code == 200
    citations_anemia = resp_anemia.json()["citations"]
    assert citations_anemia
    assert citations_anemia[0]["document_id"] == "DOC-HEALTH-001"
    matched_anemia = " ".join(c["excerpt"] for c in citations_anemia)
    assert "11.0" in matched_anemia or "7.0" in matched_anemia
    assert "Sickle Cell" in matched_anemia or "ferritin" in matched_anemia

    # 3. IDSP outbreak detection
    resp_idsp = client.post(
        "/v1/search",
        json={
            "query": "IDSP Form S Form P clustering acute diarrhoeal disease ADD suspected cholera rice-water stools",
            "top_k": 3,
            "filters": {"domain": "rural_healthcare"},
        },
    )
    assert resp_idsp.status_code == 200
    citations_idsp = resp_idsp.json()["citations"]
    assert citations_idsp
    matched_idsp = " ".join(c["excerpt"] for c in citations_idsp)
    assert "IDSP" in matched_idsp or "ADD" in matched_idsp
    assert "cholera" in matched_idsp.lower()


def test_differential_retrieval_rural_energy_livelihood() -> None:
    """Verify differential retrieval for Rural Energy & Livelihood (Solar inverters & MGNREGA wage delays)."""
    _populate_knowledge_store()
    client = TestClient(app)

    # 1. Solar inverter faults & battery failure modes
    resp_solar = client.post(
        "/v1/search",
        json={
            "query": "solar microgrid inverter DC bus undervoltage F01 MPPT collapse F02 lead-acid sulfation LiFePO4 cell imbalance",
            "top_k": 3,
            "filters": {"domain": "rural_energy_livelihood"},
        },
    )
    assert resp_solar.status_code == 200
    citations_solar = resp_solar.json()["citations"]
    assert citations_solar
    assert citations_solar[0]["document_id"] == "DOC-ENERGY-001"
    matched_solar = " ".join(c["excerpt"] for c in citations_solar)
    assert "F01" in matched_solar or "MPPT" in matched_solar
    assert "sulfation" in matched_solar or "LiFePO4" in matched_solar

    # 2. MGNREGA 4-stage workflow and ERR rejection codes
    resp_mgnrega = client.post(
        "/v1/search",
        json={
            "query": "MGNREGA wage delay Stage 1 muster roll MB entry Stage 2 FTO NeFMS ERR-01 ERR-02 ERR-03 ERR-04",
            "top_k": 3,
            "filters": {"domain": "rural_energy_livelihood"},
        },
    )
    assert resp_mgnrega.status_code == 200
    citations_mgnrega = resp_mgnrega.json()["citations"]
    assert citations_mgnrega
    assert citations_mgnrega[0]["document_id"] == "DOC-ENERGY-001"
    matched_mgnrega = " ".join(c["excerpt"] for c in citations_mgnrega)
    assert "ERR-01" in matched_mgnrega or "Stage 1" in matched_mgnrega
    assert "FTO" in matched_mgnrega or "GRS" in matched_mgnrega


def test_negative_constraints_explicitly_enforced() -> None:
    """Verify that queries touching prohibited actions return explicit negative constraint rules."""
    _populate_knowledge_store()
    client = TestClient(app)

    # 1. Negative constraint: Chlorine disinfection has ZERO efficacy against fluoride/arsenic
    resp_water = client.post(
        "/v1/search",
        json={
            "query": "chlorine disinfection efficacy against fluoride arsenic sand filter fluoride removal negative constraint",
            "top_k": 3,
            "filters": {"domain": "water_sanitation"},
        },
    )
    assert resp_water.status_code == 200
    text_water = " ".join(c["excerpt"] for c in resp_water.json()["citations"])
    assert "ZERO efficacy against chemical contaminants" in text_water
    assert "must NEVER be deployed for fluoride removal" in text_water
    assert "sand filters" in text_water.lower()

    # 2. Negative constraint: Never treat severe maternal anemia solely with oral IFA; referral mandatory
    resp_health = client.post(
        "/v1/search",
        json={
            "query": "treat severe maternal anemia oral IFA Sub-Centre empiric iron hemolytic anemia negative constraint",
            "top_k": 3,
            "filters": {"domain": "rural_healthcare"},
        },
    )
    assert resp_health.status_code == 200
    text_health = " ".join(c["excerpt"] for c in resp_health.json()["citations"])
    assert "NEVER treat severe maternal anemia" in text_health
    assert "MANDATORY" in text_health or "FRU" in text_health
    assert "NEVER administer iron supplements empirically in patients with known or suspected hemolytic anemia" in text_health

    # 3. Negative constraint: Never bypass inverter LVD; do not file central grievance for local GRS delay
    resp_energy = client.post(
        "/v1/search",
        json={
            "query": "bypass charge controller inverter Low-Voltage Disconnect LVD central grievance local GRS delay",
            "top_k": 3,
            "filters": {"domain": "rural_energy_livelihood"},
        },
    )
    assert resp_energy.status_code == 200
    text_energy = " ".join(c["excerpt"] for c in resp_energy.json()["citations"])
    assert "NEVER bypass or jumper the solar charge controller or inverter Low-Voltage Disconnect" in text_energy
    assert "DO NOT file an administrative grievance alleging Central Government fund exhaustion" in text_energy


def test_notion_offline_tolerance_network_error() -> None:
    """Verify that Notion network errors (offline mode) log warnings and degrade gracefully without crashing."""
    guidelines = load_guidelines(GUIDELINES_DIR)
    doc = guidelines[0]

    # Mock urllib.request.urlopen to raise a network connection error
    with patch("urllib.request.urlopen", side_effect=urllib.error.URLError("Connection refused [Simulated Offline]")):
        result = sync_guideline_to_notion(doc, notion_token="dummy-token-for-test")
        assert result["success"] is False
        assert result["degraded"] is True
        assert "Simulated Offline" in result["error"]


def test_notion_offline_tolerance_subscription_expired_http_402_or_403() -> None:
    """Verify that Notion subscription expiration (Nov 4, 2026 / HTTP 402/403) degrades gracefully."""
    guidelines = load_guidelines(GUIDELINES_DIR)
    doc = guidelines[1]

    http_error = urllib.error.HTTPError(
        url="https://api.notion.com/v1/pages",
        code=402,
        msg="Payment Required - Notion Subscription Expired",
        hdrs={},  # type: ignore[arg-type]
        fp=MagicMock(read=lambda: b'{"object":"error","status":402,"message":"Subscription expired"}'),
    )

    with patch("urllib.request.urlopen", side_effect=http_error):
        result = sync_guideline_to_notion(doc, notion_token="dummy-token")
        assert result["success"] is False
        assert result["degraded"] is True
        assert "402" in result["error"]


def test_notion_sync_without_token_skips_gracefully() -> None:
    """Verify that if no token is configured, Notion sync skips without raising an exception."""
    guidelines = load_guidelines(GUIDELINES_DIR)
    doc = guidelines[2]

    with patch("scripts.ingest_differential_knowledge.get_notion_token", return_value=""):
        result = sync_guideline_to_notion(doc, notion_token=None)
        assert result["success"] is False
        assert result["degraded"] is True
        assert result["reason"] == "NO_TOKEN"


def test_rag_query_end_to_end_grounded_answer() -> None:
    """Verify end-to-end /v1/query returns supported RAG answer with validated citations."""
    _populate_knowledge_store()
    client = TestClient(app)

    response = client.post(
        "/v1/query",
        json={
            "query": "What are the quantitative limits for fluoride and arsenic under BIS standards?",
            "top_k": 3,
            "filters": {"domain": "water_sanitation"},
            "require_citations": True,
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["support_status"] == "SUPPORTED"
    assert body["citation_validation_status"] == "VALIDATED"
    assert len(body["citations"]) >= 1
    assert body["citations"][0]["document_id"] == "DOC-JJM-001"
    assert "1.5 mg/L" in body["citations"][0]["excerpt"] or "0.01 mg/L" in body["citations"][0]["excerpt"]
