"""RetinaScan AI - Python inference micro-service (Flask).

Endpoints
  GET  /health    -> service status and whether the CNN model is loaded
  POST /analyze   -> multipart form field `image` (jpg/png fundus photo)
"""
import os

from flask import Flask, jsonify, request
from flask_cors import CORS

import dr

app = Flask(__name__)
CORS(app)
app.config["MAX_CONTENT_LENGTH"] = 15 * 1024 * 1024  # 15 MB

ALLOWED = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff"}


@app.get("/health")
def health():
    return jsonify(status="UP", cnn_loaded=dr.model.available(), version="1.0.0")


@app.post("/analyze")
def analyze():
    f = request.files.get("image")
    if f is None or f.filename == "":
        return jsonify(error="No image uploaded (form field 'image')"), 400
    if os.path.splitext(f.filename.lower())[1] not in ALLOWED:
        return jsonify(error="Only JPG, PNG, BMP or TIFF images are allowed"), 415
    try:
        return jsonify(dr.analyze(f.read()))
    except ValueError as e:
        return jsonify(error=str(e)), 422


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))
