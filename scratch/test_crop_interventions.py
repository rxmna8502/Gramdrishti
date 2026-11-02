STOP_WORDS = set([
    "the", "and", "for", "with", "that", "this", "from", "into", "are", "was", "were", "will", "shall", "may",
    "image", "shows", "visible", "condition", "actual", "evidence", "source", "knowledge", "trusted", "rural",
    "support", "supports", "supported", "cause", "causal", "likely", "contribute", "contributes", "problem", "question",
    "user", "field", "scenario", "data", "information", "issue", "analysis", "recommendation", "recommendations",
    "intervention", "interventions", "required", "missing", "unknown", "uncertainty", "available", "need", "needs",
    "monitoring", "verification", "verify", "service", "access", "improve", "improvement", "gap"
])

def tokens(value):
    import re
    res = set()
    for raw in re.split(r'[^a-z0-9]+', value.lower()):
        if len(raw) <= 2 or raw in STOP_WORDS:
            continue
        token = raw[:-1] if raw.endswith('s') and len(raw) > 4 else raw
        if len(token) > 2 and token not in STOP_WORDS:
            res.add(token)
            if token == "cornfield":
                res.add("corn")
                res.add("crop")
            elif token in ("corn", "maize"):
                res.add("crop")
                res.add("maize")
                res.add("corn")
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

cause = "crop disease or climate stress may contribute to Visible condition: cornfield, corn plants"
citations = [
    "DIFFERENTIAL DIAGNOSTIC SPECIFICATION FOR MAIZE (CORN): 1. Fall Armyworm (Spodoptera frugiperda) vs Stem Borer (Chilo partellus): Fall armyworm causes extensive ragged skeletonized leaf feeding in the central whorl with abundant sawdust-like moist frass... 2. Turcicum Leaf Blight vs Maydis Leaf Blight...",
    "1. Leaf yellowing and interveinal chlorosis: Caused by severe nitrogen or zinc deficiency, exacerbated by waterlogged or highly compacted soils preventing root nutrient uptake. 2. Irregular windowpane feeding holes and whorl damage on corn leaves: Caused by Fall Armyworm (Spodoptera frugiperda) larvae infesting young crop whorls. 3. Elliptical gray-green or tan lesions spreading on lower to upper leaves: Caused by Turcicum Leaf Blight or Maydis Leaf Blight..."
]
interventions = [
    "Crop disease scouting and treatment verification",
    "Pest-management advisory and monitoring",
    "Soil health and crop advisory support",
    "Soil and crop advisory support"
]

print("--- Testing cause against citations ---")
for i, c in enumerate(citations):
    rc_ev, r_ov, _, _ = shares(cause, c)
    print(f"Citation {i+1}: rc_ev={rc_ev}, overlap={r_ov}, common={tokens(cause) & tokens(c)}")

print("\n--- Testing interventions ---")
for intervention in interventions:
    cause_align, c_ov, _, _ = shares(intervention, cause)
    supported_any = False
    for c in citations:
        rc_ev, _, _, _ = shares(cause, c)
        ev_align, e_ov, _, _ = shares(intervention, c)
        if rc_ev and (cause_align or ev_align):
            supported_any = True
            print(f"Intervention '{intervention}' -> SUPPORTED (causeAlign={cause_align}, evAlign={ev_align})")
            break
    if not supported_any:
        print(f"Intervention '{intervention}' -> NOT SUPPORTED")
