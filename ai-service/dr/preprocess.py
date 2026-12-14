"""Fundus image pre-processing: field-of-view detection, cropping, resizing and contrast enhancement."""
import cv2
import numpy as np

TARGET = 512


def decode_image(data: bytes) -> np.ndarray:
    """Decode raw upload bytes into a BGR image."""
    arr = np.frombuffer(data, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unsupported or corrupted image file")
    return img


def fov_mask(img: np.ndarray, thresh: int = 20) -> np.ndarray:
    """Circular retina field-of-view: pixels that are not the black camera border."""
    red = img[:, :, 2]
    mask = (red > thresh).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    return mask


def crop_to_fov(img: np.ndarray) -> np.ndarray:
    mask = fov_mask(img)
    ys, xs = np.where(mask > 0)
    if len(xs) < 100:
        return img
    return img[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def standardize(img: np.ndarray, size: int = TARGET) -> np.ndarray:
    """Crop to the retina and resize to a square working resolution."""
    img = crop_to_fov(img)
    h, w = img.shape[:2]
    s = max(h, w)
    canvas = np.zeros((s, s, 3), np.uint8)
    canvas[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = img
    return cv2.resize(canvas, (size, size), interpolation=cv2.INTER_AREA)


def enhance_green(img: np.ndarray) -> np.ndarray:
    """Green channel + CLAHE: lesions and vessels have the highest contrast in green."""
    green = img[:, :, 1]
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    return clahe.apply(green)


def ben_graham(img: np.ndarray, sigma: int = 10) -> np.ndarray:
    """Ben Graham's local-colour normalisation (popular in Kaggle DR work) for display / CNN input."""
    blur = cv2.GaussianBlur(img, (0, 0), sigma)
    out = cv2.addWeighted(img, 4, blur, -4, 128)
    mask = fov_mask(img)
    out[mask == 0] = 0
    return out
