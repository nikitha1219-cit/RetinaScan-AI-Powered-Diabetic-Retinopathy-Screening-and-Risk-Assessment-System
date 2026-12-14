"""Image quality assessment - rejects blurry, dark, over-exposed or badly framed photos
before grading, so the tool asks for a retake instead of giving an unreliable result."""
import cv2
import numpy as np

from .preprocess import fov_mask


def assess(img: np.ndarray) -> dict:
    mask = fov_mask(img)
    coverage = float((mask > 0).mean())
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    inside = gray[mask > 0] if coverage > 0.01 else gray.ravel()

    brightness = float(inside.mean())
    contrast = float(inside.std())
    lap = cv2.Laplacian(gray, cv2.CV_64F)
    sharpness = float(lap[mask > 0].var()) if coverage > 0.01 else float(lap.var())
    overexposed = float((inside > 245).mean())

    issues = []
    score = 100.0
    if coverage < 0.30:
        issues.append("Retina not centred or too small in frame")
        score -= 35
    if brightness < 40:
        issues.append("Image too dark")
        score -= 30
    elif brightness > 200:
        issues.append("Image over-exposed")
        score -= 25
    if contrast < 18:
        issues.append("Low contrast")
        score -= 20
    if sharpness < 15:
        issues.append("Image is blurry / out of focus")
        score -= 45
    if overexposed > 0.08:
        issues.append("Glare / reflection detected")
        score -= 15

    score = max(0.0, min(100.0, score))
    return {
        "score": round(score, 1),
        "ok": score >= 60,
        "brightness": round(brightness, 1),
        "contrast": round(contrast, 1),
        "sharpness": round(sharpness, 1),
        "fov_coverage": round(coverage, 3),
        "issues": issues,
    }
