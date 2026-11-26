/*
 * Purpose: Exposes current-user identity APIs.
 * Why it exists: Authenticated clients need access to their profile and authorities.
 * Architecture fit: REST adapter for user management.
 */
package com.airural.platform.core.identity.web;

import com.airural.platform.core.common.ApiResponse;
import com.airural.platform.core.common.RequestIds;
import com.airural.platform.core.common.RequestMetadata;
import com.airural.platform.core.identity.application.ActivityAuditService;
import com.airural.platform.core.identity.application.AuditService;
import com.airural.platform.core.identity.application.AuthenticationService;
import com.airural.platform.core.identity.application.IdentityManagementService;
import com.airural.platform.core.identity.domain.AuditOutcome;
import com.airural.platform.core.identity.security.AuthenticatedUser;
import com.airural.platform.core.identity.web.dto.ActivityDtos.ActivityEventResponse;
import com.airural.platform.core.identity.web.dto.ActivityDtos.PortalActivityEventRequest;
import com.airural.platform.core.identity.web.dto.IdentityDtos.ChangePasswordRequest;
import com.airural.platform.core.identity.web.dto.IdentityDtos.PasswordChangeResponse;
import com.airural.platform.core.identity.web.dto.IdentityDtos.UserResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** REST controller for authenticated user APIs. */
@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    private final IdentityManagementService identityManagementService;
    private final AuthenticationService authenticationService;
    private final ActivityAuditService activityAuditService;
    private final AuditService auditService;

    public UserController(
            IdentityManagementService identityManagementService,
            AuthenticationService authenticationService,
            ActivityAuditService activityAuditService,
            AuditService auditService) {
        this.identityManagementService = identityManagementService;
        this.authenticationService = authenticationService;
        this.activityAuditService = activityAuditService;
        this.auditService = auditService;
    }

    /** Returns the current authenticated user. */
    @Operation(summary = "Get current user", description = "Returns the authenticated user's profile, roles, and permissions.")
    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserResponse>> me(
            @AuthenticationPrincipal AuthenticatedUser principal, HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                identityManagementService.currentUser(principal.userId()), RequestIds.from(request)));
    }

    /** Changes the authenticated user's password after current password verification. */
    @Operation(summary = "Change password", description = "Changes the signed-in user's password and revokes active refresh sessions.")
    @PostMapping("/me/password")
    public ResponseEntity<ApiResponse<PasswordChangeResponse>> changePassword(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody ChangePasswordRequest body,
            HttpServletRequest request) {
        PasswordChangeResponse response = authenticationService.changeOwnPassword(
                principal.userId(),
                body.currentPassword(),
                body.newPassword(),
                RequestMetadata.clientIp(request),
                RequestMetadata.userAgent(request));
        return ResponseEntity.ok(ApiResponse.success(response, RequestIds.from(request)));
    }

    /** Returns recent security activity events belonging strictly to the signed-in user. */
    @Operation(summary = "My security activity", description = "Returns the signed-in user's own authentication and password audit history.")
    @GetMapping("/me/activity")
    public ResponseEntity<ApiResponse<Page<ActivityEventResponse>>> myActivity(
            @AuthenticationPrincipal AuthenticatedUser principal,
            Pageable pageable,
            HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                activityAuditService.listMyActivity(principal.userId(), pageable), RequestIds.from(request)));
    }

    /** Records an access-denied or security notice tied strictly to the signed-in principal. */
    @Operation(summary = "Record portal access denial", description = "Audits rejected entry to a restricted portal for the authenticated principal.")
    @PostMapping("/me/access-denied")
    public ResponseEntity<ApiResponse<Void>> recordAccessDenied(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody PortalActivityEventRequest body,
            HttpServletRequest request) {
        String eventType = "ADMIN_PORTAL_ACCESS_DENIED".equalsIgnoreCase(body.eventType())
                ? "ADMIN_PORTAL_ACCESS_DENIED"
                : "ACTIVITY_PORTAL_ACCESS_DENIED";
        auditService.record(
                principal.userId(),
                eventType,
                AuditOutcome.FAILURE,
                RequestMetadata.clientIp(request),
                RequestMetadata.userAgent(request),
                body.details() == null ? principal.email() : principal.email() + " | " + body.details());
        return ResponseEntity.ok(ApiResponse.success(null, RequestIds.from(request)));
    }
}
