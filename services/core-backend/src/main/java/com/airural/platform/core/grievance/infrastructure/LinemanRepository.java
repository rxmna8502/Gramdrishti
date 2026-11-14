/*
 * Purpose: Spring Data repository for field linemen.
 * Why it exists: Enables queries by availability and jurisdiction village.
 * Architecture fit: Infrastructure adapter in the Civic bounded context.
 */
package com.airural.platform.core.grievance.infrastructure;

import com.airural.platform.core.grievance.domain.LinemanEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface LinemanRepository extends JpaRepository<LinemanEntity, UUID> {
    List<LinemanEntity> findByIsAvailableTrue();

    List<LinemanEntity> findByJurisdictionVillageContainingIgnoreCase(String village);
}
