/*
 * Purpose: Application service managing the citizen grievance lifecycle, AI triage, lineman dispatch, and work orders.
 * Why it exists: Enforces business logic and transactional integrity across citizen reports and government engineering tenders.
 * Architecture fit: Application service in the Civic bounded context.
 */
package com.airural.platform.core.grievance.application;

import com.airural.platform.core.events.application.OutboxService;
import com.airural.platform.core.events.infrastructure.SseBroadcaster;
import com.airural.platform.core.grievance.domain.GrievanceEntity;
import com.airural.platform.core.grievance.domain.LinemanEntity;
import com.airural.platform.core.grievance.domain.WorkOrderEntity;
import com.airural.platform.core.grievance.infrastructure.GrievanceRepository;
import com.airural.platform.core.grievance.infrastructure.LinemanRepository;
import com.airural.platform.core.grievance.infrastructure.WorkOrderRepository;
import com.airural.platform.core.grievance.web.dto.GrievanceDtos.*;
import com.airural.platform.shared.events.EventTopic;
import java.math.BigDecimal;
import java.security.SecureRandom;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class GrievanceManagementService {
    private final GrievanceRepository grievanceRepository;
    private final WorkOrderRepository workOrderRepository;
    private final LinemanRepository linemanRepository;
    private final OutboxService outboxService;
    private final SseBroadcaster sseBroadcaster;
    private final SecureRandom random = new SecureRandom();

    public GrievanceManagementService(
            GrievanceRepository grievanceRepository,
            WorkOrderRepository workOrderRepository,
            LinemanRepository linemanRepository,
            OutboxService outboxService,
            SseBroadcaster sseBroadcaster) {
        this.grievanceRepository = grievanceRepository;
        this.workOrderRepository = workOrderRepository;
        this.linemanRepository = linemanRepository;
        this.outboxService = outboxService;
        this.sseBroadcaster = sseBroadcaster;
    }

    @Transactional
    public GrievanceResponse createGrievance(CreateGrievanceRequest req) {
        String ticketId = generateUniqueTicketId();

        String infraTitle = req.infraTitle();
        if (infraTitle == null || infraTitle.isBlank()) {
            infraTitle = switch (req.category().toLowerCase()) {
                case "water" -> "Community Dual-Pump Borewell Standpost";
                case "energy" -> "Rural Distribution Feeder Transformer";
                case "irrigation" -> "Canal Distributary Sluice Gate";
                case "roads" -> "Gram Panchayat Approach Road Culvert";
                default -> "Gram Panchayat Civic Infrastructure Asset";
            };
        }

        String scheme = req.scheme();
        if (scheme == null || scheme.isBlank()) {
            scheme = switch (req.category().toLowerCase()) {
                case "water" -> "Jal Jeevan Mission (JJM)";
                case "energy" -> "PM-KUSUM Feeder Solarization";
                case "irrigation" -> "State Irrigation Ayacut Fund";
                case "roads" -> "PMGSY Rural Connectivity";
                default -> "Gram Panchayat Maintenance Fund";
            };
        }

        String aiRootCause = switch (req.category().toLowerCase()) {
            case "water" -> "Phase unbalance on 11kV agricultural feeder detected; motor thermal overload protection activated.";
            case "energy" -> "Concurrent inductive motor startup surges during agricultural hours exceeded transformer thermal dissipation.";
            case "irrigation" -> "Monsoon silt and vegetative obstruction in spindle gear mechanism restricting distributary discharge.";
            case "roads" -> "Subgrade soil scouring underneath reinforced culvert foundation following flash run-off.";
            default -> "Operational wear-and-tear requiring physical field inspection and preventative maintenance.";
        };

        int affectedPop = switch (req.category().toLowerCase()) {
            case "water" -> 420;
            case "energy" -> 680;
            case "irrigation" -> 290;
            default -> 250;
        };

        String recommendedScheme = scheme + " - Emergency Repair Window";

        GrievanceEntity entity = new GrievanceEntity(
                UUID.randomUUID(),
                ticketId,
                req.citizenName().trim(),
                req.citizenPhone().trim(),
                req.village().trim(),
                req.ward() != null ? req.ward().trim() : "Ward 01",
                req.district() != null ? req.district().trim() : "Rajanna Sircilla",
                req.category().trim().toLowerCase(),
                req.assetTag(),
                infraTitle,
                scheme,
                req.description().trim(),
                req.latitude(),
                req.longitude(),
                req.gpsAccuracy(),
                req.photoUrl(),
                req.voiceUrl(),
                req.priority() != null ? req.priority() : "Normal",
                aiRootCause,
                affectedPop,
                recommendedScheme
        );

        GrievanceEntity saved = grievanceRepository.save(entity);

        Map<String, Object> eventPayload = Map.of(
                "ticketId", saved.getTicketId(),
                "citizenName", saved.getCitizenName(),
                "citizenPhone", saved.getCitizenPhone(),
                "village", saved.getVillage(),
                "ward", saved.getWard() != null ? saved.getWard() : "Ward 01",
                "category", saved.getCategory(),
                "infraTitle", saved.getInfraTitle(),
                "status", saved.getStatus(),
                "smsMessage", "GramDristi Alert: Dear " + saved.getCitizenName() + ", your grievance #" + saved.getTicketId() + " regarding " + saved.getInfraTitle() + " in " + saved.getVillage() + " has been recorded. Field engineers have been dispatched. Track status: http://localhost:3000/report?ticket=" + saved.getTicketId()
        );
        outboxService.enqueue(
                EventTopic.NOTIFICATION_CREATED,
                "Grievance",
                saved.getId(),
                null,
                null,
                eventPayload
        );
        sseBroadcaster.broadcast("grievance.created", eventPayload);

        return GrievanceResponse.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public Optional<GrievanceResponse> getGrievanceByTicketId(String ticketId) {
        return grievanceRepository.findByTicketId(ticketId.trim().toUpperCase())
                .map(GrievanceResponse::fromEntity);
    }

    @Transactional(readOnly = true)
    public Page<GrievanceResponse> searchGrievances(String status, String category, String searchTerm, Pageable pageable) {
        String cleanStatus = (status != null && !status.equalsIgnoreCase("all") && !status.isBlank()) ? status.trim().toLowerCase() : null;
        String cleanCategory = (category != null && !category.equalsIgnoreCase("all") && !category.isBlank()) ? category.trim().toLowerCase() : null;
        String pattern = (searchTerm != null && !searchTerm.isBlank()) ? "%" + searchTerm.trim().toLowerCase() + "%" : null;

        if (cleanStatus == null && cleanCategory == null && pattern == null) {
            return grievanceRepository.findAllByOrderByCreatedAtDesc(pageable).map(GrievanceResponse::fromEntity);
        }

        return grievanceRepository.searchGrievances(cleanStatus, cleanCategory, pattern, pageable)
                .map(GrievanceResponse::fromEntity);
    }

    @Transactional
    public GrievanceResponse dispatchLineman(String ticketId, DispatchLinemanRequest req) {
        GrievanceEntity grievance = grievanceRepository.findByTicketId(ticketId.trim().toUpperCase())
                .orElseThrow(() -> new IllegalArgumentException("Grievance ticket not found: " + ticketId));

        LinemanEntity lineman = null;
        if (req.linemanId() != null) {
            lineman = linemanRepository.findById(req.linemanId()).orElse(null);
        }

        if (lineman == null && req.linemanName() != null && !req.linemanName().isBlank()) {
            // Find existing or create technician entry
            String phone = req.linemanPhone() != null ? req.linemanPhone() : "+91 94401 23456";
            lineman = new LinemanEntity(
                    UUID.randomUUID(),
                    req.linemanName(),
                    "Certified Field Technician",
                    phone,
                    grievance.getVillage()
            );
            lineman = linemanRepository.save(lineman);
        }

        if (lineman == null) {
            // Pick default technician for the village or first available
            List<LinemanEntity> available = linemanRepository.findByIsAvailableTrue();
            lineman = available.isEmpty() ? null : available.get(0);
        }

        if (lineman != null) {
            lineman.incrementTicketCount();
            linemanRepository.save(lineman);
        }

        int eta = req.etaHours() != null && req.etaHours() > 0 ? req.etaHours() : 3;
        String smsConfirmation = req.smsMessage() != null ? req.smsMessage() :
                String.format("Lineman %s dispatched for ticket #%s. ETA: %d hours.",
                        lineman != null ? lineman.getName() : "Technician", grievance.getTicketId(), eta);

        grievance.dispatchLineman(lineman, eta, smsConfirmation);
        GrievanceEntity updated = grievanceRepository.save(grievance);

        Map<String, Object> eventPayload = Map.of(
                "ticketId", updated.getTicketId(),
                "citizenName", updated.getCitizenName(),
                "citizenPhone", updated.getCitizenPhone(),
                "linemanName", lineman != null ? lineman.getName() : "Field Technician",
                "linemanPhone", lineman != null ? lineman.getPhone() : "",
                "etaHours", eta,
                "status", updated.getStatus(),
                "smsMessage", smsConfirmation
        );
        outboxService.enqueue(
                EventTopic.NOTIFICATION_CREATED,
                "Grievance",
                updated.getId(),
                null,
                null,
                eventPayload
        );
        sseBroadcaster.broadcast("grievance.dispatched", eventPayload);

        return GrievanceResponse.fromEntity(updated);
    }

    @Transactional
    public WorkOrderResponse createWorkOrder(CreateWorkOrderRequest req) {
        GrievanceEntity grievance = grievanceRepository.findByTicketId(req.ticketId().trim().toUpperCase())
                .orElseThrow(() -> new IllegalArgumentException("Grievance ticket not found: " + req.ticketId()));

        String suffix = grievance.getTicketId().length() >= 5
                ? grievance.getTicketId().substring(grievance.getTicketId().length() - 3)
                : String.valueOf(random.nextInt(900) + 100);
        String orderId = "GP-PIP-2026-" + suffix;

        String contractor = req.assignedContractor() != null && !req.assignedContractor().isBlank()
                ? req.assignedContractor()
                : (grievance.getAssignedLineman() != null ? grievance.getAssignedLineman().getName() : "Gram Panchayat Engineering Cell");

        String contractorPhone = req.contractorPhone() != null && !req.contractorPhone().isBlank()
                ? req.contractorPhone()
                : (grievance.getAssignedLineman() != null ? grievance.getAssignedLineman().getPhone() : "+91 94401 23456");

        BigDecimal budget = req.totalBudget() != null && req.totalBudget().compareTo(BigDecimal.ZERO) > 0
                ? req.totalBudget()
                : BigDecimal.valueOf(14200.00);

        String breakdown = req.budgetBreakdownJson() != null && !req.budgetBreakdownJson().isBlank()
                ? req.budgetBreakdownJson()
                : "[{\"item\":\"Component Overhaul / Rewinding\",\"cost\":7500},{\"item\":\"Field Materials & Consumables\",\"cost\":3200},{\"item\":\"Certified Lineman Labor\",\"cost\":2500},{\"item\":\"Safety & Quality Certification\",\"cost\":1000}]";

        String coordinates = (grievance.getLatitude() != null && grievance.getLongitude() != null)
                ? String.format("%.5f N, %.5f E", grievance.getLatitude(), grievance.getLongitude())
                : "18.46821 N, 78.86812 E";

        WorkOrderEntity workOrder = new WorkOrderEntity(
                UUID.randomUUID(),
                orderId,
                grievance,
                grievance.getTicketId(),
                grievance.getAssetTag(),
                grievance.getInfraTitle(),
                grievance.getScheme(),
                grievance.getVillage() + (grievance.getWard() != null ? ", " + grievance.getWard() : ""),
                grievance.getDistrict(),
                coordinates,
                grievance.getCitizenName(),
                "+91 " + grievance.getCitizenPhone(),
                grievance.getAiRootCause() != null ? grievance.getAiRootCause() : "Field wear-and-tear requiring replacement.",
                contractor,
                contractorPhone,
                req.slaHours() != null ? req.slaHours() : 48,
                req.approvedBy(),
                breakdown,
                budget
        );

        WorkOrderEntity savedOrder = workOrderRepository.save(workOrder);

        grievance.advanceToWorkOrder();
        grievanceRepository.save(grievance);

        Map<String, Object> eventPayload = Map.of(
                "orderId", savedOrder.getOrderId(),
                "ticketId", grievance.getTicketId(),
                "citizenPhone", grievance.getCitizenPhone(),
                "citizenName", grievance.getCitizenName(),
                "contractor", savedOrder.getAssignedContractor(),
                "contractorPhone", savedOrder.getContractorPhone(),
                "budget", savedOrder.getTotalBudget().toPlainString(),
                "smsMessage", "GramDristi Work Order #" + savedOrder.getOrderId() + " approved for ticket #" + grievance.getTicketId() + ". Assigned: " + savedOrder.getAssignedContractor() + " (" + savedOrder.getContractorPhone() + ")."
        );
        outboxService.enqueue(
                EventTopic.NOTIFICATION_CREATED,
                "WorkOrder",
                savedOrder.getId(),
                null,
                null,
                eventPayload
        );
        sseBroadcaster.broadcast("workorder.created", eventPayload);

        return WorkOrderResponse.fromEntity(savedOrder);
    }

    @Transactional(readOnly = true)
    public Optional<WorkOrderResponse> getWorkOrderByOrderId(String orderId) {
        return workOrderRepository.findByOrderId(orderId.trim().toUpperCase())
                .map(WorkOrderResponse::fromEntity);
    }

    @Transactional(readOnly = true)
    public Optional<WorkOrderResponse> getWorkOrderByTicketId(String ticketId) {
        return workOrderRepository.findByTicketId(ticketId.trim().toUpperCase())
                .map(WorkOrderResponse::fromEntity);
    }

    @Transactional(readOnly = true)
    public Page<WorkOrderResponse> listWorkOrders(Pageable pageable) {
        return workOrderRepository.findAllByOrderByDateIssuedDesc(pageable)
                .map(WorkOrderResponse::fromEntity);
    }

    @Transactional(readOnly = true)
    public List<LinemanSummary> listAvailableLinemen() {
        return linemanRepository.findAll().stream()
                .map(l -> new LinemanSummary(l.getId(), l.getName(), l.getRole(), l.getPhone(), l.getJurisdictionVillage(), l.getActiveTicketCount()))
                .toList();
    }

    @Transactional(readOnly = true)
    public GrievanceStatsResponse getStats() {
        long total = grievanceRepository.count();
        long active = grievanceRepository.countActiveGrievances();
        long pending = grievanceRepository.findByStatus("pending").size();
        long dispatched = grievanceRepository.findByStatus("dispatched").size();
        long woIssued = grievanceRepository.findByStatus("work_order_issued").size();
        long resolved = grievanceRepository.findByStatus("resolved").size();

        return new GrievanceStatsResponse(total, active, pending, dispatched, woIssued, resolved);
    }

    private String generateUniqueTicketId() {
        for (int i = 0; i < 10; i++) {
            int num = 10000 + random.nextInt(90000);
            String candidate = "GD-CIV-" + num;
            if (grievanceRepository.findByTicketId(candidate).isEmpty()) {
                return candidate;
            }
        }
        return "GD-CIV-" + System.currentTimeMillis() % 100000;
    }
}
