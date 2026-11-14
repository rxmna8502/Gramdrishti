/*
 * Purpose: Persists official Gram Panchayat work orders and engineering tenders.
 * Why it exists: Provides an immutable audit trail of allocated budgets, assigned contractors, and SLA timelines.
 * Architecture fit: Domain entity in the Civic bounded context.
 */
package com.airural.platform.core.grievance.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "panchayat_work_orders", schema = "civic")
public class WorkOrderEntity {
    @Id
    private UUID id;

    @Column(name = "order_id", nullable = false, unique = true, length = 40)
    private String orderId;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "grievance_id", nullable = false)
    private GrievanceEntity grievance;

    @Column(name = "ticket_id", nullable = false, length = 30)
    private String ticketId;

    @Column(name = "asset_id", nullable = false, length = 50)
    private String assetId;

    @Column(name = "infra_type", nullable = false, length = 120)
    private String infraType;

    @Column(nullable = false, length = 180)
    private String scheme;

    @Column(nullable = false, length = 180)
    private String village;

    @Column(nullable = false, length = 120)
    private String district;

    @Column(length = 80)
    private String coordinates;

    @Column(name = "complainant_name", nullable = false, length = 120)
    private String complainantName;

    @Column(name = "complainant_phone", nullable = false, length = 20)
    private String complainantPhone;

    @Column(name = "root_cause", nullable = false, columnDefinition = "TEXT")
    private String rootCause;

    @Column(name = "assigned_contractor", nullable = false, length = 180)
    private String assignedContractor;

    @Column(name = "contractor_phone", nullable = false, length = 20)
    private String contractorPhone;

    @Column(name = "sla_hours", nullable = false)
    private int slaHours;

    @Column(name = "date_issued", nullable = false)
    private Instant dateIssued;

    @Column(name = "approved_by", nullable = false, length = 180)
    private String approvedBy;

    @Column(name = "budget_breakdown_json", nullable = false, columnDefinition = "TEXT")
    private String budgetBreakdownJson;

    @Column(name = "total_budget", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalBudget;

    @Column(nullable = false, length = 40)
    private String status;

    @Column(name = "verification_qr_text", columnDefinition = "TEXT")
    private String verificationQrText;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private int version;

    protected WorkOrderEntity() {
    }

    public WorkOrderEntity(
            UUID id,
            String orderId,
            GrievanceEntity grievance,
            String ticketId,
            String assetId,
            String infraType,
            String scheme,
            String village,
            String district,
            String coordinates,
            String complainantName,
            String complainantPhone,
            String rootCause,
            String assignedContractor,
            String contractorPhone,
            int slaHours,
            String approvedBy,
            String budgetBreakdownJson,
            BigDecimal totalBudget) {
        this.id = id != null ? id : UUID.randomUUID();
        this.orderId = orderId;
        this.grievance = grievance;
        this.ticketId = ticketId;
        this.assetId = assetId;
        this.infraType = infraType;
        this.scheme = scheme;
        this.village = village;
        this.district = district;
        this.coordinates = coordinates;
        this.complainantName = complainantName;
        this.complainantPhone = complainantPhone;
        this.rootCause = rootCause;
        this.assignedContractor = assignedContractor;
        this.contractorPhone = contractorPhone;
        this.slaHours = slaHours > 0 ? slaHours : 48;
        this.dateIssued = Instant.now();
        this.approvedBy = approvedBy;
        this.budgetBreakdownJson = budgetBreakdownJson;
        this.totalBudget = totalBudget;
        this.status = "ISSUED";
        this.verificationQrText = String.format("GRAMDRISTI-WO:%s|TICKET:%s|ASSET:%s|AMT:%s", orderId, ticketId, assetId, totalBudget);
        this.createdAt = Instant.now();
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getOrderId() {
        return orderId;
    }

    public GrievanceEntity getGrievance() {
        return grievance;
    }

    public String getTicketId() {
        return ticketId;
    }

    public String getAssetId() {
        return assetId;
    }

    public String getInfraType() {
        return infraType;
    }

    public String getScheme() {
        return scheme;
    }

    public String getVillage() {
        return village;
    }

    public String getDistrict() {
        return district;
    }

    public String getCoordinates() {
        return coordinates;
    }

    public String getComplainantName() {
        return complainantName;
    }

    public String getComplainantPhone() {
        return complainantPhone;
    }

    public String getRootCause() {
        return rootCause;
    }

    public String getAssignedContractor() {
        return assignedContractor;
    }

    public String getContractorPhone() {
        return contractorPhone;
    }

    public int getSlaHours() {
        return slaHours;
    }

    public Instant getDateIssued() {
        return dateIssued;
    }

    public String getApprovedBy() {
        return approvedBy;
    }

    public String getBudgetBreakdownJson() {
        return budgetBreakdownJson;
    }

    public BigDecimal getTotalBudget() {
        return totalBudget;
    }

    public String getStatus() {
        return status;
    }

    public String getVerificationQrText() {
        return verificationQrText;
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

    public void updateStatus(String newStatus) {
        this.status = newStatus;
        this.updatedAt = Instant.now();
    }
}
