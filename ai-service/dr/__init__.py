"""RetinaScan AI - diabetic retinopathy analysis pipeline."""
from . import explain, lesions, model, preprocess, quality


def analyze(raw: bytes) -> dict:
    img = preprocess.standardize(preprocess.decode_image(raw))
    q = quality.assess(img)
    les = lesions.detect(img)
    g = lesions.grade(les)
    model_used = "lesion-cv-v1"

    cnn = model.predict(img)
    if cnn is not None:  # ensemble: 70% CNN, 30% lesion rules
        probs = [0.7 * c + 0.3 * r for c, r in zip(cnn, g["probabilities"])]
        best = max(range(5), key=lambda i: probs[i])
        g.update(grade=best, label=lesions.LABELS[best], confidence=round(probs[best], 3),
                 probabilities=[round(p, 3) for p in probs])
        model_used = "efficientnet-b0+lesion-cv"

    followup = {0: 12, 1: 12, 2: 3, 3: 1, 4: 0}[g["grade"]]
    referral = {0: "ROUTINE", 1: "ROUTINE", 2: "SOON", 3: "URGENT", 4: "URGENT"}[g["grade"]]
    dme = les["macular_exudates"] > 0
    if dme and referral != "URGENT":
        referral, followup = "SOON", min(followup, 1)
    if not q["ok"]:
        referral, followup = "RETAKE", None

    return {
        "quality": q,
        "grade": g["grade"] if q["ok"] else None,
        "label": g["label"] if q["ok"] else "Ungradable",
        "confidence": g["confidence"],
        "probabilities": g["probabilities"],
        "reason": g["reason"],
        "lesions": {
            "microaneurysms": len(les["microaneurysms"]),
            "hemorrhages": len(les["hemorrhages"]),
            "exudates": len(les["exudates"]),
            "macular_exudates": les["macular_exudates"],
            "hemorrhage_area_pct": les["hemorrhage_area_pct"],
            "quadrants": les["quadrant_red_lesions"],
        },
        "macular_edema_risk": dme,
        "referral": referral,
        "followup_months": followup,
        "model_used": model_used,
        "images": {
            "enhanced": explain.to_b64(preprocess.ben_graham(img)),
            "overlay": explain.to_b64(explain.overlay(img, les)),
        },
    }
