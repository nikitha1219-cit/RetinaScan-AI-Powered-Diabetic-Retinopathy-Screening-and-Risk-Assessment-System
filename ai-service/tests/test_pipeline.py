import os
import sys

import cv2

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))

import dr  # noqa: E402
from app import app  # noqa: E402
from synthetic import make_fundus  # noqa: E402


def _bytes(img):
    return cv2.imencode(".png", img)[1].tobytes()


def test_healthy_eye_is_grade_0():
    r = dr.analyze(_bytes(make_fundus(seed=1)))
    assert r["quality"]["ok"]
    assert r["grade"] == 0


def test_lesions_raise_grade():
    healthy = dr.analyze(_bytes(make_fundus(seed=3)))
    sick = dr.analyze(_bytes(make_fundus(seed=3, ma=10, hem=22, exu=10)))
    assert sick["grade"] > healthy["grade"]
    assert sick["lesions"]["hemorrhages"] > 0
    assert sick["referral"] in ("SOON", "URGENT")


def test_blurry_image_rejected():
    r = dr.analyze(_bytes(make_fundus(seed=5, blur=6)))
    assert not r["quality"]["ok"]
    assert r["referral"] == "RETAKE"


def test_api_endpoint():
    client = app.test_client()
    assert client.get("/health").json["status"] == "UP"
    import io
    resp = client.post("/analyze", data={"image": (io.BytesIO(_bytes(make_fundus(seed=2, ma=3))), "eye.png")},
                       content_type="multipart/form-data")
    assert resp.status_code == 200
    assert "overlay" in resp.json["images"]
