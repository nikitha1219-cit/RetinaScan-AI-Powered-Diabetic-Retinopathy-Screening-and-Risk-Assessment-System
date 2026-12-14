package com.retinascan.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "screenings")
public class Screening {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id")
    private Patient patient;

    @Column(length = 2, nullable = false)
    private String eye; // OD = right, OS = left

    @Column(name = "image_path")
    private String imagePath;

    @Column(name = "quality_score") private Double qualityScore;
    @Column(name = "quality_ok") private Boolean qualityOk;
    @Column(name = "dr_grade") private Integer drGrade;
    @Column(name = "dr_label") private String drLabel;
    private Double confidence;
    private Integer microaneurysms = 0;
    private Integer hemorrhages = 0;
    private Integer exudates = 0;
    @Column(name = "macular_edema_risk") private Boolean macularEdemaRisk = false;
    @Column(name = "risk_score") private Double riskScore;
    private String referral;
    @Column(name = "followup_months") private Integer followupMonths;
    @Column(name = "model_used") private String modelUsed;
    @Column(name = "doctor_notes", columnDefinition = "TEXT") private String doctorNotes;
    @Column(name = "reviewed_by") private String reviewedBy;
    @Column(name = "screened_at") private LocalDateTime screenedAt = LocalDateTime.now();

    public Long getPatientId() { return patient == null ? null : patient.getId(); }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Patient getPatient() { return patient; }
    public void setPatient(Patient patient) { this.patient = patient; }
    public String getEye() { return eye; }
    public void setEye(String eye) { this.eye = eye; }
    public String getImagePath() { return imagePath; }
    public void setImagePath(String imagePath) { this.imagePath = imagePath; }
    public Double getQualityScore() { return qualityScore; }
    public void setQualityScore(Double qualityScore) { this.qualityScore = qualityScore; }
    public Boolean getQualityOk() { return qualityOk; }
    public void setQualityOk(Boolean qualityOk) { this.qualityOk = qualityOk; }
    public Integer getDrGrade() { return drGrade; }
    public void setDrGrade(Integer drGrade) { this.drGrade = drGrade; }
    public String getDrLabel() { return drLabel; }
    public void setDrLabel(String drLabel) { this.drLabel = drLabel; }
    public Double getConfidence() { return confidence; }
    public void setConfidence(Double confidence) { this.confidence = confidence; }
    public Integer getMicroaneurysms() { return microaneurysms; }
    public void setMicroaneurysms(Integer microaneurysms) { this.microaneurysms = microaneurysms; }
    public Integer getHemorrhages() { return hemorrhages; }
    public void setHemorrhages(Integer hemorrhages) { this.hemorrhages = hemorrhages; }
    public Integer getExudates() { return exudates; }
    public void setExudates(Integer exudates) { this.exudates = exudates; }
    public Boolean getMacularEdemaRisk() { return macularEdemaRisk; }
    public void setMacularEdemaRisk(Boolean macularEdemaRisk) { this.macularEdemaRisk = macularEdemaRisk; }
    public Double getRiskScore() { return riskScore; }
    public void setRiskScore(Double riskScore) { this.riskScore = riskScore; }
    public String getReferral() { return referral; }
    public void setReferral(String referral) { this.referral = referral; }
    public Integer getFollowupMonths() { return followupMonths; }
    public void setFollowupMonths(Integer followupMonths) { this.followupMonths = followupMonths; }
    public String getModelUsed() { return modelUsed; }
    public void setModelUsed(String modelUsed) { this.modelUsed = modelUsed; }
    public String getDoctorNotes() { return doctorNotes; }
    public void setDoctorNotes(String doctorNotes) { this.doctorNotes = doctorNotes; }
    public String getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(String reviewedBy) { this.reviewedBy = reviewedBy; }
    public LocalDateTime getScreenedAt() { return screenedAt; }
    public void setScreenedAt(LocalDateTime screenedAt) { this.screenedAt = screenedAt; }
}
