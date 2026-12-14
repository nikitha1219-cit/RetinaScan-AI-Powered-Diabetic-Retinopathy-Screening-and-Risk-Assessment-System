-- =====================================================================
-- RetinaScan AI - Diabetic Retinopathy Screening Tool
-- Database schema (MySQL 8 / compatible with H2 in MySQL mode)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS retinascan;
USE retinascan;

-- ---------- Patients ----------
CREATE TABLE IF NOT EXISTS patients (
    id                  BIGINT AUTO_INCREMENT PRIMARY KEY,
    patient_code        VARCHAR(20)  NOT NULL UNIQUE,
    full_name           VARCHAR(120) NOT NULL,
    gender              VARCHAR(10),
    date_of_birth       DATE,
    phone               VARCHAR(20),
    diabetes_type       VARCHAR(10)  DEFAULT 'TYPE2',   -- TYPE1 / TYPE2 / GDM
    diabetes_since_year INT,
    hba1c               DECIMAL(4,1),                   -- latest HbA1c %
    systolic_bp         INT,
    on_insulin          BOOLEAN DEFAULT FALSE,
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ---------- Screenings (one row per eye image) ----------
CREATE TABLE IF NOT EXISTS screenings (
    id                  BIGINT AUTO_INCREMENT PRIMARY KEY,
    patient_id          BIGINT       NOT NULL,
    eye                 VARCHAR(2)   NOT NULL,          -- OD (right) / OS (left)
    image_path          VARCHAR(255),
    quality_score       DECIMAL(5,2),                   -- 0-100
    quality_ok          BOOLEAN,
    dr_grade            INT,                            -- ICDR 0-4
    dr_label            VARCHAR(40),
    confidence          DECIMAL(5,2),
    microaneurysms      INT DEFAULT 0,
    hemorrhages         INT DEFAULT 0,
    exudates            INT DEFAULT 0,
    macular_edema_risk  BOOLEAN DEFAULT FALSE,
    risk_score          DECIMAL(5,2),                   -- combined clinical + AI risk 0-100
    referral            VARCHAR(30),                    -- ROUTINE / SOON / URGENT
    followup_months     INT,
    model_used          VARCHAR(40),
    doctor_notes        TEXT,
    reviewed_by         VARCHAR(80),
    screened_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_screening_patient FOREIGN KEY (patient_id)
        REFERENCES patients(id) ON DELETE CASCADE,
    CONSTRAINT chk_grade CHECK (dr_grade BETWEEN 0 AND 4),
    CONSTRAINT chk_eye   CHECK (eye IN ('OD','OS'))
);

CREATE INDEX idx_screen_patient ON screenings(patient_id);
CREATE INDEX idx_screen_grade   ON screenings(dr_grade);
CREATE INDEX idx_screen_date    ON screenings(screened_at);

-- ---------- Audit log ----------
CREATE TABLE IF NOT EXISTS audit_log (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    action      VARCHAR(40) NOT NULL,
    entity      VARCHAR(40),
    entity_id   BIGINT,
    details     VARCHAR(500),
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ---------- Reporting views ----------
CREATE OR REPLACE VIEW v_latest_screening AS
SELECT s.*
FROM screenings s
JOIN (SELECT patient_id, eye, MAX(screened_at) AS last_at
      FROM screenings GROUP BY patient_id, eye) x
  ON x.patient_id = s.patient_id AND x.eye = s.eye AND x.last_at = s.screened_at;

CREATE OR REPLACE VIEW v_grade_distribution AS
SELECT dr_grade, dr_label, COUNT(*) AS total
FROM screenings
GROUP BY dr_grade, dr_label;

CREATE OR REPLACE VIEW v_urgent_referrals AS
SELECT p.patient_code, p.full_name, p.phone, s.eye, s.dr_label, s.risk_score, s.screened_at
FROM screenings s JOIN patients p ON p.id = s.patient_id
WHERE s.referral = 'URGENT'
ORDER BY s.screened_at DESC;
