/*
 * Purpose: Spring Data repository for citizen grievances.
 * Why it exists: Enables lookup by ticket ID, citizen phone, asset tag, and status.
 * Architecture fit: Infrastructure adapter in the Civic bounded context.
 */
package com.airural.platform.core.grievance.infrastructure;

import com.airural.platform.core.grievance.domain.GrievanceEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface GrievanceRepository extends JpaRepository<GrievanceEntity, UUID> {
    Optional<GrievanceEntity> findByTicketId(String ticketId);

    List<GrievanceEntity> findByCitizenPhone(String citizenPhone);

    List<GrievanceEntity> findByAssetTag(String assetTag);

    List<GrievanceEntity> findByStatus(String status);

    @Query("SELECT g FROM GrievanceEntity g WHERE " +
           "(:status IS NULL OR g.status = :status) AND " +
           "(:category IS NULL OR g.category = :category) AND " +
           "(:searchTerm IS NULL OR LOWER(g.ticketId) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           " LOWER(g.citizenName) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           " g.citizenPhone LIKE CONCAT('%', :searchTerm, '%') OR " +
           " LOWER(g.assetTag) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           " LOWER(g.village) LIKE LOWER(CONCAT('%', :searchTerm, '%'))) " +
           "ORDER BY g.createdAt DESC")
    Page<GrievanceEntity> searchGrievances(
            @Param("status") String status,
            @Param("category") String category,
            @Param("searchTerm") String searchTerm,
            Pageable pageable);

    @Query("SELECT COUNT(g) FROM GrievanceEntity g WHERE g.status <> 'resolved'")
    long countActiveGrievances();
}
