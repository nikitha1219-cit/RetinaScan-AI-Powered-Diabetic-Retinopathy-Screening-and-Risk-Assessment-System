# 👁️ RetinaScan AI: Diabetic Retinopathy Screening Tool

RetinaScan AI is an AI-assisted screening tool for **diabetic retinopathy (DR)**, a leading cause of preventable blindness. You upload a fundus (retina) photo and the tool:

- checks image quality,
- finds the lesions,
- grades the eye on the **ICDR 0–4 scale**,
- shows a heat-map explaining the grade,
- calculates a personal risk score,
- recommends when to refer the patient or screen again.

**Tech stack:** Java (Spring Boot) · Python (OpenCV / PyTorch) · SQL (MySQL / H2) · JavaScript · HTML5 · CSS3

> ⚠️ **Disclaimer:** This is an educational / research project. It is **not** a certified medical device. Any result must be confirmed by a qualified eye-care professional. The bundled sample images are synthetic drawings, not patient photos.

![Dashboard](docs/screenshot-dashboard.png)
![Screening](docs/screenshot-screening.png)
![Patient](docs/screenshot-patient.png)

---

## ✨ Features

| # | Feature | What it does |
|---|---------|--------------|
| 1 | **Two AI engines** | *Offline mode*: the whole AI runs in the browser with JavaScript, so it works on GitHub Pages and images never leave the device. *Server mode* uses Java, Python AI and the SQL database. |
| 2 | **Image quality gate** | Checks focus (Laplacian variance), exposure, contrast, glare and framing. If the photo is bad, the tool asks for a **retake** instead of guessing. |
| 3 | **Lesion detection** | Counts microaneurysms, haemorrhages and hard exudates. Blood vessels are filtered out by their shape. |
| 4 | **Explainable AI heat-map** | Colour-coded lesion markers and a density heat-map, with the optic disc and macula marked. Includes a before/after **compare slider**. |
| 5 | **ICDR grading + 4-2-1 rule** | Grades the eye from 0 (No DR) to 4 (Proliferative DR). Tracks lesions per quadrant to approximate the 4-2-1 rule for severe NPDR. |
| 6 | **Macular edema alert** | Flags exudates that lie near the estimated macula. |
| 7 | **Personal risk score (0–100)** | Combines the AI grade with diabetes duration, HbA1c, blood pressure and insulin use. |
| 8 | **Referral & follow-up planner** | Gives a Routine / Soon / Urgent / Retake recommendation and the next screening date. |
| 9 | **Calendar reminder (.ics)** | One click adds the follow-up to Google, Apple or Outlook calendar, with an alert the day before. |
| 10 | **Progression tracking** | Compares each screening with the previous one for the same eye (worse, better or stable) and draws a trend chart. |
| 11 | **Bilateral comparison** | Shows the right and left eye side by side and warns about suspicious differences between them. |
| 12 | **Doctor review** | A clinician can confirm or override the AI grade and add notes and a signature. |
| 13 | **Printable PDF report** | Clean A4 report with patient details, findings and images. |
| 14 | **Read aloud 🔊** | Speaks the result (in English or Hindi) for low-vision or low-literacy patients. |
| 15 | **Share summary** | Sends a text summary through WhatsApp or the native share sheet. |
| 16 | **Multilingual UI** | English and हिन्दी. More languages can be added in `js/i18n.js`. |
| 17 | **Mobile camera capture** | On a phone with a fundus adapter you can take the photo directly. Drag-drop and paste also work. |
| 18 | **Dashboard analytics** | Grade distribution, urgent referrals and **overdue follow-ups**. |
| 19 | **Dark mode, responsive, accessible** | Built with CSS3 grid and animations. Respects the reduced-motion setting. |
| 20 | **Deep-learning ready** | Includes an EfficientNet-B0 training script for APTOS 2019. When trained weights are present, the server combines the CNN with the lesion rules automatically. |
| 21 | **SQL analytics** | Views and queries for prevalence, HbA1c vs grade, progression, overdue patients and image rejection rate. |
| 22 | **Data export / import** | Backs up offline data to a JSON file. |

---

## 🗂 Project structure

```
retinascan-ai/
├── frontend/              HTML + CSS3 + JavaScript (works standalone on GitHub Pages)
│   ├── index.html
│   ├── css/style.css
│   ├── js/analyzer.js     in-browser AI engine (JS port of the Python pipeline)
│   ├── js/app.js          UI logic
│   ├── js/store.js        data layer (localStorage or Java REST API)
│   ├── js/i18n.js         English / Hindi
│   └── assets/samples/    synthetic test fundus images
├── ai-service/            Python AI micro-service (Flask + OpenCV)
│   ├── app.py             REST API: /health, /analyze
│   ├── dr/                preprocess, quality, lesions, model (CNN), explain
│   ├── train/train_cnn.py EfficientNet training on APTOS 2019
│   └── tests/             pytest + synthetic image generator
├── backend/               Java 17 Spring Boot REST API
│   └── src/main/java/com/retinascan/
│       ├── controller/    Patient + Screening endpoints
│       ├── service/       AiClient, RiskCalculator, ScreeningService
│       ├── model/         JPA entities
│       └── repository/    Spring Data repositories
├── database/              schema.sql, seed.sql, analytics_queries.sql
├── docker-compose.yml     run everything with one command
└── .github/workflows/     GitHub Pages deploy + CI tests
```

## 🏗 Architecture

```
 Browser (HTML/CSS/JS) ──Offline mode──► analyzer.js (in-browser AI) ──► localStorage
        │
        └──Server mode──► Java Spring Boot :8080 ──► Python AI service :5000 (OpenCV / CNN)
                                   │
                                   └──► MySQL / H2 (patients, screenings, audit)
```

---

## 🚀 Getting started

### Option A: GitHub Pages (frontend only, zero install)
1. Create a new GitHub repository, for example `retinascan-ai`.
2. Upload the contents of this folder. Drag-and-drop works, but make sure the `.github` folder is included too. Committing with `git` (shown below) is the reliable way.
3. In the repository go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. Wait about 1 minute. Your link will be **`https://<your-username>.github.io/retinascan-ai/`**
5. Open the app, go to **Settings → Load demo patients**, then try **New Screening** with a sample image.

```bash
cd retinascan-ai
git init && git add . && git commit -m "RetinaScan AI - diabetic retinopathy screening"
git branch -M main
git remote add origin https://github.com/<your-username>/retinascan-ai.git
git push -u origin main
```

### Option B: Run the full stack with Docker
```bash
docker compose up --build
# Frontend: http://localhost:8081   Backend: http://localhost:8080   AI: http://localhost:5000
```
Then in the app open **Settings → Server mode** and test the connection.

### Option C: Run each part manually
```bash
# 1) Python AI service
cd ai-service
pip install -r requirements.txt
python app.py                         # http://localhost:5000

# 2) Java backend (uses an embedded H2 database by default, no DB install needed)
cd backend
mvn spring-boot:run                   # http://localhost:8080
#    with MySQL instead:  mysql -u root -p < ../database/schema.sql
#                         mvn spring-boot:run -Dspring-boot.run.profiles=mysql

# 3) Frontend: serve the folder (needed so the browser can read the images)
cd frontend
python -m http.server 8000            # open http://localhost:8000
```

### Run the tests
```bash
cd ai-service && pytest -q          # Python pipeline + API tests
cd backend && mvn test              # Java risk-calculator tests
```

---

## 🔌 REST API (Java backend)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/patients?q=` | List or search patients |
| POST | `/api/patients` | Create a patient (JSON) |
| PUT / DELETE | `/api/patients/{id}` | Update / delete a patient |
| GET | `/api/patients/{id}/screenings` | Screening history |
| POST | `/api/screenings` | multipart: `patientId`, `eye` (OD/OS), `image` → runs AI, saves the result |
| PATCH | `/api/screenings/{id}/review` | Doctor override: `drGrade`, `doctorNotes`, `reviewedBy` |
| GET | `/api/screenings/urgent` | Urgent referrals |
| GET | `/api/stats` | Dashboard statistics + AI service health |

**Python AI service:** `POST /analyze` (form field `image`) returns the grade, probabilities, lesion counts, quality metrics, referral, and base64 `enhanced` / `overlay` images.

---

## 🧠 How the AI works

1. **Pre-processing:** detects the circular field of view, crops it, resizes to 512 px, then applies green-channel CLAHE and Ben Graham normalisation.
2. **Quality gate:** measures sharpness, brightness, contrast, coverage and glare, and combines them into a quality score.
3. **Lesion detection:** subtracts a median-filtered background to get dark and bright residuals. Connected components are then classified by size and shape: round blobs are lesions, elongated ones are vessels and are discarded. Exudates must also be yellowish.
4. **Anatomy:** the optic disc is located as the brightest smoothed region, and the macula is estimated about 2.5 disc-diameters away on the temporal side.
5. **Grading:** ICDR rules applied to the lesion counts, quadrant spread and haemorrhage area.
6. **Optional CNN:** `train/train_cnn.py` trains EfficientNet-B0 with class weighting and reports quadratic weighted kappa. Put the result in `ai-service/weights/dr_efficientnet.pt` and the service blends it in (70% CNN, 30% rules).

### Improving accuracy with real data
The rule-based engine works out of the box, but it has only been validated on synthetic images. For real clinical performance, train the CNN on public datasets:
- [APTOS 2019 Blindness Detection](https://www.kaggle.com/competitions/aptos2019-blindness-detection) (3,662 graded images)
- [EyePACS / Kaggle DR 2015](https://www.kaggle.com/c/diabetic-retinopathy-detection) (35k+ images)
- [IDRiD](https://idrid.grand-challenge.org/) (pixel-level lesion masks, good for tuning the lesion detector)
- [Messidor-2](https://www.adcis.net/en/third-party/messidor2/)

```bash
pip install torch torchvision timm pandas scikit-learn
python ai-service/train/train_cnn.py --data path/to/aptos --epochs 15
```

---

## 📜 License
MIT. See [LICENSE](LICENSE). Not for clinical use without proper validation and regulatory approval.
