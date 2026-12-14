"""Classical computer-vision lesion detector.

Detects the three lesions used in the ICDR grading scale:
  * Microaneurysms  - tiny round dark-red dots
  * Haemorrhages    - larger dark-red blots
  * Hard exudates   - bright yellow lipid deposits
It also locates the optic disc and estimates the macula so it can flag
possible diabetic macular edema (exudates close to the fovea).

This runs without any trained weights, so the tool works out of the box.
When a trained CNN is available (see model.py) it is combined with this.
"""
import cv2
import numpy as np

from .preprocess import enhance_green, fov_mask


def _components(binary, min_area, max_area, min_fill=0.35, max_aspect=2.6):
    n, labels, stats, cents = cv2.connectedComponentsWithStats(binary, connectivity=8)
    found = []
    for i in range(1, n):
        x, y, w, h, area = stats[i]
        if area < min_area or area > max_area:
            continue
        fill = area / float(w * h)
        aspect = max(w, h) / float(max(1, min(w, h)))
        if fill < min_fill or aspect > max_aspect:   # elongated = blood vessel, skip
            continue
        found.append({"x": int(x), "y": int(y), "w": int(w), "h": int(h),
                      "area": int(area), "cx": float(cents[i][0]), "cy": float(cents[i][1])})
    return found


def locate_optic_disc(green: np.ndarray, mask: np.ndarray):
    blur = cv2.GaussianBlur(green, (0, 0), 15)
    blur[mask == 0] = 0
    _, _, _, loc = cv2.minMaxLoc(blur)
    return loc  # (x, y)


def detect(img: np.ndarray) -> dict:
    size = img.shape[0]
    mask = fov_mask(img)
    inner = cv2.erode(mask, np.ones((25, 25), np.uint8))
    green = enhance_green(img)
    background = cv2.medianBlur(green, 41)

    # ---- optic disc & macula ----
    od = locate_optic_disc(green, mask)
    od_r = int(size * 0.09)
    od_mask = np.zeros_like(mask)
    cv2.circle(od_mask, od, od_r, 255, -1)
    # macula sits ~2.5 disc diameters temporal to the disc, toward image centre
    direction = 1 if od[0] < size / 2 else -1
    macula = (int(od[0] + direction * size * 0.30), int(od[1] + size * 0.02))
    macula_r = int(size * 0.11)

    # ---- dark lesions (MA + haemorrhages) ----
    dark = cv2.subtract(background, green)
    dark_bin = (dark > 28).astype(np.uint8) * 255
    dark_bin[inner == 0] = 0
    dark_bin[od_mask > 0] = 0
    dark_bin = cv2.morphologyEx(dark_bin, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))

    micro = _components(dark_bin, 3, 40, min_fill=0.45, max_aspect=2.0)
    hem = _components(dark_bin, 41, 2500, min_fill=0.35, max_aspect=2.6)

    # ---- bright lesions (hard exudates) ----
    bright = cv2.subtract(green, background)
    bright_bin = (bright > 45).astype(np.uint8) * 255
    bright_bin[inner == 0] = 0
    bright_bin[cv2.dilate(od_mask, np.ones((25, 25), np.uint8)) > 0] = 0
    # exudates are yellowish: red channel high relative to blue
    b, g, r = cv2.split(img)
    yellow = ((r.astype(int) - b.astype(int)) > 60).astype(np.uint8) * 255
    bright_bin = cv2.bitwise_and(bright_bin, yellow)
    exu = _components(bright_bin, 6, 3000, min_fill=0.2, max_aspect=4.0)

    # ---- quadrant distribution (for 4-2-1 rule approximation) ----
    cx = cy = size / 2
    quads = [0, 0, 0, 0]
    for les in micro + hem:
        q = (0 if les["cx"] >= cx else 1) + (0 if les["cy"] < cy else 2)
        quads[q] += 1

    def near_macula(les):
        return (les["cx"] - macula[0]) ** 2 + (les["cy"] - macula[1]) ** 2 < macula_r ** 2

    fov_area = float((mask > 0).sum()) or 1.0
    hem_area_pct = 100.0 * sum(h["area"] for h in hem) / fov_area

    return {
        "microaneurysms": micro,
        "hemorrhages": hem,
        "exudates": exu,
        "optic_disc": {"x": int(od[0]), "y": int(od[1]), "r": od_r},
        "macula": {"x": macula[0], "y": macula[1], "r": macula_r},
        "quadrant_red_lesions": quads,
        "macular_exudates": sum(1 for e in exu if near_macula(e)),
        "hemorrhage_area_pct": round(hem_area_pct, 3),
    }


LABELS = ["No DR", "Mild NPDR", "Moderate NPDR", "Severe NPDR", "Proliferative DR"]


def grade(les: dict) -> dict:
    """Rule-based ICDR grading from lesion findings."""
    ma = len(les["microaneurysms"])
    he = len(les["hemorrhages"])
    ex = len(les["exudates"])
    quads_with_many = sum(1 for q in les["quadrant_red_lesions"] if q >= 5)
    area = les["hemorrhage_area_pct"]

    if area > 2.5 or (he >= 25 and ex >= 8):
        g, reason = 4, "Extensive haemorrhage area - possible neovascularisation / vitreous bleed"
    elif he >= 12 or quads_with_many == 4:
        g, reason = 3, "Many haemorrhages spread across all four quadrants (4-2-1 rule)"
    elif he >= 1 or ex >= 1 or ma > 10:
        g, reason = 2, "Haemorrhages and/or hard exudates present"
    elif ma >= 1:
        g, reason = 1, "Microaneurysms only"
    else:
        g, reason = 0, "No diabetic lesions detected"

    # confidence: higher when evidence is far from a grade boundary
    evidence = ma + 2 * he + ex
    boundaries = {0: 1, 1: 4, 2: 12, 3: 25, 4: 40}
    margin = abs(evidence - boundaries[g]) / (boundaries[g] + 3)
    conf = 0.62 + 0.33 * min(1.0, margin)
    probs = np.full(5, (1 - conf) / 4)
    probs[g] = conf
    return {"grade": g, "label": LABELS[g], "confidence": round(float(conf), 3),
            "probabilities": [round(float(p), 3) for p in probs], "reason": reason}
