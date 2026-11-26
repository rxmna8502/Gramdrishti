/*
 * Purpose: Exposes security audit trails, active sessions, anomaly alerts, CSV export, and real-time activity SSE endpoints.
 * Why it exists: Auditors and administrators require a dedicated authenticated control plane to monitor all user and platform activity.
 * Architecture fit: REST & SSE controller for the Security & Activity Monitoring Portal.
 */
package com.airural.platform.core.identity.web;

import com.airural.platform.core.common.ApiResponse;
import com.airural.platform.core.common.RequestIds;
import com.airural.platform.core.common.RequestMetadata;
import com.airural.platform.core.identity.application.ActivityAuditService;
import com.airural.platform.core.identity.application.ActivityStreamBroadcaster;
import com.airural.platform.core.identity.application.AuditService;
import com.airural.platform.core.identity.domain.AuditOutcome;
import com.airural.platform.core.identity.security.AuthenticatedUser;
import com.airural.platform.core.identity.web.dto.ActivityDtos.*;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** REST controller for security audit, platform activity logs, and active session governance. */
@RestController
@RequestMapping("/api/v1/admin/activity")
public class ActivityAuditController {
    private final ActivityAuditService activityService;
    private final ActivityStreamBroadcaster broadcaster;
    private final AuditService auditService;

    public ActivityAuditController(
            ActivityAuditService activityService,
            ActivityStreamBroadcaster broadcaster,
            AuditService auditService) {
        this.activityService = activityService;
        this.broadcaster = broadcaster;
        this.auditService = auditService;
    }

    @Operation(summary = "Activity summary", description = "Returns security KPIs, event counts by type, and detected behavioral anomalies.")
    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<ActivitySummaryResponse>> summary(
            @RequestParam(defaultValue = "24") int windowHours,
            HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.success(activityService.summary(windowHours), RequestIds.from(request)));
    }

    @Operation(summary = "List activity events", description = "Returns paginated, filterable security and audit activity records.")
    @GetMapping("/events")
    public ResponseEntity<ApiResponse<Page<ActivityEventResponse>>> events(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String eventType,
            @RequestParam(required = false) AuditOutcome outcome,
            @RequestParam(required = false) UUID actorUserId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            Pageable pageable,
            HttpServletRequest request) {
        Page<ActivityEventResponse> result = activityService.listEvents(q, category, eventType, outcome, actorUserId, from, to, pageable);
        return ResponseEntity.ok(ApiResponse.success(result, RequestIds.from(request)));
    }

    @Operation(summary = "Export activity CSV", description = "Downloads filtered audit activity rows as CSV and audits the export action.")
    @GetMapping("/export")
    public ResponseEntity<byte[]> exportCsv(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String eventType,
            @RequestParam(required = false) AuditOutcome outcome,
            @RequestParam(required = false) UUID actorUserId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            HttpServletRequest request) {
        String csv = activityService.exportCsv(q, category, eventType, outcome, actorUserId, from, to);
        UUID actorId = principal != null ? principal.userId() : null;
        auditService.record(
                actorId,
                "ACTIVITY_EXPORT_DOWNLOADED",
                AuditOutcome.SUCCESS,
                RequestMetadata.clientIp(request),
                RequestMetadata.userAgent(request),
                "category=" + (category == null ? "ALL" : category));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"gramdristi-activity-audit.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(csv.getBytes(StandardCharsets.UTF_8));
    }

    @Operation(summary = "List active sessions", description = "Returns currently active unexpired refresh-token sessions.")
    @GetMapping("/sessions")
    public ResponseEntity<ApiResponse<List<ActiveSessionResponse>>> sessions(HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.success(activityService.listActiveSessions(), RequestIds.from(request)));
    }

    @Operation(summary = "Revoke active session", description = "Force-revokes a single active user refresh session.")
    @PostMapping("/sessions/{sessionId}/revoke")
    public ResponseEntity<ApiResponse<Map<String, Object>>> revokeSession(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID sessionId,
            HttpServletRequest request) {
        UUID actorId = principal != null ? principal.userId() : null;
        activityService.revokeSession(
                actorId,
                sessionId,
                RequestMetadata.clientIp(request),
                RequestMetadata.userAgent(request));
        return ResponseEntity.ok(ApiResponse.success(Map.of("revoked", true, "sessionId", sessionId), RequestIds.from(request)));
    }

    @Operation(summary = "Revoke user sessions", description = "Force-revokes all active sessions for a user account.")
    @PostMapping("/users/{userId}/revoke-sessions")
    public ResponseEntity<ApiResponse<Map<String, Object>>> revokeUserSessions(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID userId,
            HttpServletRequest request) {
        UUID actorId = principal != null ? principal.userId() : null;
        int count = activityService.revokeAllUserSessions(
                actorId,
                userId,
                RequestMetadata.clientIp(request),
                RequestMetadata.userAgent(request));
        return ResponseEntity.ok(ApiResponse.success(Map.of("revokedCount", count, "userId", userId), RequestIds.from(request)));
    }

    @Operation(summary = "User activity directory", description = "Lists users alongside recent activity counts and active session counts.")
    @GetMapping("/users")
    public ResponseEntity<ApiResponse<List<UserActivityOverview>>> usersDirectory(HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.success(activityService.listUserActivityDirectory(), RequestIds.from(request)));
    }

    @Operation(summary = "Real-time activity stream", description = "Authenticated SSE stream of security and platform audit activity.")
    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream() {
        return broadcaster.subscribe();
    }

    @Operation(summary = "Record authenticated portal event", description = "Records high-value security or operator actions reported by authenticated portal BFF routes.")
    @PostMapping("/portal-event")
    public ResponseEntity<ApiResponse<Void>> recordPortalEvent(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody PortalActivityEventRequest body,
            HttpServletRequest request) {
        AuditOutcome outcome = "FAILURE".equalsIgnoreCase(body.outcome()) ? AuditOutcome.FAILURE : AuditOutcome.SUCCESS;
        UUID actorId = principal != null ? principal.userId() : null;
        auditService.record(
                actorId,
                body.eventType().trim().toUpperCase(),
                outcome,
                RequestMetadata.clientIp(request),
                RequestMetadata.userAgent(request),
                body.details());
        return ResponseEntity.ok(ApiResponse.success(null, RequestIds.from(request)));
    }
}
