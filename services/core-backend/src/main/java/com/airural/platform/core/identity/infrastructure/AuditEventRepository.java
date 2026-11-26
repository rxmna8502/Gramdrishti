/*
 * Purpose: Provides persistence access to audit events.
 * Why it exists: Identity actions must be recorded for security monitoring and compliance.
 * Architecture fit: Infrastructure adapter for audit logging.
 */
package com.airural.platform.core.identity.infrastructure;

import com.airural.platform.core.identity.domain.AuditEventEntity;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

/** Repository for audit events. */
public interface AuditEventRepository extends JpaRepository<AuditEventEntity, UUID>, JpaSpecificationExecutor<AuditEventEntity> {
    List<AuditEventEntity> findByCreatedAtAfterOrderByCreatedAtDesc(Instant since);

    List<AuditEventEntity> findTop200ByOrderByCreatedAtDesc();
}
