package com.retinascan.repository;

import com.retinascan.model.Screening;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface ScreeningRepository extends JpaRepository<Screening, Long> {

    List<Screening> findByPatient_IdOrderByScreenedAtDesc(Long patientId);

    List<Screening> findByReferralOrderByScreenedAtDesc(String referral);

    @Query("select s.drGrade, count(s) from Screening s where s.drGrade is not null group by s.drGrade order by s.drGrade")
    List<Object[]> gradeDistribution();

    @Query("select avg(s.riskScore) from Screening s where s.riskScore is not null")
    Double averageRisk();
}
