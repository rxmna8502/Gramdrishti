/*
 * Purpose: Writes audit events for identity actions and pushes enriched security events to live monitoring subscribers.
 * Why it exists: Authentication, password, and RBAC workflows must leave immutable DB + outbox evidence and live security telemetry.
 * Architecture fit: Implements the approved audit logging foundation.
 */
package com.airural.platform.core.identity.application;

import com.airural.platform.core.events.application.OutboxService;
import com.airural.platform.core.identity.domain.AuditEventEntity;
import com.airural.platform.core.identity.domain.AuditOutcome;
import com.airural.platform.core.identity.domain.RoleEntity;
import com.airural.platform.core.identity.domain.UserAccountEntity;
import com.airural.platform.core.identity.infrastructure.AuditEventRepository;
import com.airural.platform.core.identity.infrastructure.UserAccountRepository;
import com.airural.platform.core.identity.web.dto.ActivityDtos.ActivityEventResponse;
import com.airural.platform.shared.events.*;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Application service for audit event persistence and live broadcasting. */
@Service
public class AuditService {
    private final AuditEventRepository auditEventRepository;
    private final OutboxService outboxService;
    private final UserAccountRepository userAccountRepository;
    private final ActivityStreamBroadcaster activityBroadcaster;

    public AuditService(
            AuditEventRepository auditEventRepository,
            OutboxService outboxService,
            UserAccountRepository userAccountRepository,
            ActivityStreamBroadcaster activityBroadcaster) {
        this.auditEventRepository = auditEventRepository;
        this.outboxService = outboxService;
        this.userAccountRepository = userAccountRepository;
        this.activityBroadcaster = activityBroadcaster;
    }

    /** Persists an audit event in a separate transaction when possible. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(UUID actorUserId, String eventType, AuditOutcome outcome, String ipAddress, String userAgent, String details) {
        AuditEventEntity audit = auditEventRepository.save(new AuditEventEntity(actorUserId, eventType, outcome, ipAddress, userAgent, details));
        outboxService.enqueue(
                EventTopic.AUDIT_CREATED,
                "AUDIT",
                audit.id(),
                null,
                actorUserId,
                new EventPayloads.AuditPayload(audit.id(), actorUserId, audit.eventType(), audit.outcome().name(), audit.createdAt()));
        broadcastSafely(audit);
    }

    private void broadcastSafely(AuditEventEntity audit) {
        try {
            Optional<UserAccountEntity> actor = audit.actorUserId() == null
                    ? Optional.empty()
                    : userAccountRepository.findWithRolesById(audit.actorUserId());
            String email = actor.map(UserAccountEntity::email)
                    .orElseGet(() -> extractFallbackEmail(audit.details()));
            String username = actor.map(UserAccountEntity::username).orElse(null);
            String fullName = actor.map(UserAccountEntity::fullName).orElse(null);
            List<String> roles = actor
                    .map(u -> u.roles().stream().map(RoleEntity::name).sorted().toList())
                    .orElse(List.of());

            activityBroadcaster.broadcast(new ActivityEventResponse(
                    audit.id(),
                    audit.actorUserId(),
                    email,
                    username,
                    fullName,
                    roles,
                    audit.eventType(),
                    categorizeEventType(audit.eventType()),
                    audit.outcome().name(),
                    audit.ipAddress(),
                    audit.userAgent(),
                    audit.details(),
                    audit.createdAt()));
        } catch (RuntimeException ignored) {
            // Live telemetry delivery must never abort or roll back durable audit persistence.
        }
    }

    /** Maps raw audit event type strings into high-level monitoring categories. */
    public static String categorizeEventType(String eventType) {
        if (eventType == null) {
            return "OPERATIONS";
        }
        String upper = eventType.toUpperCase();
        if (upper.startsWith("PASSWORD")) {
            return "PASSWORD";
        }
        if (upper.startsWith("LOGIN")
                || upper.startsWith("EMAIL_")
                || upper.startsWith("TOKEN_")
                || upper.equals("LOGOUT")
                || upper.contains("SESSION")) {
            return "AUTH";
        }
        if (upper.startsWith("USER_")
                || upper.startsWith("ROLE_")
                || upper.startsWith("ORGANIZATION_")
                || upper.startsWith("PERMISSION_")
                || upper.startsWith("ADMIN_")
                || upper.startsWith("ACTIVITY_")) {
            return "IDENTITY";
        }
        return "OPERATIONS";
    }

    private static String extractFallbackEmail(String details) {
        if (details == null || details.isBlank()) {
            return null;
        }
        String trimmed = details.trim();
        if (trimmed.contains("@") && !trimmed.contains(" ") && !trimmed.contains(";")) {
            return trimmed.replaceFirst("^unknown_email:", "").replaceFirst("^target=", "");
        }
        return null;
    }
}
