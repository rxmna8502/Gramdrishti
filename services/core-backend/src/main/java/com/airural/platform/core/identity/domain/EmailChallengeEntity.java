package com.airural.platform.core.identity.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** Single active challenge per email/purpose; resending rotates the secret under a row lock. */
@Entity
@Table(name = "email_challenges", schema = "identity", uniqueConstraints = @UniqueConstraint(columnNames = {"email", "purpose"}))
public class EmailChallengeEntity {
    public enum Purpose { LOGIN, REGISTER }
    @Id private UUID id;
    @Column(nullable = false, length = 254) private String email;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private Purpose purpose;
    @Column(nullable = false, length = 100) private String codeHash;
    @Column(nullable = false) private Instant expiresAt;
    @Column(nullable = false) private Instant sentAt;
    @Column(nullable = false) private Instant windowStart;
    @Column(nullable = false) private int sends;
    @Column(nullable = false) private int attempts;
    @Column(nullable = false) private boolean consumed;
    @Column(length = 80) private String username;
    @Column(length = 180) private String fullName;
    @Column(length = 100) private String passwordHash;
    @Column(length = 120) private String organizationCode;

    protected EmailChallengeEntity() {}
    public EmailChallengeEntity(String email, Purpose purpose, Instant now) {
        this.id = UUID.randomUUID();
        this.email = email;
        this.purpose = purpose;
        this.windowStart = now;
    }
    public boolean canSend(Instant now) {
        return (sentAt == null || !now.isBefore(sentAt.plusSeconds(60)))
                && (!now.isBefore(windowStart.plusSeconds(3600)) || sends < 5);
    }
    public void rotate(String hash, Instant now) {
        if (!now.isBefore(windowStart.plusSeconds(3600))) { windowStart = now; sends = 0; }
        codeHash = hash;
        sentAt = now;
        expiresAt = now.plusSeconds(600);
        sends++;
        // Resending must not reset the brute-force budget during the same window.
        if (sends == 1) attempts = 0;
        consumed = false;
    }
    public void registration(String username, String fullName, String passwordHash, String organizationCode) {
        this.username = username;
        this.fullName = fullName;
        this.passwordHash = passwordHash;
        this.organizationCode = organizationCode;
    }
    public boolean usable(Instant now) { return !consumed && attempts < 5 && now.isBefore(expiresAt); }
    public void failedAttempt() { attempts++; }
    public void consume() { consumed = true; }
    public void clearRegistration() { username = null; fullName = null; passwordHash = null; organizationCode = null; }
    public UUID id() { return id; }
    public String email() { return email; }
    public Purpose purpose() { return purpose; }
    public String codeHash() { return codeHash; }
    public Instant expiresAt() { return expiresAt; }
    public String username() { return username; }
    public String fullName() { return fullName; }
    public String passwordHash() { return passwordHash; }
    public String organizationCode() { return organizationCode; }
}
