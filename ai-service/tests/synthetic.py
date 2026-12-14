"""Generates SYNTHETIC fundus-like images for testing and demo purposes.
They are drawings, not real patient photos - use APTOS / EyePACS / IDRiD for real data."""
import cv2
import numpy as np


def make_fundus(seed=0, ma=0, hem=0, exu=0, size=512, blur=0):
    rng = np.random.default_rng(seed)
    img = np.zeros((size, size, 3), np.uint8)
    c = size // 2
    r = int(size * 0.47)
    # orange retina with radial shading
    yy, xx = np.mgrid[:size, :size]
    d = np.sqrt((xx - c) ** 2 + (yy - c) ** 2) / r
    shade = np.clip(1.0 - 0.45 * d ** 2, 0, 1)
    img[..., 2] = (200 * shade).astype(np.uint8)
    img[..., 1] = (95 * shade).astype(np.uint8)
    img[..., 0] = (35 * shade).astype(np.uint8)
    img[d > 1] = 0
    noise = rng.normal(0, 3, img.shape)
    img = np.clip(img + noise * (d <= 1)[..., None], 0, 255).astype(np.uint8)
    # optic disc
    od = (int(size * 0.30), int(size * 0.48))
    cv2.circle(img, od, int(size * 0.07), (150, 225, 250), -1, cv2.LINE_AA)
    img = cv2.GaussianBlur(img, (5, 5), 0)
    # vessels: curved arcades from disc
    for k in range(8):
        ang = rng.uniform(-1.2, 1.2) + (0 if k % 2 else np.pi)
        pts = []
        x, y = od
        for _ in range(30):
            ang += rng.normal(0, 0.12)
            x += 9 * np.cos(ang)
            y += 9 * np.sin(ang)
            pts.append((int(x), int(y)))
        cv2.polylines(img, [np.array(pts)], False, (25, 30, 120), int(rng.integers(2, 5)), cv2.LINE_AA)

    def spot():
        while True:
            px, py = rng.integers(c - r + 40, c + r - 40, 2)
            if (px - c) ** 2 + (py - c) ** 2 < (r - 40) ** 2 and (px - od[0]) ** 2 + (py - od[1]) ** 2 > (size * 0.13) ** 2:
                return int(px), int(py)

    for _ in range(ma):
        cv2.circle(img, spot(), 2, (20, 15, 110), -1, cv2.LINE_AA)
    for _ in range(hem):
        p = spot()
        cv2.ellipse(img, p, (int(rng.integers(5, 10)), int(rng.integers(5, 9))), 0, 0, 360, (15, 10, 95), -1, cv2.LINE_AA)
    for _ in range(exu):
        cv2.circle(img, spot(), int(rng.integers(2, 5)), (90, 235, 245), -1, cv2.LINE_AA)
    if blur:
        img = cv2.GaussianBlur(img, (0, 0), blur)
    return img


if __name__ == "__main__":
    import os
    import sys
    out = sys.argv[1] if len(sys.argv) > 1 else "samples"
    os.makedirs(out, exist_ok=True)
    specs = {
        "sample_healthy.jpg": dict(seed=1),
        "sample_mild.jpg": dict(seed=2, ma=3),
        "sample_moderate.jpg": dict(seed=3, ma=6, hem=4, exu=5),
        "sample_severe.jpg": dict(seed=4, ma=10, hem=22, exu=10),
        "sample_blurry.jpg": dict(seed=5, ma=3, blur=6),
    }
    for name, kw in specs.items():
        cv2.imwrite(os.path.join(out, name), make_fundus(**kw), [cv2.IMWRITE_JPEG_QUALITY, 92])
        print("wrote", name)
