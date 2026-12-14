package com.retinascan.service;

import com.retinascan.model.Patient;
import org.springframework.stereotype.Component;

/**
 * Personalised progression-risk score (0-100).
 * Combines the AI retinal grade with known clinical risk factors for DR progression:
 * diabetes duration, HbA1c, blood pressure, insulin use and macular edema signs.
 * Weights are illustrative and should be calibrated on local clinical data.
 */
@Component
public class RiskCalculator {

    public double calculate(Integer drGrade, boolean macularEdema, Patient p) {
        double score = 0;
        int g = drGrade == null ? 0 : drGrade;
        score += new double[]{5, 22, 40, 58, 68}[g];               // retinal findings (max 68)

        if (macularEdema) score += 8;

        Integer dur = p == null ? null : p.getDiabetesDurationYears();
        if (dur != null) score += Math.min(10, dur * 0.5);          // up to 10 for 20+ years

        if (p != null && p.getHba1c() != null) {
            double a = p.getHba1c().doubleValue();
            if (a > 7.0) score += Math.min(8, (a - 7.0) * 3);       // poor glycaemic control
        }
        if (p != null && p.getSystolicBp() != null && p.getSystolicBp() > 130) {
            score += Math.min(4, (p.getSystolicBp() - 130) / 10.0);
        }
        if (p != null && Boolean.TRUE.equals(p.getOnInsulin())) score += 2;

        return Math.round(Math.min(100, score) * 10) / 10.0;
    }

    public String category(double score) {
        if (score >= 70) return "HIGH";
        if (score >= 40) return "MODERATE";
        return "LOW";
    }
}
