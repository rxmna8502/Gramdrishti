package com.airural.platform.core.identity.web.dto;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.UUID;

public final class EmailAuthDtos {
    private EmailAuthDtos() {}
    public record EmailRequest(@NotBlank @Email @Size(max = 254) String email) {}
    public record VerifyRequest(@NotNull UUID challengeId, @NotBlank @Pattern(regexp = "[0-9]{6}") String code) {}
    public record ChallengeResponse(UUID challengeId, Instant expiresAt, int resendAfterSeconds, String message) {}
    public record Capabilities(boolean emailCodeEnabled, boolean registrationEnabled, boolean localInbox) {}
}
