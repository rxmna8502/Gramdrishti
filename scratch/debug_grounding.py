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

STOP_WORDS = set([
    "the", "and", "for", "with", "that", "this", "from", "into", "are", "was", "were", "will", "shall", "may",
    "image", "shows", "visible", "condition", "actual", "evidence", "source", "knowledge", "trusted", "rural",
    "support", "supports", "supported", "cause", "causal", "likely", "contribute", "contributes", "problem", "question",
    "user", "field", "scenario", "data", "information", "issue", "analysis", "recommendation", "recommendations",
    "intervention", "interventions", "required", "missing", "unknown", "uncertainty", "available", "need", "needs",
    "monitoring", "verification", "verify", "service", "access", "improve", "improvement", "gap"
])

def tokens(text):
    import re
    res = set()
    for raw in re.split(r'[^a-z0-9]+', text.lower()):
        if len(raw) <= 2 or raw in STOP_WORDS:
            continue
        token = raw[:-1] if raw.endswith('s') and len(raw) > 4 else raw
        if len(token) > 2 and token not in STOP_WORDS:
            res.add(token)
    return res

def shares(left, right):
    lt = tokens(left)
    rt = tokens(right)
    if not lt or not rt:
        return False, 0, lt, rt
    overlap = len(lt & rt)
    cond1 = overlap >= 2
    cond2 = (overlap == 1 and len(lt) <= 3 and len(rt) <= 8)
    return (cond1 or cond2), overlap, lt, rt

print("Observation Context Tokens:", tokens(obs))
print("\n--- Citations vs Observation Context ---")
relevant = []
for c in citations:
    score = c.get("score")
    excerpt = c.get("excerpt", "")
    ok, overlap, lt, rt = shares(obs, excerpt)
    passes_score = (score is None or score >= 0.18)
    print(f"Citation [{c.get('sourceId')}]: score={score} (>=0.18? {passes_score}), overlap={overlap}, shares={ok}, common={tokens(obs) & tokens(excerpt)}")
    if passes_score and ok:
        relevant.append(c)

print(f"\nRelevant Citations count: {len(relevant)}")

candidate = "soil health constraints may contribute to What visible crop condition is present in this cornfield?"
print("\nCandidate:", candidate)
print("Candidate tokens:", tokens(candidate))
for c in citations:
    ok, overlap, lt, rt = shares(candidate, c.get("excerpt", ""))
    print(f"Candidate vs [{c.get('sourceId')}]: match={ok}, overlap={overlap}, common={tokens(candidate) & tokens(c.get('excerpt', ''))}")
