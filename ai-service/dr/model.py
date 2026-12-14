"""Optional deep-learning model (EfficientNet-B0 trained on APTOS 2019 / EyePACS).

If `weights/dr_efficientnet.pt` exists and PyTorch is installed, predictions are
made by the CNN and blended with the lesion detector. Otherwise the service
falls back to the lesion-based grader automatically.
Train your own weights with `train/train_cnn.py`.
"""
import os

import cv2
import numpy as np

WEIGHTS = os.environ.get("DR_WEIGHTS", os.path.join(os.path.dirname(__file__), "..", "weights", "dr_efficientnet.pt"))

_model = None
_available = None


def available() -> bool:
    global _model, _available
    if _available is not None:
        return _available
    try:
        import torch  # noqa: F401
        import timm
        if not os.path.exists(WEIGHTS):
            _available = False
            return False
        m = timm.create_model("efficientnet_b0", pretrained=False, num_classes=5)
        m.load_state_dict(torch.load(WEIGHTS, map_location="cpu"))
        m.eval()
        _model = m
        _available = True
    except Exception:
        _available = False
    return _available


def predict(img_bgr: np.ndarray):
    """Returns 5 class probabilities, or None if the CNN is not available."""
    if not available():
        return None
    import torch
    rgb = cv2.cvtColor(cv2.resize(img_bgr, (384, 384)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    rgb = (rgb - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    x = torch.from_numpy(rgb.transpose(2, 0, 1)).unsqueeze(0).float()
    with torch.no_grad():
        p = torch.softmax(_model(x), dim=1)[0].numpy()
    return p.tolist()
