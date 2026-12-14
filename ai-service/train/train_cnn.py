"""Train an EfficientNet-B0 diabetic-retinopathy grader on the APTOS 2019 dataset.

Dataset: https://www.kaggle.com/competitions/aptos2019-blindness-detection
  data/train.csv            (id_code, diagnosis 0-4)
  data/train_images/*.png

Usage (GPU recommended):
  pip install torch torchvision timm pandas scikit-learn
  python train/train_cnn.py --data data --epochs 15
Produces weights/dr_efficientnet.pt which app.py loads automatically.
Metric: quadratic weighted kappa (the standard DR competition metric).
"""
import argparse
import os
import sys

import cv2
import numpy as np
import pandas as pd
import timm
import torch
from sklearn.metrics import cohen_kappa_score
from sklearn.model_selection import train_test_split
from torch.utils.data import DataLoader, Dataset

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from dr.preprocess import standardize  # noqa: E402

MEAN, STD = np.array([0.485, 0.456, 0.406]), np.array([0.229, 0.224, 0.225])


class FundusDS(Dataset):
    def __init__(self, df, img_dir, train):
        self.df, self.dir, self.train = df.reset_index(drop=True), img_dir, train

    def __len__(self):
        return len(self.df)

    def __getitem__(self, i):
        row = self.df.iloc[i]
        img = cv2.imread(os.path.join(self.dir, row.id_code + ".png"))
        img = cv2.resize(standardize(img), (384, 384))
        if self.train:
            if np.random.rand() < 0.5:
                img = cv2.flip(img, 1)
            m = cv2.getRotationMatrix2D((192, 192), np.random.uniform(-30, 30), np.random.uniform(0.95, 1.1))
            img = cv2.warpAffine(img, m, (384, 384))
            img = cv2.convertScaleAbs(img, alpha=np.random.uniform(0.85, 1.15), beta=np.random.uniform(-15, 15))
        x = (cv2.cvtColor(img, cv2.COLOR_BGR2RGB) / 255.0 - MEAN) / STD
        return torch.tensor(x.transpose(2, 0, 1), dtype=torch.float32), int(row.diagnosis)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    ap.add_argument("--epochs", type=int, default=15)
    ap.add_argument("--bs", type=int, default=16)
    ap.add_argument("--lr", type=float, default=3e-4)
    a = ap.parse_args()

    dev = "cuda" if torch.cuda.is_available() else "cpu"
    df = pd.read_csv(os.path.join(a.data, "train.csv"))
    tr, va = train_test_split(df, test_size=0.15, stratify=df.diagnosis, random_state=42)
    img_dir = os.path.join(a.data, "train_images")
    tl = DataLoader(FundusDS(tr, img_dir, True), a.bs, shuffle=True, num_workers=4)
    vl = DataLoader(FundusDS(va, img_dir, False), a.bs, num_workers=4)

    model = timm.create_model("efficientnet_b0", pretrained=True, num_classes=5).to(dev)
    # class weights to handle the heavy imbalance (most images are grade 0)
    counts = np.bincount(tr.diagnosis, minlength=5)
    w = torch.tensor(counts.sum() / (5 * counts), dtype=torch.float32, device=dev)
    loss_fn = torch.nn.CrossEntropyLoss(weight=w, label_smoothing=0.05)
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, a.epochs)

    best = -1
    os.makedirs("weights", exist_ok=True)
    for ep in range(a.epochs):
        model.train()
        for x, y in tl:
            opt.zero_grad()
            loss = loss_fn(model(x.to(dev)), y.to(dev))
            loss.backward()
            opt.step()
        sched.step()
        model.eval()
        preds, gts = [], []
        with torch.no_grad():
            for x, y in vl:
                preds += model(x.to(dev)).argmax(1).cpu().tolist()
                gts += y.tolist()
        kappa = cohen_kappa_score(gts, preds, weights="quadratic")
        acc = np.mean(np.array(preds) == np.array(gts))
        print(f"epoch {ep + 1}: val acc={acc:.3f}  QWK={kappa:.3f}")
        if kappa > best:
            best = kappa
            torch.save(model.state_dict(), "weights/dr_efficientnet.pt")
    print("best QWK", best)


if __name__ == "__main__":
    main()
