/*
 * Purpose: Defines API contracts for the platform activity, security audit, and active session monitoring endpoints.
 * Why it exists: Keeps forensic audit feeds, anomaly summaries, and session control contracts strictly typed.
 * Architecture fit: Web DTO contracts for the identity audit and security monitoring portal.
 */
package com.airural.platform.core.identity.web.dto;

import com.airural.platform.core.identity.domain.AccountStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Activity monitoring and security audit DTOs. */
public final class ActivityDtos {
    private ActivityDtos() {
    }

    /** Enriched audit activity record with actor profile metadata. */
    public record ActivityEventResponse(
            UUID id,
            UUID actorUserId,
            String actorEmail,
            String actorUsername,
            String actorFullName,
            List<String> actorRoles,
            String eventType,
            String category,
            String outcome,
            String ipAddress,
            String userAgent,
            String details,
            Instant createdAt) {
    }

    /** Aggregated counts for a single audit event type. */
    public record EventTypeCount(
            String eventType,
            String category,
            long total,
            long successes,
            long failures) {
    }

    /** Security or behavioral anomaly alert detected within the reporting window. */
    public record AnomalyAlert(
            String severity,
            String code,
            String title,
            String description,
            String target,
            long count,
            Instant lastSeenAt) {
    }

    /** Platform security & user activity dashboard summary. */
    public record ActivitySummaryResponse(
            int windowHours,
            Instant generatedAt,
            long totalEventsAllTime,
            long windowEvents,
            long windowSuccesses,
            long windowFailures,
            long loginSucceededCount,
            long loginFailedCount,
            long passwordChangeCount,
            long registrationCount,
            long logoutCount,
            long tokenRefreshCount,
            long emailOtpCount,
            long adminActionCount,
            long activeSessionsCount,
            long uniqueActiveUsersWindow,
            long uniqueSourceIpsWindow,
            long totalUsers,
            long activeUsers,
            long deactivatedUsers,
            List<EventTypeCount> byEventType,
            List<AnomalyAlert> alerts) {
    }

    /** Active refresh-token session representation (never exposes token hashes). */
    public record ActiveSessionResponse(
            UUID sessionId,
            UUID userId,
            String email,
            String username,
            String fullName,
            List<String> roles,
            Instant createdAt,
            Instant expiresAt) {
    }

    /** Per-user activity overview for directory and security posture views. */
    public record UserActivityOverview(
            UUID userId,
            String username,
            String email,
            String fullName,
            AccountStatus status,
            List<String> roles,
            Instant lastLoginAt,
            int activeSessionCount,
            long recentEventCount,
            long recentFailureCount,
            Instant lastActivityAt) {
    }

    /** Portal BFF security/audit telemetry event submission payload. */
    public record PortalActivityEventRequest(
            @NotBlank @Size(max = 80) String eventType,
            @NotBlank @Size(max = 16) String outcome,
            @Size(max = 500) String details) {
    }
}
