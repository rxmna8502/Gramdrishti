/*
 * Purpose: Exposes REST APIs for Gram Panchayat engineering work orders and tender approvals.
 * Why it exists: Authorizes budgets, issues official printable work orders, and generates verification QR codes.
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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/work-orders")
@Tag(name = "Panchayat Work Orders", description = "Official Gram Panchayat engineering tenders, budgets, and printable orders.")
public class WorkOrderController {
    private final GrievanceManagementService service;

    public WorkOrderController(GrievanceManagementService service) {
        this.service = service;
    }

    @Operation(summary = "Create official work order", description = "Issues and signs a Gram Panchayat work order with itemized budget and assigned contractor.")
    @PostMapping
    public ResponseEntity<ApiResponse<WorkOrderResponse>> createWorkOrder(
            @Valid @RequestBody CreateWorkOrderRequest request,
            HttpServletRequest http) {
        WorkOrderResponse response = service.createWorkOrder(request);
        return ResponseEntity.ok(ApiResponse.success(response, RequestIds.from(http)));
    }

    @Operation(summary = "Get work order by order ID", description = "Fetches printable work order details by order ID (e.g., GP-PIP-2026-089).")
    @GetMapping("/{orderId}")
    public ResponseEntity<ApiResponse<WorkOrderResponse>> getByOrderId(
            @PathVariable String orderId,
            HttpServletRequest http) {
        return service.getWorkOrderByOrderId(orderId)
                .map(res -> ResponseEntity.ok(ApiResponse.success(res, RequestIds.from(http))))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @Operation(summary = "Get work order by grievance ticket ID", description = "Retrieves associated work order for a citizen ticket.")
    @GetMapping("/ticket/{ticketId}")
    public ResponseEntity<ApiResponse<WorkOrderResponse>> getByTicketId(
            @PathVariable String ticketId,
            HttpServletRequest http) {
        return service.getWorkOrderByTicketId(ticketId)
                .map(res -> ResponseEntity.ok(ApiResponse.success(res, RequestIds.from(http))))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @Operation(summary = "List all work orders", description = "Returns paginated list of issued Gram Panchayat work orders.")
    @GetMapping
    public ResponseEntity<ApiResponse<Page<WorkOrderResponse>>> listWorkOrders(
            Pageable pageable,
            HttpServletRequest http) {
        Page<WorkOrderResponse> page = service.listWorkOrders(pageable);
        return ResponseEntity.ok(ApiResponse.success(page, RequestIds.from(http)));
    }
}
