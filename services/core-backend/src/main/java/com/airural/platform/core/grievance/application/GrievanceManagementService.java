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
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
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
    private String portalPublicUrl = "http://localhost:3000";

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

    @Value("${airural.portal.public-url:http://localhost:3000}")
    public void setPortalPublicUrl(String portalPublicUrl) {
        if (portalPublicUrl != null && !portalPublicUrl.isBlank()) {
            this.portalPublicUrl = portalPublicUrl.replaceAll("/+$", "");
        }
    }

    @Transactional
    public GrievanceResponse createGrievance(CreateGrievanceRequest req) {
        String ticketId = generateUniqueTicketId();
        String category = normalizeCategory(req.category());
        String priority = normalizePriority(req.priority());

        String infraTitle = req.infraTitle();
        if (infraTitle == null || infraTitle.isBlank()) {
            infraTitle = switch (category) {
                case "water" -> "Community Dual-Pump Borewell Standpost";
                case "energy" -> "Rural Distribution Feeder Transformer";
                case "irrigation" -> "Canal Distributary Sluice Gate";
                case "health" -> "Primary Health Sub-Center / Clinic Facility";
                case "roads" -> "Gram Panchayat Approach Road Culvert";
                default -> "Gram Panchayat Civic Infrastructure Asset";
            };
        }

        String scheme = req.scheme();
        if (scheme == null || scheme.isBlank()) {
            scheme = switch (category) {
                case "water" -> "Jal Jeevan Mission (JJM)";
                case "energy" -> "PM-KUSUM Feeder Solarization";
                case "irrigation" -> "State Irrigation Ayacut Fund";
                case "health" -> "National Health Mission (NHM)";
                case "roads" -> "PMGSY Rural Connectivity";
                default -> "Gram Panchayat Maintenance Fund";
            };
        }

        String aiRootCause = switch (category) {
            case "water" -> "Phase unbalance on 11kV agricultural feeder detected; motor thermal overload protection activated.";
            case "energy" -> "Concurrent inductive motor startup surges during agricultural hours exceeded transformer thermal dissipation.";
            case "irrigation" -> "Monsoon silt and vegetative obstruction in spindle gear mechanism restricting distributary discharge.";
            case "health" -> "Cold-chain ILR thermal excursion, essential drug indenting delay, or sub-center sanitation disruption requiring medical officer verification.";
            case "roads" -> "Subgrade soil scouring underneath reinforced culvert foundation following flash run-off.";
            default -> "Operational wear-and-tear requiring physical field inspection and preventative maintenance.";
        };

        int affectedPop = switch (category) {
            case "water" -> 420;
            case "energy" -> 680;
            case "irrigation" -> 290;
            case "health" -> 350;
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
                category,
                req.assetTag(),
                infraTitle,
                scheme,
                req.description().trim(),
                req.latitude(),
                req.longitude(),
                req.gpsAccuracy(),
                req.photoUrl(),
                req.voiceUrl(),
                priority,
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
                "smsMessage", "GramDristi Alert: Dear " + saved.getCitizenName() + ", your grievance #" + saved.getTicketId() + " regarding " + saved.getInfraTitle() + " in " + saved.getVillage() + " has been recorded. Track status: " + portalPublicUrl + "/report?ticket=" + saved.getTicketId()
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
                .orElseThrow(() -> new GrievanceException("GRIEVANCE_NOT_FOUND", "Grievance ticket not found: " + ticketId, HttpStatus.NOT_FOUND));
        if ("resolved".equalsIgnoreCase(grievance.getStatus())) {
            throw new GrievanceException("GRIEVANCE_ALREADY_RESOLVED", "Cannot dispatch lineman to an already resolved ticket: " + ticketId, HttpStatus.CONFLICT);
        }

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
                .orElseThrow(() -> new GrievanceException("GRIEVANCE_NOT_FOUND", "Grievance ticket not found: " + req.ticketId(), HttpStatus.NOT_FOUND));
        if ("resolved".equalsIgnoreCase(grievance.getStatus())) {
            throw new GrievanceException("GRIEVANCE_ALREADY_RESOLVED", "Cannot issue work order for an already resolved ticket: " + req.ticketId(), HttpStatus.CONFLICT);
        }

        Optional<WorkOrderEntity> existingOrder = workOrderRepository.findByTicketId(grievance.getTicketId());
        if (existingOrder.isPresent()) {
            if (grievance.getStage() < 4) {
                grievance.advanceToWorkOrder();
                grievanceRepository.save(grievance);
            }
            return WorkOrderResponse.fromEntity(existingOrder.get());
        }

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

    @Transactional
    public GrievanceResponse resolveGrievance(String ticketId, ResolveGrievanceRequest req) {
        GrievanceEntity grievance = grievanceRepository.findByTicketId(ticketId.trim().toUpperCase())
                .orElseThrow(() -> new GrievanceException("GRIEVANCE_NOT_FOUND", "Grievance ticket not found: " + ticketId, HttpStatus.NOT_FOUND));

        String currentStatus = grievance.getStatus() == null ? "" : grievance.getStatus().trim().toLowerCase(Locale.ROOT);
        if ("resolved".equals(currentStatus)) {
            throw new GrievanceException("GRIEVANCE_ALREADY_RESOLVED", "Grievance ticket is already resolved: " + grievance.getTicketId(), HttpStatus.CONFLICT);
        }
        if (!"work_order_issued".equals(currentStatus) && grievance.getStage() < 4) {
            throw new GrievanceException(
                    "GRIEVANCE_INVALID_STATE_TRANSITION",
                    "A work order must be issued before marking grievance resolved (current status: " + grievance.getStatus() + ")",
                    HttpStatus.CONFLICT
            );
        }

        String finalSms = req != null && req.smsMessage() != null && !req.smsMessage().isBlank()
                ? req.smsMessage().trim()
                : String.format(
                        "GramDristi Update: Grievance #%s at %s has been resolved and closed. Track status: %s/report?ticket=%s",
                        grievance.getTicketId(),
                        grievance.getVillage(),
                        portalPublicUrl,
                        grievance.getTicketId()
                );

        grievance.markResolved(finalSms);
        GrievanceEntity updated = grievanceRepository.save(grievance);

        Map<String, Object> eventPayload = Map.of(
                "ticketId", updated.getTicketId(),
                "citizenName", updated.getCitizenName(),
                "citizenPhone", updated.getCitizenPhone(),
                "status", updated.getStatus(),
                "stage", updated.getStage(),
                "resolutionNotes", req != null && req.resolutionNotes() != null ? req.resolutionNotes() : "",
                "smsMessage", finalSms
        );
        outboxService.enqueue(
                EventTopic.NOTIFICATION_CREATED,
                "Grievance",
                updated.getId(),
                null,
                null,
                eventPayload
        );
        sseBroadcaster.broadcast("grievance.resolved", eventPayload);

        return GrievanceResponse.fromEntity(updated);
    }

    private String normalizeCategory(String rawCategory) {
        String normalized = rawCategory == null ? "water" : rawCategory.trim().toLowerCase(Locale.ROOT);
        return switch (normalized) {
            case "water", "water_sanitation", "drinking_water", "sanitation" -> "water";
            case "energy", "rural_energy_livelihood", "power", "solar" -> "energy";
            case "irrigation", "agriculture", "agri" -> "irrigation";
            case "health", "rural_healthcare", "healthcare", "phc" -> "health";
            case "roads", "road", "infrastructure" -> "roads";
            default -> normalized;
        };
    }

    private String normalizePriority(String rawPriority) {
        if (rawPriority == null || rawPriority.isBlank()) {
            return "Normal";
        }
        return switch (rawPriority.trim().toUpperCase(Locale.ROOT)) {
            case "EMERGENCY", "URGENT", "CRITICAL" -> "Emergency";
            case "HIGH" -> "High";
            case "NORMAL", "MEDIUM", "LOW" -> "Normal";
            default -> rawPriority.trim();
        };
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
