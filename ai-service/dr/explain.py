"""Explainability: lesion overlay + density heat-map so clinicians can see WHY a grade was given."""
import base64

import cv2
import numpy as np

COLORS = {  # BGR
    "microaneurysms": (0, 255, 255),
    "hemorrhages": (0, 0, 255),
    "exudates": (255, 255, 0),
}


def to_b64(img: np.ndarray) -> str:
    ok, buf = cv2.imencode(".png", img)
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode()


def overlay(img: np.ndarray, les: dict) -> np.ndarray:
    out = img.copy()
    density = np.zeros(img.shape[:2], np.float32)
    for kind, color in COLORS.items():
        for l in les[kind]:
            c = (int(l["cx"]), int(l["cy"]))
            r = max(4, int(max(l["w"], l["h"]) * 0.8))
            cv2.circle(out, c, r, color, 1, cv2.LINE_AA)
            density[c[1], c[0]] += 3.0 if kind == "hemorrhages" else 1.0
    if density.max() > 0:
        density = cv2.GaussianBlur(density, (0, 0), 18)
        density = (255 * density / density.max()).astype(np.uint8)
        heat = cv2.applyColorMap(density, cv2.COLORMAP_JET)
        alpha = (density.astype(np.float32) / 255.0 * 0.5)[..., None]
        out = (out * (1 - alpha) + heat * alpha).astype(np.uint8)
    od, mac = les["optic_disc"], les["macula"]
    cv2.circle(out, (od["x"], od["y"]), od["r"], (255, 255, 255), 1, cv2.LINE_AA)
    cv2.putText(out, "OD", (od["x"] - 10, od["y"] - od["r"] - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (255, 255, 255), 1)
    cv2.circle(out, (mac["x"], mac["y"]), mac["r"], (200, 200, 200), 1, cv2.LINE_AA)
    cv2.putText(out, "Macula", (mac["x"] - 22, mac["y"] - mac["r"] - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (220, 220, 220), 1)
    return out
