/*
 * Purpose: Implements registration, login, refresh, and logout workflows.
 * Why it exists: Centralizes credential verification and token lifecycle rules outside controllers.
 * Architecture fit: Application service for the approved authentication module.
 */
package com.airural.platform.core.identity.application;

import com.airural.platform.core.identity.domain.*;
import com.airural.platform.core.events.application.OutboxService;
import com.airural.platform.core.identity.infrastructure.*;
import com.airural.platform.core.identity.web.dto.AuthDtos.*;
import com.airural.platform.core.identity.web.dto.IdentityDtos.PasswordChangeResponse;
import com.airural.platform.shared.events.*;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Application service for authentication workflows. */
@Service
public class AuthenticationService {
    private static final String DEFAULT_ROLE = "FIELD_SURVEYOR";
    private final UserAccountRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
    private final TokenHashingService tokenHashingService;
    private final AuditService auditService;
    private final OutboxService outboxService;
    private final SecureRandom secureRandom = new SecureRandom();
    private final long refreshTokenDays;
    @Value("${airural.security.email.enabled:false}")
    private boolean emailVerificationEnabled;

    public AuthenticationService(
            UserAccountRepository userRepository,
            OrganizationRepository organizationRepository,
            RoleRepository roleRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
            TokenHashingService tokenHashingService,
            AuditService auditService,
            OutboxService outboxService,
            @Value("${airural.security.jwt.refresh-token-days}") long refreshTokenDays) {
        this.userRepository = userRepository;
        this.organizationRepository = organizationRepository;
        this.roleRepository = roleRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
        this.tokenHashingService = tokenHashingService;
        this.auditService = auditService;
        this.outboxService = outboxService;
        this.refreshTokenDays = refreshTokenDays;
    }

    /** Registers a user with the default non-administrative role. */
    @Transactional
    public TokenResponse register(RegisterRequest request, String ipAddress, String userAgent) {
        if (emailVerificationEnabled) {
            throw new IdentityException("EMAIL_VERIFICATION_REQUIRED", "Verify your email before creating an account.", HttpStatus.BAD_REQUEST);
        }
        return createAccount(request, passwordEncoder.encode(request.password()), ipAddress, userAgent, true);
    }

    @Transactional
    public TokenResponse registerVerified(EmailChallengeEntity challenge, String ipAddress, String userAgent) {
        RegisterRequest request = new RegisterRequest(challenge.username(), challenge.email(), challenge.fullName(),
                null, "", challenge.organizationCode());
        return createAccount(request, challenge.passwordHash(), ipAddress, userAgent, false);
    }

    private TokenResponse createAccount(RegisterRequest request, String passwordHash, String ipAddress, String userAgent, boolean bootstrap) {
        if (userRepository.existsByEmail(request.email().toLowerCase())) {
            throw new IdentityException("EMAIL_ALREADY_REGISTERED", "Email is already registered", HttpStatus.CONFLICT);
        }
        if (userRepository.existsByUsername(request.username())) {
            throw new IdentityException("USERNAME_ALREADY_REGISTERED", "Username is already registered", HttpStatus.CONFLICT);
        }
        OrganizationEntity organization = organizationRepository
                .findByCode(request.organizationCode())
                .orElseThrow(() -> new IdentityException("ORGANIZATION_NOT_FOUND", "Organization was not found", HttpStatus.BAD_REQUEST));
        String roleName = bootstrap && userRepository.count() == 0 ? "ADMINISTRATOR" : DEFAULT_ROLE;
        RoleEntity role = roleRepository
                .findByName(roleName)
                .orElseThrow(() -> new IdentityException("ROLE_NOT_FOUND", "Default role was not found", HttpStatus.INTERNAL_SERVER_ERROR));

        UserAccountEntity user = userRepository.save(new UserAccountEntity(
                organization,
                request.username(),
                request.email(),
                request.fullName(),
                request.phoneNumber(),
                passwordHash,
                Set.of(role)));
        auditService.record(user.id(), "USER_REGISTERED", AuditOutcome.SUCCESS, ipAddress, userAgent, user.email());
        publishUser(EventTopic.USER_CREATED, user);
        return issueTokens(user);
    }

    @Transactional
    public TokenResponse loginVerifiedEmail(String email, String ipAddress, String userAgent) {
        UserAccountEntity user = userRepository.findByEmail(email)
                .filter(account -> account.status() == AccountStatus.ACTIVE)
                .orElseThrow(() -> new IdentityException("AUTHENTICATION_FAILED", "This sign-in could not be completed.", HttpStatus.UNAUTHORIZED));
        user.markLogin();
        auditService.record(user.id(), "EMAIL_LOGIN_SUCCEEDED", AuditOutcome.SUCCESS, ipAddress, userAgent, user.email());
        publishUser(EventTopic.USER_LOGGED_IN, user);
        return issueTokens(user);
    }

    /** Authenticates credentials and issues tokens. */
    @Transactional
    public TokenResponse login(LoginRequest request, String ipAddress, String userAgent) {
        String normalizedEmail = request.email().toLowerCase();
        UserAccountEntity user = userRepository
                .findByEmail(normalizedEmail)
                .orElseGet(() -> {
                    auditService.record(null, "LOGIN_FAILED", AuditOutcome.FAILURE, ipAddress, userAgent, "unknown_email:" + normalizedEmail);
                    throw new IdentityException("AUTHENTICATION_FAILED", "Invalid email or password", HttpStatus.UNAUTHORIZED);
                });
        if (user.status() != AccountStatus.ACTIVE || !passwordEncoder.matches(request.password(), user.passwordHash())) {
            String details = user.status() != AccountStatus.ACTIVE ? user.email() + " (DEACTIVATED)" : user.email();
            auditService.record(user.id(), "LOGIN_FAILED", AuditOutcome.FAILURE, ipAddress, userAgent, details);
            throw new IdentityException("AUTHENTICATION_FAILED", "Invalid email or password", HttpStatus.UNAUTHORIZED);
        }
        user.markLogin();
        auditService.record(user.id(), "LOGIN_SUCCEEDED", AuditOutcome.SUCCESS, ipAddress, userAgent, user.email());
        publishUser(EventTopic.USER_LOGGED_IN, user);
        return issueTokens(user);
    }

    /** Changes the authenticated user's password after verifying the current credential. */
    @Transactional
    public PasswordChangeResponse changeOwnPassword(
            UUID userId, String currentPassword, String newPassword, String ipAddress, String userAgent) {
        UserAccountEntity user = userRepository.findWithRolesById(userId)
                .orElseThrow(() -> new IdentityException("USER_NOT_FOUND", "User was not found", HttpStatus.NOT_FOUND));
        if (user.status() != AccountStatus.ACTIVE) {
            throw new IdentityException("ACCOUNT_DEACTIVATED", "Account is deactivated", HttpStatus.FORBIDDEN);
        }
        if (!passwordEncoder.matches(currentPassword, user.passwordHash())) {
            auditService.record(user.id(), "PASSWORD_CHANGE_FAILED", AuditOutcome.FAILURE, ipAddress, userAgent,
                    user.email() + " (invalid_current_password)");
            throw new IdentityException("CURRENT_PASSWORD_INVALID", "Current password is incorrect", HttpStatus.BAD_REQUEST);
        }
        if (passwordEncoder.matches(newPassword, user.passwordHash()) || currentPassword.equals(newPassword)) {
            throw new IdentityException("PASSWORD_UNCHANGED", "New password must differ from current password", HttpStatus.BAD_REQUEST);
        }
        user.changePassword(passwordEncoder.encode(newPassword));
        List<RefreshTokenEntity> activeTokens = refreshTokenRepository.findAllByUserIdAndIsActiveTrueAndRevokedAtIsNull(user.id());
        activeTokens.forEach(RefreshTokenEntity::revoke);
        Instant now = Instant.now();
        auditService.record(user.id(), "PASSWORD_CHANGED", AuditOutcome.SUCCESS, ipAddress, userAgent,
                user.email() + " (revoked_sessions=" + activeTokens.size() + ")");
        publishUser(EventTopic.USER_UPDATED, user);
        return new PasswordChangeResponse(now, activeTokens.size(), "Password updated successfully.");
    }

    /** Issues new tokens from a valid refresh token and revokes the old token. */
    @Transactional
    public TokenResponse refresh(RefreshRequest request, String ipAddress, String userAgent) {
        RefreshTokenEntity token = refreshTokenRepository
                .findByTokenHash(tokenHashingService.hash(request.refreshToken()))
                .orElseGet(() -> {
                    auditService.record(null, "TOKEN_REFRESH_FAILED", AuditOutcome.FAILURE, ipAddress, userAgent, "unknown_refresh_token");
                    throw new IdentityException("REFRESH_TOKEN_INVALID", "Refresh token is invalid", HttpStatus.UNAUTHORIZED);
                });
        if (!token.isUsable(Instant.now()) || token.user().status() != AccountStatus.ACTIVE) {
            auditService.record(token.user().id(), "TOKEN_REFRESH_FAILED", AuditOutcome.FAILURE, ipAddress, userAgent, token.user().email());
            throw new IdentityException("REFRESH_TOKEN_INVALID", "Refresh token is invalid", HttpStatus.UNAUTHORIZED);
        }
        token.revoke();
        auditService.record(token.user().id(), "TOKEN_REFRESHED", AuditOutcome.SUCCESS, ipAddress, userAgent, token.user().email());
        return issueTokens(token.user());
    }

    /** Revokes a refresh token during logout. */
    @Transactional
    public void logout(LogoutRequest request, String ipAddress, String userAgent) {
        refreshTokenRepository.findByTokenHash(tokenHashingService.hash(request.refreshToken())).ifPresent(token -> {
            token.revoke();
            auditService.record(token.user().id(), "LOGOUT", AuditOutcome.SUCCESS, ipAddress, userAgent, token.user().email());
        });
    }

    private TokenResponse issueTokens(UserAccountEntity user) {
        JwtTokenService.IssuedAccessToken accessToken = jwtTokenService.issue(user);
        String refreshToken = randomToken();
        Instant refreshExpiresAt = Instant.now().plusSeconds(refreshTokenDays * 86_400);
        refreshTokenRepository.save(new RefreshTokenEntity(user, tokenHashingService.hash(refreshToken), refreshExpiresAt));
        long expiresIn = Math.max(0, accessToken.expiresAt().getEpochSecond() - Instant.now().getEpochSecond());
        return new TokenResponse(accessToken.token(), refreshToken, expiresIn, accessToken.expiresAt());
    }

    private String randomToken() {
        byte[] bytes = new byte[48];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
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
