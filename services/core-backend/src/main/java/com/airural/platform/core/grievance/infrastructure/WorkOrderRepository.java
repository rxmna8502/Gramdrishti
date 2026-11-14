/*
 * Purpose: Spring Data repository for Gram Panchayat engineering work orders.
 * Why it exists: Enables lookup by work order ID, ticket ID, and grievance ID.
 * Architecture fit: Infrastructure adapter in the Civic bounded context.
 */
package com.airural.platform.core.grievance.infrastructure;

import com.airural.platform.core.grievance.domain.WorkOrderEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface WorkOrderRepository extends JpaRepository<WorkOrderEntity, UUID> {
    Optional<WorkOrderEntity> findByOrderId(String orderId);

    Optional<WorkOrderEntity> findByTicketId(String ticketId);

    List<WorkOrderEntity> findByGrievanceId(UUID grievanceId);

    Page<WorkOrderEntity> findAllByOrderByDateIssuedDesc(Pageable pageable);
}
