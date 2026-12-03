/*
 * Purpose: Data Transfer Objects for citizen grievance intake, lineman dispatch, and work orders.
 * Why it exists: Enforces request validation and decouples persistence models from external API contracts.
 * Architecture fit: DTO specification in the Civic bounded context.
 */
package com.airural.platform.core.grievance.web.dto;

import com.airural.platform.core.grievance.domain.GrievanceEntity;
import com.airural.platform.core.grievance.domain.WorkOrderEntity;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public class GrievanceDtos {

    public record CreateGrievanceRequest(
            @NotBlank @Size(max = 120) String citizenName,
            @NotBlank @Pattern(regexp = "^[0-9]{10}$", message = "Phone must be a 10-digit number") String citizenPhone,
            @NotBlank String village,
            String ward,
            String district,
            @NotBlank String category,
            String assetTag,
            String infraTitle,
            String scheme,
            @NotBlank String description,
            BigDecimal latitude,
            BigDecimal longitude,
            Integer gpsAccuracy,
            String photoUrl,
            String voiceUrl,
            String priority
    ) {}

    public record DispatchLinemanRequest(
            UUID linemanId,
            String linemanName,
            String linemanPhone,
            Integer etaHours,
            String smsMessage
    ) {}

    public record ResolveGrievanceRequest(
            String resolutionNotes,
            String smsMessage,
            Boolean verifiedByCitizen
    ) {}

    public record CreateWorkOrderRequest(
            @NotBlank String ticketId,
            @NotBlank String approvedBy,
            BigDecimal totalBudget,
            String budgetBreakdownJson,
            String assignedContractor,
            String contractorPhone,
            Integer slaHours
    ) {}

    public record LinemanSummary(
            UUID id,
            String name,
            String role,
            String phone,
            String jurisdictionVillage,
            int activeTicketCount
    ) {}

    public record GrievanceResponse(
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
            int stage,
            String status,
            String priority,
            String aiRootCause,
            int affectedPopulation,
            String recommendedScheme,
            LinemanSummary assignedLineman,
            Instant linemanAssignedAt,
            Integer linemanEtaHours,
            String lastSmsSent,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static GrievanceResponse fromEntity(GrievanceEntity g) {
            LinemanSummary lineman = null;
            if (g.getAssignedLineman() != null) {
                var l = g.getAssignedLineman();
                lineman = new LinemanSummary(l.getId(), l.getName(), l.getRole(), l.getPhone(), l.getJurisdictionVillage(), l.getActiveTicketCount());
            }

            return new GrievanceResponse(
                    g.getId(),
                    g.getTicketId(),
                    g.getCitizenName(),
                    g.getCitizenPhone(),
                    g.getVillage(),
                    g.getWard(),
                    g.getDistrict(),
                    g.getCategory(),
                    g.getAssetTag(),
                    g.getInfraTitle(),
                    g.getScheme(),
                    g.getDescription(),
                    g.getLatitude(),
                    g.getLongitude(),
                    g.getGpsAccuracy(),
                    g.getPhotoUrl(),
                    g.getVoiceUrl(),
                    g.getStage(),
                    g.getStatus(),
                    g.getPriority(),
                    g.getAiRootCause(),
                    g.getAffectedPopulation(),
                    g.getRecommendedScheme(),
                    lineman,
                    g.getLinemanAssignedAt(),
                    g.getLinemanEtaHours(),
                    g.getLastSmsSent(),
                    g.getCreatedAt(),
                    g.getUpdatedAt()
            );
        }
    }

    public record WorkOrderResponse(
            UUID id,
            String orderId,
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
            Instant dateIssued,
            String approvedBy,
            String budgetBreakdownJson,
            BigDecimal totalBudget,
            String status,
            String verificationQrText,
            Instant createdAt
    ) {
        public static WorkOrderResponse fromEntity(WorkOrderEntity w) {
            return new WorkOrderResponse(
                    w.getId(),
                    w.getOrderId(),
                    w.getTicketId(),
                    w.getAssetId(),
                    w.getInfraType(),
                    w.getScheme(),
                    w.getVillage(),
                    w.getDistrict(),
                    w.getCoordinates(),
                    w.getComplainantName(),
                    w.getComplainantPhone(),
                    w.getRootCause(),
                    w.getAssignedContractor(),
                    w.getContractorPhone(),
                    w.getSlaHours(),
                    w.getDateIssued(),
                    w.getApprovedBy(),
                    w.getBudgetBreakdownJson(),
                    w.getTotalBudget(),
                    w.getStatus(),
                    w.getVerificationQrText(),
                    w.getCreatedAt()
            );
        }
    }

    public record GrievanceStatsResponse(
            long totalGrievances,
            long activeGrievances,
            long pendingReview,
            long dispatched,
            long workOrdersIssued,
            long resolved
    ) {}
}
