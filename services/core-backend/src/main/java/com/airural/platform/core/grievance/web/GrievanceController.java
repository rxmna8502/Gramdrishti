/*
 * Purpose: Exposes REST APIs for citizen grievance submission, status tracking, lineman dispatch, and statistics.
 * Why it exists: Serves as the authoritative backend endpoint for frontline citizen reports and officer field triage.
 * Architecture fit: REST controller in the Civic bounded context.
 */
package com.airural.platform.core.grievance.web;

import com.airural.platform.core.common.ApiResponse;
import com.airural.platform.core.common.RequestIds;
import com.airural.platform.core.grievance.application.GrievanceManagementService;
import com.airural.platform.core.grievance.web.dto.GrievanceDtos.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/grievances")
@Tag(name = "Citizen Grievances", description = "Public civic intake and frontline infrastructure tracking APIs.")
public class GrievanceController {
    private final GrievanceManagementService service;

    public GrievanceController(GrievanceManagementService service) {
        this.service = service;
    }

    @Operation(summary = "Submit citizen grievance", description = "Public endpoint to lodge a rural infrastructure grievance from QR scan, voice note, photo, or form.")
    @PostMapping
    public ResponseEntity<ApiResponse<GrievanceResponse>> createGrievance(
            @Valid @RequestBody CreateGrievanceRequest request,
            HttpServletRequest http) {
        GrievanceResponse response = service.createGrievance(request);
        return ResponseEntity.ok(ApiResponse.success(response, RequestIds.from(http)));
    }

    @Operation(summary = "Get grievance by ticket ID", description = "Public endpoint for citizens and linemen to track live 5-stage progress.")
    @GetMapping("/{ticketId}")
    public ResponseEntity<ApiResponse<GrievanceResponse>> getByTicketId(
            @PathVariable String ticketId,
            HttpServletRequest http) {
        return service.getGrievanceByTicketId(ticketId)
                .map(res -> ResponseEntity.ok(ApiResponse.success(res, RequestIds.from(http))))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @Operation(summary = "Search grievances", description = "Search and filter grievances by status, category, village, asset tag, or citizen name.")
    @GetMapping
    public ResponseEntity<ApiResponse<Page<GrievanceResponse>>> searchGrievances(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String searchTerm,
            @RequestParam(required = false) String search,
            Pageable pageable,
            HttpServletRequest http) {
        String effectiveSearch = (searchTerm != null && !searchTerm.isBlank()) ? searchTerm : search;
        Page<GrievanceResponse> page = service.searchGrievances(status, category, effectiveSearch, pageable);
        return ResponseEntity.ok(ApiResponse.success(page, RequestIds.from(http)));
    }

    @Operation(summary = "Dispatch lineman to site", description = "Assigns certified technician, updates status to dispatched, and records citizen SMS notification.")
    @PatchMapping("/{ticketId}/dispatch")
    public ResponseEntity<ApiResponse<GrievanceResponse>> dispatchLineman(
            @PathVariable String ticketId,
            @RequestBody DispatchLinemanRequest request,
            HttpServletRequest http) {
        GrievanceResponse response = service.dispatchLineman(ticketId, request);
        return ResponseEntity.ok(ApiResponse.success(response, RequestIds.from(http)));
    }

    @Operation(summary = "Resolve citizen grievance", description = "Transitions a work-order-issued grievance to Stage 5 resolved and records citizen notification.")
    @PatchMapping("/{ticketId}/resolve")
    public ResponseEntity<ApiResponse<GrievanceResponse>> resolveGrievance(
            @PathVariable String ticketId,
            @RequestBody(required = false) ResolveGrievanceRequest request,
            HttpServletRequest http) {
        GrievanceResponse response = service.resolveGrievance(ticketId, request);
        return ResponseEntity.ok(ApiResponse.success(response, RequestIds.from(http)));
    }

    @Operation(summary = "List certified linemen", description = "Returns available electrical and civil linemen for dispatch.")
    @GetMapping("/linemen")
    public ResponseEntity<ApiResponse<List<LinemanSummary>>> listLinemen(HttpServletRequest http) {
        List<LinemanSummary> linemen = service.listAvailableLinemen();
        return ResponseEntity.ok(ApiResponse.success(linemen, RequestIds.from(http)));
    }

    @Operation(summary = "Grievance platform stats", description = "Returns live breakdown of pending, dispatched, work-ordered, and resolved counts.")
    @GetMapping("/stats")
    public ResponseEntity<ApiResponse<GrievanceStatsResponse>> getStats(HttpServletRequest http) {
        GrievanceStatsResponse stats = service.getStats();
        return ResponseEntity.ok(ApiResponse.success(stats, RequestIds.from(http)));
    }
}
