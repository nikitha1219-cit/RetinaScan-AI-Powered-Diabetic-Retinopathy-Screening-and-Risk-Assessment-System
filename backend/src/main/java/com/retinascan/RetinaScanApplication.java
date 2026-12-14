package com.retinascan;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * RetinaScan AI - Diabetic Retinopathy Screening backend.
 * Manages patients and screenings, calls the Python AI service and
 * combines the AI grade with clinical data into a personal risk score.
 */
@SpringBootApplication
public class RetinaScanApplication {
    public static void main(String[] args) {
        SpringApplication.run(RetinaScanApplication.class, args);
    }
}
