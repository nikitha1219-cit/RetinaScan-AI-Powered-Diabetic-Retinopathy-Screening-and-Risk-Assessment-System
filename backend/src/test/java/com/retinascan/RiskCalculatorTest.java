package com.retinascan;

import com.retinascan.model.Patient;
import com.retinascan.service.RiskCalculator;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;

class RiskCalculatorTest {

    private final RiskCalculator calc = new RiskCalculator();

    @Test
    void healthyWellControlledPatientIsLowRisk() {
        Patient p = new Patient();
        p.setHba1c(new BigDecimal("6.5"));
        p.setDiabetesSinceYear(LocalDate.now().getYear() - 2);
        double s = calc.calculate(0, false, p);
        assertEquals("LOW", calc.category(s));
    }

    @Test
    void severeDiseaseWithPoorControlIsHighRisk() {
        Patient p = new Patient();
        p.setHba1c(new BigDecimal("10.0"));
        p.setSystolicBp(165);
        p.setOnInsulin(true);
        p.setDiabetesSinceYear(LocalDate.now().getYear() - 20);
        double s = calc.calculate(3, true, p);
        assertEquals("HIGH", calc.category(s));
        assertTrue(s <= 100);
    }

    @Test
    void higherGradeNeverLowersRisk() {
        Patient p = new Patient();
        for (int g = 1; g <= 4; g++) {
            assertTrue(calc.calculate(g, false, p) > calc.calculate(g - 1, false, p));
        }
    }
}
