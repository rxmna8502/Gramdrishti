package com.airural.platform.core.identity.infrastructure;

import com.airural.platform.core.identity.domain.EmailChallengeEntity;
import com.airural.platform.core.identity.domain.EmailChallengeEntity.Purpose;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import java.time.Instant;
import org.springframework.data.jpa.repository.*;

public interface EmailChallengeRepository extends JpaRepository<EmailChallengeEntity, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<EmailChallengeEntity> findByEmailAndPurpose(String email, Purpose purpose);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from EmailChallengeEntity c where c.id = :id")
    Optional<EmailChallengeEntity> findLockedById(UUID id);
    @Modifying
    @Query("delete from EmailChallengeEntity c where c.expiresAt < :cutoff")
    int deleteExpiredBefore(Instant cutoff);
}
