/*
 * Purpose: Provides persistence access to refresh tokens.
 * Why it exists: Refresh and logout workflows require token lookup and revocation.
 * Architecture fit: Infrastructure adapter for secure token lifecycle management.
 */
package com.airural.platform.core.identity.infrastructure;

import com.airural.platform.core.identity.domain.RefreshTokenEntity;
import com.airural.platform.core.identity.domain.UserAccountEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

/** Repository for refresh tokens. */
public interface RefreshTokenRepository extends JpaRepository<RefreshTokenEntity, UUID> {
    /** Finds a refresh token by its SHA-256 hash. */
    Optional<RefreshTokenEntity> findByTokenHash(String tokenHash);

    /** Lists all currently active unexpired refresh sessions with user and roles eagerly loaded. */
    @EntityGraph(attributePaths = {"user", "user.roles"})
    List<RefreshTokenEntity> findAllByIsActiveTrueAndRevokedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(Instant now);

    /** Lists active unrevoked refresh tokens for a specific user. */
    List<RefreshTokenEntity> findAllByUserIdAndIsActiveTrueAndRevokedAtIsNull(UUID userId);

    /** Revokes all persisted refresh tokens for a user. */
    long deleteByUser(UserAccountEntity user);
}
