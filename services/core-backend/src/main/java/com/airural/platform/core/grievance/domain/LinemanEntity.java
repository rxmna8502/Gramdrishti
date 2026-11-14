/*
 * Purpose: Persists certified field technicians and linemen in Gram Panchayats.
 * Why it exists: Immediate assignment and automated SMS dispatch require technician contact and availability records.
 * Architecture fit: Domain entity in the Civic bounded context.
 */
package com.airural.platform.core.grievance.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "field_linemen", schema = "civic")
public class LinemanEntity {
    @Id
    private UUID id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, length = 100)
    private String role;

    @Column(nullable = false, length = 20)
    private String phone;

    @Column(name = "jurisdiction_village", nullable = false, length = 180)
    private String jurisdictionVillage;

    @Column(name = "active_ticket_count", nullable = false)
    private int activeTicketCount;

    @Column(name = "is_available", nullable = false)
    private boolean isAvailable;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected LinemanEntity() {
    }

    public LinemanEntity(UUID id, String name, String role, String phone, String jurisdictionVillage) {
        this.id = id != null ? id : UUID.randomUUID();
        this.name = name;
        this.role = role;
        this.phone = phone;
        this.jurisdictionVillage = jurisdictionVillage;
        this.activeTicketCount = 0;
        this.isAvailable = true;
        this.createdAt = Instant.now();
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getRole() {
        return role;
    }

    public String getPhone() {
        return phone;
    }

    public String getJurisdictionVillage() {
        return jurisdictionVillage;
    }

    public int getActiveTicketCount() {
        return activeTicketCount;
    }

    public void incrementTicketCount() {
        this.activeTicketCount++;
        this.updatedAt = Instant.now();
    }

    public void decrementTicketCount() {
        if (this.activeTicketCount > 0) this.activeTicketCount--;
        this.updatedAt = Instant.now();
    }

    public boolean isAvailable() {
        return isAvailable;
    }

    public void setAvailable(boolean available) {
        isAvailable = available;
        this.updatedAt = Instant.now();
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
