/*
 * Purpose: Implements user, organization, role, and permission management workflows.
 * Why it exists: Identity administration needs governed application services behind RBAC-protected controllers.
 * Architecture fit: Application service for the approved user, organization, role, and permission modules.
 */
package com.airural.platform.core.identity.application;

import com.airural.platform.core.events.application.OutboxService;
import com.airural.platform.core.identity.domain.*;
import com.airural.platform.core.identity.infrastructure.*;
import com.airural.platform.core.identity.web.dto.IdentityDtos.*;
import com.airural.platform.shared.events.*;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Application service for identity management operations. */
@Service
public class IdentityManagementService {
    private final UserAccountRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final IdentityMapper mapper;
    private final AuditService auditService;
    private final OutboxService outboxService;

    public IdentityManagementService(
            UserAccountRepository userRepository,
            OrganizationRepository organizationRepository,
            RoleRepository roleRepository,
            PermissionRepository permissionRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            IdentityMapper mapper,
            AuditService auditService,
            OutboxService outboxService) {
        this.userRepository = userRepository;
        this.organizationRepository = organizationRepository;
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.mapper = mapper;
        this.auditService = auditService;
        this.outboxService = outboxService;
    }

    /** Returns the authenticated user's profile and authorities. */
    @Transactional(readOnly = true)
    public UserResponse currentUser(UUID userId) {
        return mapper.toUser(userRepository
                .findWithRolesById(userId)
                .orElseThrow(() -> new IdentityException("USER_NOT_FOUND", "User was not found", HttpStatus.NOT_FOUND)));
    }

    /** Lists all users. */
    @Transactional(readOnly = true)
    public List<UserResponse> listUsers() {
        return userRepository.findAll().stream()
                .map(user -> userRepository.findWithRolesById(user.id()).orElse(user))
                .map(mapper::toUser)
                .toList();
    }

    /** Deactivates a user account. */
    @Transactional
    public UserResponse deactivateUser(UUID userId) {
        return deactivateUser(null, userId, null, null);
    }

    /** Deactivates a user account, revokes active sessions, and audits the action. */
    @Transactional
    public UserResponse deactivateUser(UUID actorUserId, UUID userId, String ip, String userAgent) {
        UserAccountEntity user = userRepository
                .findWithRolesById(userId)
                .orElseThrow(() -> new IdentityException("USER_NOT_FOUND", "User was not found", HttpStatus.NOT_FOUND));
        user.deactivate();
        List<RefreshTokenEntity> activeTokens = refreshTokenRepository.findAllByUserIdAndIsActiveTrueAndRevokedAtIsNull(userId);
        activeTokens.forEach(RefreshTokenEntity::revoke);
        auditService.record(actorUserId, "USER_DEACTIVATED", AuditOutcome.SUCCESS, ip, userAgent,
                "target=" + user.email() + "; revoked_sessions=" + activeTokens.size());
        publishUser(EventTopic.USER_UPDATED, user);
        return mapper.toUser(user);
    }

    /** Reactivates a deactivated user account and audits the action. */
    @Transactional
    public UserResponse activateUser(UUID actorUserId, UUID userId, String ip, String userAgent) {
        UserAccountEntity user = userRepository
                .findWithRolesById(userId)
                .orElseThrow(() -> new IdentityException("USER_NOT_FOUND", "User was not found", HttpStatus.NOT_FOUND));
        user.activate();
        auditService.record(actorUserId, "USER_ACTIVATED", AuditOutcome.SUCCESS, ip, userAgent, "target=" + user.email());
        publishUser(EventTopic.USER_UPDATED, user);
        return mapper.toUser(user);
    }

    /** Resets a target user's password on behalf of an administrator and revokes existing sessions. */
    @Transactional
    public PasswordChangeResponse adminResetPassword(
            UUID actorUserId, UUID userId, String newPassword, String ip, String userAgent) {
        UserAccountEntity user = userRepository
                .findWithRolesById(userId)
                .orElseThrow(() -> new IdentityException("USER_NOT_FOUND", "User was not found", HttpStatus.NOT_FOUND));
        user.changePassword(passwordEncoder.encode(newPassword));
        List<RefreshTokenEntity> activeTokens = refreshTokenRepository.findAllByUserIdAndIsActiveTrueAndRevokedAtIsNull(userId);
        activeTokens.forEach(RefreshTokenEntity::revoke);
        Instant now = Instant.now();
        auditService.record(actorUserId, "PASSWORD_RESET_BY_ADMIN", AuditOutcome.SUCCESS, ip, userAgent,
                "target=" + user.email() + "; revoked_sessions=" + activeTokens.size());
        publishUser(EventTopic.USER_UPDATED, user);
        return new PasswordChangeResponse(now, activeTokens.size(), "User password reset and existing refresh sessions revoked.");
    }

    /** Replaces RBAC roles on a user account, revokes active refresh sessions, and audits the change. */
    @Transactional
    public UserResponse updateUserRoles(
            UUID actorUserId, UUID userId, List<String> requestedRoleNames, String ip, String userAgent) {
        if (requestedRoleNames == null || requestedRoleNames.isEmpty()) {
            throw new IdentityException("ROLES_REQUIRED", "At least one role is required", HttpStatus.BAD_REQUEST);
        }
        UserAccountEntity user = userRepository
                .findWithRolesById(userId)
                .orElseThrow(() -> new IdentityException("USER_NOT_FOUND", "User was not found", HttpStatus.NOT_FOUND));
        Set<RoleEntity> resolvedRoles = new HashSet<>();
        for (String roleName : requestedRoleNames) {
            RoleEntity role = roleRepository.findByName(roleName.trim())
                    .orElseThrow(() -> new IdentityException("ROLE_NOT_FOUND", "Role not found: " + roleName, HttpStatus.BAD_REQUEST));
            resolvedRoles.add(role);
        }
        user.replaceRoles(resolvedRoles);
        refreshTokenRepository.findAllByUserIdAndIsActiveTrueAndRevokedAtIsNull(userId)
                .forEach(RefreshTokenEntity::revoke);
        List<String> sortedNames = resolvedRoles.stream().map(RoleEntity::name).sorted().toList();
        auditService.record(actorUserId, "USER_ROLES_UPDATED", AuditOutcome.SUCCESS, ip, userAgent,
                "target=" + user.email() + "; roles=" + String.join(",", sortedNames));
        publishUser(EventTopic.USER_UPDATED, user);
        return mapper.toUser(user);
    }

    /** Creates an organization. */
    @Transactional
    public OrganizationResponse createOrganization(CreateOrganizationRequest request) {
        return createOrganization(null, request, null, null);
    }

    /** Creates an organization and records an audit event. */
    @Transactional
    public OrganizationResponse createOrganization(UUID actorUserId, CreateOrganizationRequest request, String ip, String userAgent) {
        if (organizationRepository.existsByCode(request.code())) {
            throw new IdentityException("ORGANIZATION_EXISTS", "Organization code already exists", HttpStatus.CONFLICT);
        }
        OrganizationEntity saved = organizationRepository.save(new OrganizationEntity(request.name(), request.code()));
        auditService.record(actorUserId, "ORGANIZATION_CREATED", AuditOutcome.SUCCESS, ip, userAgent,
                "code=" + saved.code() + "; name=" + saved.name());
        return mapper.toOrganization(saved);
    }

    /** Lists organizations. */
    @Transactional(readOnly = true)
    public List<OrganizationResponse> listOrganizations() {
        return organizationRepository.findAll().stream().map(mapper::toOrganization).toList();
    }

    /** Creates a role with selected permissions. */
    @Transactional
    public RoleResponse createRole(CreateRoleRequest request) {
        return createRole(null, request, null, null);
    }

    /** Creates a role with selected permissions and records audit trails. */
    @Transactional
    public RoleResponse createRole(UUID actorUserId, CreateRoleRequest request, String ip, String userAgent) {
        if (roleRepository.existsByName(request.name())) {
            throw new IdentityException("ROLE_EXISTS", "Role already exists", HttpStatus.CONFLICT);
        }
        List<String> requestedPermissions = request.permissions() == null ? List.of() : request.permissions();
        List<PermissionEntity> permissions = permissionRepository.findByNameIn(requestedPermissions);
        if (permissions.size() != requestedPermissions.size()) {
            throw new IdentityException("PERMISSION_NOT_FOUND", "One or more permissions were not found", HttpStatus.BAD_REQUEST);
        }
        RoleEntity role = new RoleEntity(request.name(), request.description(), new HashSet<>(permissions));
        RoleEntity saved = roleRepository.save(role);
        auditService.record(actorUserId, "ROLE_CREATED", AuditOutcome.SUCCESS, ip, userAgent,
                "role=" + saved.name() + "; permissions=" + requestedPermissions.size());
        return mapper.toRole(saved);
    }

    /** Lists roles. */
    @Transactional(readOnly = true)
    public List<RoleResponse> listRoles() {
        return roleRepository.findAll().stream().map(mapper::toRole).toList();
    }

    /** Lists permissions. */
    @Transactional(readOnly = true)
    public List<PermissionResponse> listPermissions() {
        return permissionRepository.findAll().stream().map(mapper::toPermission).toList();
    }

    private void publishUser(EventTopic topic, UserAccountEntity user) {
        outboxService.enqueue(
                topic,
                "USER",
                user.id(),
                user.organization().id(),
                user.id(),
                new EventPayloads.UserPayload(user.id(), user.organization().id(), user.username(), user.email(), user.status().name(), Instant.now()));
    }
}
