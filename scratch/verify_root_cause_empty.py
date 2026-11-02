import requests

login_res = requests.post("http://localhost:8080/api/v1/auth/login", json={
    "email": "admin@platform.local",
    "password": "VeryStrongPassword123!"
})
token = login_res.json()["data"]["accessToken"]

obs = "In this image, there is a large cornfield with rows of corn plants growing under a clear sky."

# RAG query
rag_payload = {
    "query": f"Evaluation context: Agriculture\nObserved summary:\n- {obs}",
    "collectionName": "knowledge",
    "modelId": "qwen2.5:0.5b",
    "context": {"governed_only": True, "domain": "agriculture"},
    "topK": 5
}
rag_res = requests.post("http://localhost:8080/api/v1/ai/rag/query", json=rag_payload, headers={"Authorization": f"Bearer {token}"})
citations = rag_res.json().get("data", {}).get("citations", [])

rc_payload = {
    "problem": {
        "problemId": "vision-inspection-test",
        "village": "Image inspection context",
        "domain": "agriculture",
        "description": "What visible crop condition is present in this cornfield?",
        "affectedPopulation": None,
        "severity": "UNKNOWN",
        "evidence": [obs],
        "source": "AI_INSPECTION_LAB"
    },
    "surveyResponses": [],
    "evidence": [{"statement": obs, "sourceType": "VISION_OBSERVATION", "category": "visual_observation"}],
    "structuredData": {"visionModel": "moondream:1.8b"},
    "retrievedDocuments": [
        {"source": c["sourceId"], "excerpt": c["excerpt"], "score": c["score"]}
        for c in citations if c.get("sourceId") and c.get("excerpt")
    ],
    "organizationId": "00000000-0000-0000-0000-000000000001",
    "surveyVersion": "image-inspection",
    "knowledgeSnapshot": "rag-service:latest",
    "requireHumanReview": False
}
rc_res = requests.post("http://localhost:8080/api/v1/analysis/root-cause", json=rc_payload, headers={"Authorization": f"Bearer {token}"})
rc_data = rc_res.json().get("data", {})
for c in rc_data.get("candidateRootCauses", []):
    print("Candidate:", c["description"])
    print("  confidence:", c["confidence"])
    print("  supportingFacts:", c.get("supportingFacts"))
    print("  supportingEvidence:", c.get("supportingEvidence"))
    print("  contradictingEvidence:", c.get("contradictingEvidence"))

print("\nAll observed facts:")
for f in rc_data.get("observedFacts", []):
    print(f"  [{f['factId']}] ({f['sourceType']}): {f['statement'][:70]}...")
