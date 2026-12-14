package com.retinascan.controller;

import com.retinascan.model.Patient;
import com.retinascan.model.Screening;
import com.retinascan.repository.PatientRepository;
import com.retinascan.repository.ScreeningRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/patients")
public class PatientController {

    private final PatientRepository patients;
    private final ScreeningRepository screenings;

    public PatientController(PatientRepository patients, ScreeningRepository screenings) {
        this.patients = patients;
        this.screenings = screenings;
    }

    @GetMapping
    public List<Patient> list(@RequestParam(required = false) String q) {
        if (q == null || q.isBlank()) return patients.findAll();
        return patients.findByFullNameContainingIgnoreCaseOrPatientCodeContainingIgnoreCase(q, q);
    }

    @GetMapping("/{id}")
    public ResponseEntity<Patient> get(@PathVariable Long id) {
        return patients.findById(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Patient create(@Valid @RequestBody Patient p) {
        p.setId(null);
        boolean autoCode = p.getPatientCode() == null || p.getPatientCode().isBlank();
        if (autoCode) p.setPatientCode("TMP-" + java.util.UUID.randomUUID().toString().substring(0, 8));
        Patient saved = patients.save(p);
        if (autoCode) {
            saved.setPatientCode(String.format("PT-%04d", saved.getId()));
            saved = patients.save(saved);
        }
        return saved;
    }

    @PutMapping("/{id}")
    public ResponseEntity<Patient> update(@PathVariable Long id, @Valid @RequestBody Patient p) {
        return patients.findById(id).map(existing -> {
            p.setId(id);
            p.setPatientCode(existing.getPatientCode());
            p.setCreatedAt(existing.getCreatedAt());
            return ResponseEntity.ok(patients.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        if (!patients.existsById(id)) return ResponseEntity.notFound().build();
        screenings.deleteAll(screenings.findByPatient_IdOrderByScreenedAtDesc(id));
        patients.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/screenings")
    public List<Screening> history(@PathVariable Long id) {
        return screenings.findByPatient_IdOrderByScreenedAtDesc(id);
    }
}
