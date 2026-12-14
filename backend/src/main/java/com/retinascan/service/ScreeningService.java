package com.retinascan.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.retinascan.model.Patient;
import com.retinascan.model.Screening;
import com.retinascan.repository.PatientRepository;
import com.retinascan.repository.ScreeningRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;

@Service
public class ScreeningService {

    private final AiClient ai;
    private final RiskCalculator risk;
    private final PatientRepository patients;
    private final ScreeningRepository screenings;
    private final Path uploadDir;

    public ScreeningService(AiClient ai, RiskCalculator risk, PatientRepository patients,
                            ScreeningRepository screenings, @Value("${app.upload-dir}") String uploadDir) {
        this.ai = ai;
        this.risk = risk;
        this.patients = patients;
        this.screenings = screenings;
        this.uploadDir = Path.of(uploadDir);
    }

    /** Runs AI analysis, stores the image and the result, returns screening + visual explanation. */
    public Map<String, Object> screen(Long patientId, String eye, MultipartFile file) throws IOException, InterruptedException {
        Patient p = patients.findById(patientId)
                .orElseThrow(() -> new NoSuchElementException("Patient " + patientId + " not found"));
        if (!eye.equals("OD") && !eye.equals("OS")) throw new IllegalArgumentException("eye must be OD or OS");

        byte[] bytes = file.getBytes();
        JsonNode r = ai.analyze(bytes, Objects.requireNonNullElse(file.getOriginalFilename(), "eye.jpg"));

        Files.createDirectories(uploadDir);
        String ext = Optional.ofNullable(file.getOriginalFilename()).filter(n -> n.contains("."))
                .map(n -> n.substring(n.lastIndexOf('.'))).orElse(".jpg");
        Path saved = uploadDir.resolve(p.getPatientCode() + "_" + eye + "_" + System.currentTimeMillis() + ext);
        Files.write(saved, bytes);

        Screening s = new Screening();
        s.setPatient(p);
        s.setEye(eye);
        s.setImagePath(saved.toString());
        s.setQualityScore(r.path("quality").path("score").asDouble());
        s.setQualityOk(r.path("quality").path("ok").asBoolean());
        s.setDrGrade(r.path("grade").isNull() ? null : r.path("grade").asInt());
        s.setDrLabel(r.path("label").asText());
        s.setConfidence(Math.round(r.path("confidence").asDouble() * 1000) / 10.0);
        s.setMicroaneurysms(r.path("lesions").path("microaneurysms").asInt());
        s.setHemorrhages(r.path("lesions").path("hemorrhages").asInt());
        s.setExudates(r.path("lesions").path("exudates").asInt());
        s.setMacularEdemaRisk(r.path("macular_edema_risk").asBoolean());
        s.setReferral(r.path("referral").asText());
        s.setFollowupMonths(r.path("followup_months").isNull() ? null : r.path("followup_months").asInt());
        s.setModelUsed(r.path("model_used").asText());
        if (Boolean.TRUE.equals(s.getQualityOk())) {
            s.setRiskScore(risk.calculate(s.getDrGrade(), s.getMacularEdemaRisk(), p));
        }
        screenings.save(s);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("screening", s);
        out.put("riskCategory", s.getRiskScore() == null ? null : risk.category(s.getRiskScore()));
        out.put("ai", r);
        out.put("progression", progression(p.getId(), eye, s));
        return out;
    }

    /** Compares with the previous screening of the same eye: IMPROVED / STABLE / WORSENED. */
    private String progression(Long patientId, String eye, Screening current) {
        return screenings.findByPatient_IdOrderByScreenedAtDesc(patientId).stream()
                .filter(x -> x.getEye().equals(eye) && !x.getId().equals(current.getId()) && x.getDrGrade() != null)
                .findFirst()
                .map(prev -> {
                    if (current.getDrGrade() == null) return "UNKNOWN";
                    int d = current.getDrGrade() - prev.getDrGrade();
                    return d > 0 ? "WORSENED" : d < 0 ? "IMPROVED" : "STABLE";
                }).orElse("FIRST_SCREENING");
    }

    public Map<String, Object> stats() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("patients", patients.count());
        m.put("screenings", screenings.count());
        Map<Integer, Long> dist = new TreeMap<>();
        for (Object[] row : screenings.gradeDistribution()) dist.put((Integer) row[0], (Long) row[1]);
        m.put("gradeDistribution", dist);
        m.put("urgentReferrals", screenings.findByReferralOrderByScreenedAtDesc("URGENT").size());
        m.put("averageRisk", screenings.averageRisk());
        m.put("aiServiceUp", ai.isUp());
        return m;
    }
}
