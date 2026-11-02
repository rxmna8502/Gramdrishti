package com.airural.platform.core.identity;

import static org.assertj.core.api.Assertions.assertThat;
import com.airural.platform.core.identity.domain.EmailChallengeEntity;
import com.airural.platform.core.identity.domain.EmailChallengeEntity.Purpose;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class EmailChallengeTests {
    @Test void expiryAndSingleUseAreEnforced() {
        Instant now = Instant.parse("2026-09-15T00:00:00Z");
        EmailChallengeEntity challenge = new EmailChallengeEntity("test@example.test", Purpose.LOGIN, now);
        challenge.rotate("hash", now);
        assertThat(challenge.usable(now.plusSeconds(599))).isTrue();
        assertThat(challenge.usable(now.plusSeconds(600))).isFalse();
        challenge.consume();
        assertThat(challenge.usable(now)).isFalse();
    }
    @Test void resendsDoNotResetAttemptBudget() {
        Instant now = Instant.now();
        EmailChallengeEntity challenge = new EmailChallengeEntity("test@example.test", Purpose.LOGIN, now);
        challenge.rotate("hash", now);
        for (int i = 0; i < 5; i++) challenge.failedAttempt();
        challenge.rotate("new-hash", now.plusSeconds(60));
        assertThat(challenge.usable(now.plusSeconds(61))).isFalse();
    }
    @Test void cooldownAndHourlySendLimitAreEnforced() {
        Instant now = Instant.now();
        EmailChallengeEntity challenge = new EmailChallengeEntity("test@example.test", Purpose.LOGIN, now);
        for (int i = 0; i < 5; i++) {
            assertThat(challenge.canSend(now.plusSeconds(i * 60L))).isTrue();
            challenge.rotate("hash", now.plusSeconds(i * 60L));
        }
        assertThat(challenge.canSend(now.plusSeconds(300))).isFalse();
        assertThat(challenge.canSend(now.plusSeconds(3600))).isTrue();
    }
}
