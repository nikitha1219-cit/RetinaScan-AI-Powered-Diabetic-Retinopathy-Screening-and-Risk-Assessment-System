package com.retinascan.controller;

import com.retinascan.model.Screening;
import com.retinascan.repository.ScreeningRepository;
import com.retinascan.service.ScreeningService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

@RestController
@RequestMapping("/api")
public class ScreeningController {

    private final ScreeningService service;
    private final ScreeningRepository screenings;

    public ScreeningController(ScreeningService service, ScreeningRepository screenings) {
        this.service = service;
        this.screenings = screenings;
    }

    @PostMapping(value = "/screenings", consumes = "multipart/form-data")
    public ResponseEntity<?> screen(@RequestParam Long patientId,
                                    @RequestParam String eye,
                                    @RequestParam("image") MultipartFile image) {
        try {
            return ResponseEntity.ok(service.screen(patientId, eye.toUpperCase(), image));
        } catch (NoSuchElementException e) {
            return ResponseEntity.status(404).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(502).body(Map.of("error", "AI service unavailable: " + e.getMessage()));
        }
    }

    /** Doctor review: confirm/override AI grade and add notes (human-in-the-loop). */
    @PatchMapping("/screenings/{id}/review")
    public ResponseEntity<Screening> review(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return screenings.findById(id).map(s -> {
            if (body.get("drGrade") != null) s.setDrGrade(((Number) body.get("drGrade")).intValue());
            if (body.get("drLabel") != null) s.setDrLabel(body.get("drLabel").toString());
            if (body.get("doctorNotes") != null) s.setDoctorNotes(body.get("doctorNotes").toString());
            if (body.get("reviewedBy") != null) s.setReviewedBy(body.get("reviewedBy").toString());
            return ResponseEntity.ok(screenings.save(s));
        }).orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/screenings/urgent")
    public List<Screening> urgent() {
        return screenings.findByReferralOrderByScreenedAtDesc("URGENT");
    }

    @GetMapping("/stats")
    public Map<String, Object> stats() {
        return service.stats();
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "UP", "service", "retinascan-backend");
    }
}
