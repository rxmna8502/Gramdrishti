package com.airural.platform.core.identity.application;

import com.airural.platform.core.identity.domain.*;
import com.airural.platform.core.identity.domain.EmailChallengeEntity.Purpose;
import com.airural.platform.core.identity.infrastructure.*;
import com.airural.platform.core.identity.web.dto.AuthDtos.*;
import com.airural.platform.core.identity.web.dto.EmailAuthDtos.*;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EmailAuthenticationService {
    private final EmailChallengeRepository challenges;
    private final UserAccountRepository users;
    private final OrganizationRepository organizations;
    private final AuthenticationService authentication;
    private final PasswordEncoder encoder;
    private final EmailCodeSender sender;
    private final AuditService audit;
    private final boolean enabled;
    private final boolean localInbox;
    private final SecureRandom random = new SecureRandom();

    public EmailAuthenticationService(EmailChallengeRepository challenges, UserAccountRepository users,
            OrganizationRepository organizations, AuthenticationService authentication, PasswordEncoder encoder,
            EmailCodeSender sender, AuditService audit, @Value("${airural.security.email.enabled:false}") boolean enabled,
            @Value("${airural.platform.environment:local}") String environment,
            @Value("${spring.mail.host:localhost}") String mailHost) {
        this.challenges = challenges;
        this.users = users;
        this.organizations = organizations;
        this.authentication = authentication;
        this.encoder = encoder;
        this.sender = sender;
        this.audit = audit;
        this.enabled = enabled;
        this.localInbox = "local".equals(environment) && java.util.Set.of("localhost", "127.0.0.1", "mailpit").contains(mailHost);
    }

    public Capabilities capabilities() { return new Capabilities(enabled, enabled, enabled && localInbox); }

    @Scheduled(fixedDelay = 3600000)
    @Transactional
    public void removeExpiredChallenges() {
        challenges.deleteExpiredBefore(Instant.now().minusSeconds(86400));
    }

    @Transactional
    public ChallengeResponse requestLogin(EmailRequest request) {
        return requestLogin(request, null, null);
    }

    @Transactional
    public ChallengeResponse requestLogin(EmailRequest request, String ip, String userAgent) {
        requireEnabled();
        String email = normalize(request.email());
        return issue(email, Purpose.LOGIN, null, ip, userAgent);
    }

    @Transactional
    public ChallengeResponse requestRegistration(RegisterRequest request) {
        return requestRegistration(request, null, null);
    }

    @Transactional
    public ChallengeResponse requestRegistration(RegisterRequest request, String ip, String userAgent) {
        requireEnabled();
        if (organizations.findByCode(request.organizationCode()).isEmpty()) {
            throw new IdentityException("ORGANIZATION_NOT_FOUND", "Enter the organization code provided by your administrator.", HttpStatus.BAD_REQUEST);
        }
        return issue(normalize(request.email()), Purpose.REGISTER, request, ip, userAgent);
    }

    private ChallengeResponse issue(String email, Purpose purpose, RegisterRequest registration, String ip, String userAgent) {
        Instant now = Instant.now();
        EmailChallengeEntity challenge = challenges.findByEmailAndPurpose(email, purpose)
                .orElseGet(() -> new EmailChallengeEntity(email, purpose, now));
        if (!challenge.canSend(now)) {
            throw new IdentityException("EMAIL_RATE_LIMITED", "Too many codes requested. Wait before trying again.", HttpStatus.TOO_MANY_REQUESTS);
        }
        String code = String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
        challenge.rotate(encoder.encode(code), now);
        if (registration != null) {
            challenge.registration(registration.username().trim(), registration.fullName().trim(),
                    encoder.encode(registration.password()), registration.organizationCode());
        }
        challenges.saveAndFlush(challenge);
        // Deliver the same response and mail for known/unknown addresses; account existence is checked only after mailbox proof.
        sender.send(email, code);
        java.util.UUID actorId = users.findByEmail(email).map(UserAccountEntity::id).orElse(null);
        audit.record(actorId, "EMAIL_CODE_REQUESTED", AuditOutcome.SUCCESS, ip, userAgent,
                "purpose=" + purpose.name() + "; email=" + email);
        return new ChallengeResponse(challenge.id(), challenge.expiresAt(), 60,
                "A verification code has been sent. It expires in 10 minutes.");
    }

    @Transactional(noRollbackFor = InvalidCodeException.class)
    public TokenResponse verify(VerifyRequest request, String ip, String userAgent) {
        requireEnabled();
        EmailChallengeEntity challenge = challenges.findLockedById(request.challengeId()).orElseThrow(InvalidCodeException::new);
        java.util.UUID existingUserId = users.findByEmail(challenge.email()).map(UserAccountEntity::id).orElse(null);
        if (!challenge.usable(Instant.now())) {
            audit.record(existingUserId, "EMAIL_CODE_REJECTED", AuditOutcome.FAILURE, ip, userAgent,
                    challenge.email() + " (expired_or_locked)");
            throw new InvalidCodeException();
        }
        if (!encoder.matches(request.code(), challenge.codeHash())) {
            challenge.failedAttempt();
            audit.record(existingUserId, "EMAIL_CODE_REJECTED", AuditOutcome.FAILURE, ip, userAgent,
                    challenge.email() + " (challenge=" + challenge.id() + ")");
            throw new InvalidCodeException();
        }
        challenge.consume();
        TokenResponse result;
        if (challenge.purpose() == Purpose.REGISTER) {
            if (users.existsByEmail(challenge.email()) || users.existsByUsername(challenge.username())) {
                challenge.clearRegistration();
                throw new InvalidCodeException("Account could not be created. Sign in if you already have an account, or use another username.");
            }
            result = authentication.registerVerified(challenge, ip, userAgent);
            challenge.clearRegistration();
        } else {
            if (users.findByEmail(challenge.email()).filter(user -> user.status() == AccountStatus.ACTIVE).isEmpty()) {
                throw new InvalidCodeException("No active account is available for this sign-in. Register or contact your administrator.");
            }
            result = authentication.loginVerifiedEmail(challenge.email(), ip, userAgent);
        }
        java.util.UUID verifiedUserId = users.findByEmail(challenge.email()).map(UserAccountEntity::id).orElse(existingUserId);
        audit.record(verifiedUserId, "EMAIL_CODE_VERIFIED", AuditOutcome.SUCCESS, ip, userAgent,
                "purpose=" + challenge.purpose().name() + "; email=" + challenge.email());
        return result;
    }

    private void requireEnabled() {
        if (!enabled) throw new IdentityException("EMAIL_AUTH_UNAVAILABLE", "Email sign-in is not configured. Use password sign-in.", HttpStatus.SERVICE_UNAVAILABLE);
    }
    private String normalize(String email) { return email.strip().toLowerCase(Locale.ROOT); }
    public static class InvalidCodeException extends IdentityException {
        public InvalidCodeException() { this("Invalid or expired code. Request a new code if needed."); }
        public InvalidCodeException(String message) { super("EMAIL_CODE_INVALID", message, HttpStatus.BAD_REQUEST); }
    }
}
