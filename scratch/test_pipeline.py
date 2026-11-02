import json
import urllib.request
import urllib.error

def login():
    payload = json.dumps({"email": "admin@platform.local", "password": "VeryStrongPassword123!"}).encode()
    req = urllib.request.Request("http://localhost:8080/api/v1/auth/login", data=payload, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode())["data"]["accessToken"]

token = login()
print("Logged in successfully! Token length:", len(token))

# Let's test with a simulated vision observation of a cornfield, exactly as vision model returns:
vision_observations = [
    {"description": "The image shows a large corn field with rows of green corn plants and dry soil under a clear sky.", "type": "visual_observation"}
]
vision_uncertainty = "The image does not establish a diagnosis or cause."

VISION_GROUNDING_TERMS = set([
  'crop', 'crops', 'plant', 'plants', 'leaf', 'leaves', 'foliage', 'soil',
  'pest', 'pests', 'damage', 'disease', 'water', 'waterlogged', 'dry',
  'yellow', 'brown', 'spotted', 'wilting', 'corn', 'cornfield', 'maize'
])
VISION_GROUNDING_PHRASES = [
  'dry soil', 'brown leaves', 'yellow plants', 'green plants', 'corn field', 'corn plants'
]
observedText = " ".join([o["description"] for o in vision_observations]).lower()
phrases = [p for p in VISION_GROUNDING_PHRASES if p in observedText]
words = [w for w in observedText.split() if len(w) >= 3]
terms = [t for t in words if t.rstrip("s") in VISION_GROUNDING_TERMS or t in VISION_GROUNDING_TERMS]
observedConcepts = list(set(phrases + terms))

retrievalRepresentation = {
    "domainContext": {
        "label": "Agriculture",
        "retrievalDomain": "agriculture",
        "source": "USER_PROVIDED_CONTEXT",
        "imageDomainAssumed": False
    },
    "question": "What visible crop condition is present in this cornfield?",
    "observedConcepts": observedConcepts,
    "observationSummary": [o["description"] for o in vision_observations],
    "uncertainty": vision_uncertainty
}

obs_summary = "\n".join([f"- {o['description']}" for o in vision_observations])
retrievalQuery = f"""Evaluation context: Agriculture (user-provided label; image domain not assumed)
Governed retrieval domain: agriculture
User question: What visible crop condition is present in this cornfield?
Observed concepts: {', '.join(observedConcepts)}
Observed summary:
{obs_summary}
Model uncertainty: {vision_uncertainty}"""

print("\nRetrieval Query:")
print(retrievalQuery)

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

req = urllib.request.Request(
    "http://localhost:8080/api/v1/ai/rag/query",
    data=json.dumps(rag_payload).encode(),
    headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"}
)
with urllib.request.urlopen(req) as resp:
    rag_data = json.loads(resp.read().decode())["data"]

print("\nRAG citations returned:", len(rag_data.get("citations", [])))
governedCitations = [
    c for c in rag_data.get("citations", [])
    if c.get("sourceId") and c.get("excerpt") and (c.get("score") is None or c.get("score") >= 0.10)
]
for c in governedCitations:
    print(f"  - [{c.get('sourceId')}] score={c.get('score')}: {c.get('excerpt')[:80]}...")

rc_payload = {
    "problem": {
        "problemId": "vision-inspection-test",
        "village": "Image inspection context",
        "domain": "agriculture",
        "description": "What visible crop condition is present in this cornfield?",
        "affectedPopulation": None,
        "severity": "UNKNOWN",
        "evidence": [o["description"] for o in vision_observations],
        "source": "AI_INSPECTION_LAB"
    },
    "surveyResponses": [],
    "evidence": [
        {"statement": o["description"], "sourceType": "VISION_OBSERVATION", "category": o["type"]}
        for o in vision_observations
    ],
    "structuredData": {
        "visionModel": "moondream:1.8b",
        "question": "What visible crop condition is present in this cornfield?",
        "uncertainty": vision_uncertainty,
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

req = urllib.request.Request(
    "http://localhost:8080/api/v1/analysis/root-cause",
    data=json.dumps(rc_payload).encode(),
    headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"}
)
try:
    with urllib.request.urlopen(req) as resp:
        rc_data = json.loads(resp.read().decode())["data"]
    print("\nRoot Cause Analysis Response:")
    print("Analysis ID:", rc_data.get("analysisId"))
    print("Observed facts count:", len(rc_data.get("observedFacts", [])))
    print("Contributing factors:", [f["factor"] for f in rc_data.get("contributingFactors", [])])
    print("Validated Root Causes count:", len(rc_data.get("validatedRootCauses", [])))
    for v in rc_data.get("validatedRootCauses", []):
        print("  - Validated:", v["description"], "conf=", v["confidence"])
    print("Candidate Root Causes count:", len(rc_data.get("candidateRootCauses", [])))
    for c in rc_data.get("candidateRootCauses", []):
        print("  - Candidate:", c["description"], "conf=", c["confidence"], "supp=", c.get("supportingEvidence"))
    print("Uncertainties:", [u["statement"] for u in rc_data.get("uncertainties", [])])
    print("Limitations:", rc_data.get("limitations", []))

    # 5. Recommendation generation:
    if len(rc_data.get("validatedRootCauses", [])) > 0:
        rec_payload = {
            "rootCauseAnalysisId": rc_data["analysisId"],
            "villageContext": {
                "village": rc_data["problem"]["village"],
                "domain": rc_data["problem"]["domain"],
                "problem": rc_data["problem"]["description"],
                "severity": rc_data["problem"]["severity"]
            },
            "evidence": [
                {
                    "statement": f["statement"],
                    "sourceType": f["sourceType"],
                    "category": f["category"],
                    "confidence": f["confidence"]
                }
                for f in rc_data["observedFacts"]
            ],
            "availableResources": {},
            "constraints": {
                "humanApprovalRequired": False,
                "noAutomaticExecution": False,
                "allowed_source_ids": [c["sourceId"] for c in governedCitations]
            },
            "domain": rc_data["problem"]["domain"],
            "targetPopulation": None,
            "knowledgeSnapshot": "rag-service:latest",
            "evidenceSnapshot": "vision-observations-and-governed-rag",
            "requireHumanApproval": False
        }
        rec_req = urllib.request.Request(
            "http://localhost:8080/api/v1/recommendations/generate",
            data=json.dumps(rec_payload).encode(),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"}
        )
        try:
            with urllib.request.urlopen(rec_req) as resp:
                rec_data = json.loads(resp.read().decode())["data"]
            print("\nRecommendations Response:")
            print("Options count:", len(rec_data.get("options", [])))
            for opt in rec_data.get("options", []):
                print("  - Option:", opt["title"], "type=", opt["interventionType"])
        except urllib.error.HTTPError as e:
            print("\nRecommendation ERROR:", e.code, e.read().decode())
    else:
        print("\nCANNOT GENERATE RECOMMENDATIONS: validatedRootCauses is empty!")

except urllib.error.HTTPError as e:
    print("\nRoot Cause ERROR:", e.code, e.read().decode())
