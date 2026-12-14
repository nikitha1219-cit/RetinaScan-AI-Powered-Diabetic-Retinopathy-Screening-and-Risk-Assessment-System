-- Sample data for demo / testing (fictional patients)
USE retinascan;

INSERT INTO patients (patient_code, full_name, gender, date_of_birth, phone, diabetes_type, diabetes_since_year, hba1c, systolic_bp, on_insulin) VALUES
('PT-0001', 'Ravi Kumar',     'M', '1968-04-12', '9000000001', 'TYPE2', 2009, 8.9, 148, TRUE),
('PT-0002', 'Anita Sharma',   'F', '1975-09-23', '9000000002', 'TYPE2', 2016, 7.1, 132, FALSE),
('PT-0003', 'Suresh Reddy',   'M', '1959-01-30', '9000000003', 'TYPE2', 2001, 9.6, 160, TRUE),
('PT-0004', 'Meena Iyer',     'F', '1990-06-05', '9000000004', 'TYPE1', 2004, 7.8, 124, TRUE),
('PT-0005', 'Farhan Ali',     'M', '1982-11-17', '9000000005', 'TYPE2', 2020, 6.6, 128, FALSE);

INSERT INTO screenings (patient_id, eye, quality_score, quality_ok, dr_grade, dr_label, confidence, microaneurysms, hemorrhages, exudates, macular_edema_risk, risk_score, referral, followup_months, model_used, screened_at) VALUES
(1, 'OD', 86.0, TRUE, 2, 'Moderate NPDR',     81.5, 9, 4, 3, FALSE, 64.0, 'SOON',    3,  'lesion-cv-v1', '2026-06-10 10:15:00'),
(1, 'OS', 83.0, TRUE, 3, 'Severe NPDR',       77.2, 14, 11, 6, TRUE, 82.5, 'URGENT', 1,  'lesion-cv-v1', '2026-06-10 10:18:00'),
(2, 'OD', 91.0, TRUE, 0, 'No DR',             93.0, 0, 0, 0, FALSE, 18.0, 'ROUTINE', 12, 'lesion-cv-v1', '2026-07-02 09:40:00'),
(2, 'OS', 90.0, TRUE, 1, 'Mild NPDR',         72.4, 2, 0, 0, FALSE, 27.5, 'ROUTINE', 12, 'lesion-cv-v1', '2026-07-02 09:42:00'),
(3, 'OD', 78.0, TRUE, 4, 'Proliferative DR',  74.0, 18, 15, 9, TRUE, 94.0, 'URGENT', 0,  'lesion-cv-v1', '2026-08-21 11:05:00'),
(4, 'OS', 88.0, TRUE, 1, 'Mild NPDR',         70.1, 3, 1, 0, FALSE, 33.0, 'ROUTINE', 12, 'lesion-cv-v1', '2026-09-14 15:30:00'),
(5, 'OD', 52.0, FALSE, NULL, 'Ungradable',    NULL, 0, 0, 0, FALSE, NULL, 'RETAKE', NULL, 'lesion-cv-v1', '2026-10-01 12:00:00');
