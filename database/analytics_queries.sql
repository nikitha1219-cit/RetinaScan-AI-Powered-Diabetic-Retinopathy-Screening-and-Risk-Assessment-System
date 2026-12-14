-- Useful analytics queries for clinics / research
USE retinascan;

-- 1. Patients who need urgent referral
SELECT * FROM v_urgent_referrals;

-- 2. DR prevalence by grade
SELECT dr_label, total,
       ROUND(100.0 * total / (SELECT COUNT(*) FROM screenings WHERE dr_grade IS NOT NULL), 1) AS pct
FROM v_grade_distribution WHERE dr_grade IS NOT NULL ORDER BY dr_grade;

-- 3. Average HbA1c per DR grade (shows glycaemic control link)
SELECT s.dr_grade, ROUND(AVG(p.hba1c), 2) AS avg_hba1c, COUNT(*) AS eyes
FROM screenings s JOIN patients p ON p.id = s.patient_id
WHERE s.dr_grade IS NOT NULL
GROUP BY s.dr_grade ORDER BY s.dr_grade;

-- 4. Progression: patients whose grade worsened between two screenings of the same eye
SELECT p.patient_code, a.eye, a.dr_grade AS old_grade, b.dr_grade AS new_grade, b.screened_at
FROM screenings a
JOIN screenings b ON a.patient_id = b.patient_id AND a.eye = b.eye AND b.screened_at > a.screened_at
JOIN patients p ON p.id = a.patient_id
WHERE b.dr_grade > a.dr_grade;

-- 5. Patients overdue for follow-up
SELECT p.patient_code, p.full_name, l.eye, l.screened_at, l.followup_months
FROM v_latest_screening l JOIN patients p ON p.id = l.patient_id
WHERE l.followup_months IS NOT NULL
  AND DATE_ADD(l.screened_at, INTERVAL l.followup_months MONTH) < CURRENT_DATE;

-- 6. Image quality rejection rate (camera / operator training indicator)
SELECT ROUND(100.0 * SUM(CASE WHEN quality_ok = FALSE THEN 1 ELSE 0 END) / COUNT(*), 1) AS reject_pct
FROM screenings;
