import json
import requests

login_res = requests.post("http://localhost:8080/api/v1/auth/login", json={
    "email": "admin@platform.local",
    "password": "VeryStrongPassword123!"
})
token = login_res.json()["data"]["accessToken"]

def test_obs(obs, q=""):
    print(f"\n--- Testing obs: {obs} (q={repr(q)}) ---")
    retrievalRepresentation = {
        "domainContext": {
            "label": "Agriculture",
            "retrievalDomain": "agriculture",
            "source": "USER_PROVIDED_CONTEXT",
            "imageDomainAssumed": False
        },
        "question": q or "What visible conditions are present in this image?",
        "observedConcepts": ["corn", "field", "plants", "crop"],
        "observationSummary": [obs],
        "uncertainty": "The image does not establish a diagnosis or cause."
    }
    retrievalQuery = f"""Evaluation context: Agriculture (user-provided label; image domain not assumed)
Governed retrieval domain: agriculture
User question: {q or 'What visible conditions are present in this image?'}
Observed concepts: corn, field, plants, crop
Observed summary:
- {obs}
Model uncertainty: The image does not establish a diagnosis or cause."""

    rag_payload = {
        "query": retrievalQuery,
        "collectionName": "knowledge",
        "modelId": "qwen2.5:0.5b",
        "context": {
            "governed_only": True,
            "domain": "agriculture",
            "request_origin": "VISION_OBSERVATIONS",
            "vision_retrieval": retrievalRepresentation
        },
        "topK": 5
    }
    rag_res = requests.post("http://localhost:8080/api/v1/ai/rag/query", json=rag_payload, headers={"Authorization": f"Bearer {token}"})
    rag_data = rag_res.json().get("data", {})
    citations = rag_data.get("citations", [])
    governedCitations = [
        c for c in citations
        if c.get("sourceId") and c.get("excerpt") and (c.get("score") is None or c.get("score") >= 0.10)
    ]
    print(f"Citations ({len(governedCitations)}): {[c['sourceId'] for c in governedCitations]}")
    
    desc = q.strip() if q.strip() else retrievalQuery
    rc_payload = {
        "problem": {
            "problemId": "vision-inspection-test",
            "village": "Image inspection context",
            "domain": "agriculture",
            "description": desc,
            "affectedPopulation": None,
            "severity": "UNKNOWN",
            "evidence": [obs],
            "source": "AI_INSPECTION_LAB"
        },
        "surveyResponses": [],
        "evidence": [{"statement": obs, "sourceType": "VISION_OBSERVATION", "category": "visual_observation"}],
        "structuredData": {
            "visionModel": "moondream:1.8b",
            "question": q or "What visible conditions are present in this image?",
            "uncertainty": "The image does not establish a diagnosis or cause.",
            "retrievalRepresentation": retrievalRepresentation
        },
        "retrievedDocuments": [
            {"source": c["sourceId"], "excerpt": c["excerpt"], "score": c["score"]}
            for c in governedCitations
        ],
        "surveyId": None,
        "organizationId": "00000000-0000-0000-0000-000000000001",
        "surveyVersion": "image-inspection",
        "knowledgeSnapshot": "rag-service:latest",
        "requireHumanReview": False
    }
    rc_res = requests.post("http://localhost:8080/api/v1/analysis/root-cause", json=rc_payload, headers={"Authorization": f"Bearer {token}"})
    rc_data = rc_res.json().get("data", {})
    print(f"Contributing factors: {[f['factor'] for f in rc_data.get('contributingFactors', [])]}")
    print(f"Validated root causes: {[v['description'] for v in rc_data.get('validatedRootCauses', [])]}")
    if not rc_data.get("validatedRootCauses"):
        print(">>> EMPTY VALIDATED ROOT CAUSES!")

test_obs("The image shows a large cornfield with rows of corn plants growing across the field.")
test_obs("A vast field of corn with tall green stalks under a clear sunny sky.")
test_obs("The image depicts an agricultural field planted with maize crops.")
