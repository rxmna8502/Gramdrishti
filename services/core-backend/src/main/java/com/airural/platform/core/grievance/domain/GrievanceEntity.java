/*
 * Purpose: Persists frontline citizen grievances submitted via QR scan, voice note, photo, or manual form.
 * Why it exists: Root-cause diagnosis and civic accountability require authoritative persistence of all community issues.
 * Architecture fit: Primary aggregate root in the Civic bounded context.
 */
package com.airural.platform.core.grievance.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "citizen_grievances", schema = "civic")
public class GrievanceEntity {
    @Id
    private UUID id;

    @Column(name = "ticket_id", nullable = false, unique = true, length = 30)
    private String ticketId;

    @Column(name = "citizen_name", nullable = false, length = 120)
    private String citizenName;

    @Column(name = "citizen_phone", nullable = false, length = 20)
    private String citizenPhone;

    @Column(nullable = false, length = 180)
    private String village;

    @Column(length = 80)
    private String ward;

    @Column(nullable = false, length = 120)
    private String district;

    @Column(nullable = false, length = 50)
    private String category;

    @Column(name = "asset_tag", nullable = false, length = 50)
    private String assetTag;

    @Column(name = "infra_title", nullable = false, length = 220)
    private String infraTitle;

    @Column(nullable = false, length = 180)
    private String scheme;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(precision = 10, scale = 7)
    private BigDecimal latitude;

    @Column(precision = 10, scale = 7)
    private BigDecimal longitude;

    @Column(name = "gps_accuracy")
    private Integer gpsAccuracy;

    @Column(name = "photo_url", columnDefinition = "TEXT")
    private String photoUrl;

    @Column(name = "voice_url", columnDefinition = "TEXT")
    private String voiceUrl;

    @Column(nullable = false)
    private int stage;

    @Column(nullable = false, length = 40)
    private String status;

    @Column(nullable = false, length = 30)
    private String priority;

    @Column(name = "ai_root_cause", columnDefinition = "TEXT")
    private String aiRootCause;

    @Column(name = "affected_population")
    private int affectedPopulation;

    @Column(name = "recommended_scheme", length = 180)
    private String recommendedScheme;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "assigned_lineman_id")
    private LinemanEntity assignedLineman;

    @Column(name = "lineman_assigned_at")
    private Instant linemanAssignedAt;

    @Column(name = "lineman_eta_hours")
    private Integer linemanEtaHours;

    @Column(name = "last_sms_sent", columnDefinition = "TEXT")
    private String lastSmsSent;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private int version;

    protected GrievanceEntity() {
    }

    public GrievanceEntity(
            UUID id,
            String ticketId,
            String citizenName,
            String citizenPhone,
            String village,
            String ward,
            String district,
            String category,
            String assetTag,
            String infraTitle,
            String scheme,
            String description,
            BigDecimal latitude,
            BigDecimal longitude,
            Integer gpsAccuracy,
            String photoUrl,
            String voiceUrl,
            String priority,
            String aiRootCause,
            int affectedPopulation,
            String recommendedScheme) {
        this.id = id != null ? id : UUID.randomUUID();
        this.ticketId = ticketId;
        this.citizenName = citizenName;
        this.citizenPhone = citizenPhone;
        this.village = village;
        this.ward = ward != null ? ward : "Ward 01";
        this.district = district != null ? district : "Rajanna Sircilla";
        this.category = category;
        this.assetTag = assetTag != null && !assetTag.isBlank() ? assetTag : "ZONE-" + ticketId.substring(Math.max(0, ticketId.length() - 4));
        this.infraTitle = infraTitle;
        this.scheme = scheme != null && !scheme.isBlank() ? scheme : "Gram Panchayat Maintenance Fund";
        this.description = description;
        this.latitude = latitude;
        this.longitude = longitude;
        this.gpsAccuracy = gpsAccuracy;
        this.photoUrl = photoUrl;
        this.voiceUrl = voiceUrl;
        this.stage = 1;
        this.status = "pending";
        this.priority = priority != null ? priority : "Normal";
        this.aiRootCause = aiRootCause;
        this.affectedPopulation = affectedPopulation > 0 ? affectedPopulation : 150;
        this.recommendedScheme = recommendedScheme;
        this.createdAt = Instant.now();
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getTicketId() {
        return ticketId;
    }

    public String getCitizenName() {
        return citizenName;
    }

    public String getCitizenPhone() {
        return citizenPhone;
    }

    public String getVillage() {
        return village;
    }

    public String getWard() {
        return ward;
    }

    public String getDistrict() {
        return district;
    }

    public String getCategory() {
        return category;
    }

    public String getAssetTag() {
        return assetTag;
    }

    public String getInfraTitle() {
        return infraTitle;
    }

    public String getScheme() {
        return scheme;
    }

    public String getDescription() {
        return description;
    }

    public BigDecimal getLatitude() {
        return latitude;
    }

    public BigDecimal getLongitude() {
        return longitude;
    }

    public Integer getGpsAccuracy() {
        return gpsAccuracy;
    }

    public String getPhotoUrl() {
        return photoUrl;
    }

    public String getVoiceUrl() {
        return voiceUrl;
    }

    public int getStage() {
        return stage;
    }

    public String getStatus() {
        return status;
    }

    public String getPriority() {
        return priority;
    }

    public String getAiRootCause() {
        return aiRootCause;
    }

    public int getAffectedPopulation() {
        return affectedPopulation;
    }

    public String getRecommendedScheme() {
        return recommendedScheme;
    }

    public LinemanEntity getAssignedLineman() {
        return assignedLineman;
    }

    public Instant getLinemanAssignedAt() {
        return linemanAssignedAt;
    }

    public Integer getLinemanEtaHours() {
        return linemanEtaHours;
    }

    public String getLastSmsSent() {
        return lastSmsSent;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public int getVersion() {
        return version;
    }

    public void dispatchLineman(LinemanEntity lineman, int etaHours, String smsConfirmation) {
        this.assignedLineman = lineman;
        this.linemanAssignedAt = Instant.now();
        this.linemanEtaHours = etaHours;
        this.stage = Math.max(this.stage, 3);
        this.status = "dispatched";
        this.lastSmsSent = smsConfirmation;
        this.updatedAt = Instant.now();
    }

    public void advanceToWorkOrder() {
        this.stage = Math.max(this.stage, 4);
        this.status = "work_order_issued";
        this.updatedAt = Instant.now();
    }

    public void markResolved(String finalSms) {
        this.stage = 5;
        this.status = "resolved";
        if (finalSms != null) this.lastSmsSent = finalSms;
        this.updatedAt = Instant.now();
    }

    public void recordSmsDispatch(String smsRecord) {
        this.lastSmsSent = smsRecord;
        this.updatedAt = Instant.now();
    }
}
