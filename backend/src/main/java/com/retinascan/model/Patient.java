package com.retinascan.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "patients")
public class Patient {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "patient_code", unique = true, nullable = false, length = 20)
    private String patientCode;

    @NotBlank
    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    private String gender;

    @Column(name = "date_of_birth")
    private LocalDate dateOfBirth;

    private String phone;

    @Column(name = "diabetes_type")
    private String diabetesType = "TYPE2";

    @Column(name = "diabetes_since_year")
    private Integer diabetesSinceYear;

    @DecimalMin("3.0") @DecimalMax("20.0")
    @Column(precision = 4, scale = 1)
    private BigDecimal hba1c;

    @Column(name = "systolic_bp")
    private Integer systolicBp;

    @Column(name = "on_insulin")
    private Boolean onInsulin = false;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    // ---------- derived helpers ----------
    public Integer getAge() {
        return dateOfBirth == null ? null : LocalDate.now().getYear() - dateOfBirth.getYear();
    }

    public Integer getDiabetesDurationYears() {
        return diabetesSinceYear == null ? null : LocalDate.now().getYear() - diabetesSinceYear;
    }

    // ---------- getters / setters ----------
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getPatientCode() { return patientCode; }
    public void setPatientCode(String patientCode) { this.patientCode = patientCode; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public String getGender() { return gender; }
    public void setGender(String gender) { this.gender = gender; }
    public LocalDate getDateOfBirth() { return dateOfBirth; }
    public void setDateOfBirth(LocalDate dateOfBirth) { this.dateOfBirth = dateOfBirth; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getDiabetesType() { return diabetesType; }
    public void setDiabetesType(String diabetesType) { this.diabetesType = diabetesType; }
    public Integer getDiabetesSinceYear() { return diabetesSinceYear; }
    public void setDiabetesSinceYear(Integer diabetesSinceYear) { this.diabetesSinceYear = diabetesSinceYear; }
    public BigDecimal getHba1c() { return hba1c; }
    public void setHba1c(BigDecimal hba1c) { this.hba1c = hba1c; }
    public Integer getSystolicBp() { return systolicBp; }
    public void setSystolicBp(Integer systolicBp) { this.systolicBp = systolicBp; }
    public Boolean getOnInsulin() { return onInsulin; }
    public void setOnInsulin(Boolean onInsulin) { this.onInsulin = onInsulin; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
