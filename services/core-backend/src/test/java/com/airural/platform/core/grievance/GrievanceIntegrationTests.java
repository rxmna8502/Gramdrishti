/*
 * Purpose: Verifies citizen grievance submission, keyword search, statistics, dispatch, work-order creation, and Stage-5 resolution.
 * Why it exists: Prevents regressions in the 5-stage Civic workflow, category/priority normalization, and status transition guards.
 * Architecture fit: API and H2 persistence integration test suite for the Civic grievance module.
 */
package com.airural.platform.core.grievance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@ActiveProfiles("test")
@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_CLASS)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:airural_grievance_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH"
})
class GrievanceIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void grievanceLifecycleSearchStatsWorkOrderAndStage5ResolveWorkEndToEnd() throws Exception {
        // 1. Submit health grievance with alias category and lowercase priority
        String healthBody = mockMvc.perform(post("/api/v1/grievances")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "citizenName": "Lakshmi Narayana",
                                  "citizenPhone": "9876543210",
                                  "village": "Konaraopet",
                                  "ward": "Ward 02",
                                  "district": "Rajanna Sircilla",
                                  "category": "rural_healthcare",
                                  "assetTag": "PHC-02-CON",
                                  "infraTitle": "Sub-Centre Cold Chain Freezer",
                                  "scheme": "NHM Telangana",
                                  "description": "Vaccine cold-chain temperature excursion after voltage drop.",
                                  "latitude": 18.4865,
                                  "longitude": 78.7652,
                                  "priority": "high"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.category").value("health"))
                .andExpect(jsonPath("$.data.priority").value("High"))
                .andExpect(jsonPath("$.data.status").value("pending"))
                .andExpect(jsonPath("$.data.stage").value(1))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode healthJson = objectMapper.readTree(healthBody);
        String healthTicketId = healthJson.at("/data/ticketId").asText();
        assertThat(healthTicketId).startsWith("GD-CIV-");

        // 2. Submit water grievance via alias and verify normalization
        String waterBody = mockMvc.perform(post("/api/v1/grievances")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "citizenName": "Rameshwaram Goud",
                                  "citizenPhone": "9876501234",
                                  "village": "Vemulawada",
                                  "ward": "Ward 05",
                                  "district": "Rajanna Sircilla",
                                  "category": "water_sanitation",
                                  "description": "Zero borewell flow near school tank.",
                                  "latitude": 18.4682,
                                  "longitude": 78.8681,
                                  "priority": "EMERGENCY"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.category").value("water"))
                .andExpect(jsonPath("$.data.priority").value("Emergency"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        String waterTicketId = objectMapper.readTree(waterBody).at("/data/ticketId").asText();

        // 3. Verify searchTerm and search query parameter parity
        mockMvc.perform(get("/api/v1/grievances")
                        .param("searchTerm", "Konaraopet")
                        .param("category", "health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].ticketId").value(healthTicketId));

        mockMvc.perform(get("/api/v1/grievances")
                        .param("search", waterTicketId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].ticketId").value(waterTicketId));

        // 4. Verify live stats
        mockMvc.perform(get("/api/v1/grievances/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalGrievances").value(2))
                .andExpect(jsonPath("$.data.pendingReview").value(2))
                .andExpect(jsonPath("$.data.resolved").value(0));

        // 5. Reject premature Stage-5 resolution before a work order is issued
        mockMvc.perform(patch("/api/v1/grievances/{ticketId}/resolve", healthTicketId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resolutionNotes\":\"Premature attempt\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("GRIEVANCE_INVALID_STATE_TRANSITION"));

        // 6. Missing ticket yields 404
        mockMvc.perform(get("/api/v1/grievances/GD-CIV-99999"))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/v1/grievances/GD-CIV-99999/resolve")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isNotFound());

        // 7. Dispatch lineman -> Stage 3
        mockMvc.perform(patch("/api/v1/grievances/{ticketId}/dispatch", healthTicketId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "linemanName": "SureshElectrical Tech",
                                  "linemanPhone": "+91 94401 11223",
                                  "etaHours": 4
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("dispatched"))
                .andExpect(jsonPath("$.data.stage").value(3))
                .andExpect(jsonPath("$.data.assignedLineman.name").value("SureshElectrical Tech"));

        // 8. Issue official work order (and verify idempotency on repeat call) -> Stage 4
        String workOrderBody = mockMvc.perform(post("/api/v1/work-orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "ticketId": "%s",
                                  "approvedBy": "Mandal Parishad Development Officer",
                                  "totalBudget": 18500.00,
                                  "assignedContractor": "Telangana Rural Electricals",
                                  "slaHours": 24
                                }
                                """.formatted(healthTicketId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ticketId").value(healthTicketId))
                .andExpect(jsonPath("$.data.totalBudget").value(18500.0))
                .andExpect(jsonPath("$.data.assignedContractor").value("Telangana Rural Electricals"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        String orderId = objectMapper.readTree(workOrderBody).at("/data/orderId").asText();
        assertThat(orderId).startsWith("GP-PIP-2026-");

        mockMvc.perform(post("/api/v1/work-orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "ticketId": "%s",
                                  "approvedBy": "Duplicate Officer"
                                }
                                """.formatted(healthTicketId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderId").value(orderId));

        mockMvc.perform(get("/api/v1/work-orders/ticket/{ticketId}", healthTicketId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderId").value(orderId))
                .andExpect(jsonPath("$.data.coordinates").value("18.48650 N, 78.76520 E"));

        // 9. Stage-5 Resolution succeeds cleanly once work_order_issued
        mockMvc.perform(patch("/api/v1/grievances/{ticketId}/resolve", healthTicketId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "resolutionNotes": "Stabilizer installed and cold chain temperature verified at 4C.",
                                  "verifiedByCitizen": true
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("resolved"))
                .andExpect(jsonPath("$.data.stage").value(5));

        // 10. Repeated resolution or dispatch on resolved ticket yields 409 Conflict
        mockMvc.perform(patch("/api/v1/grievances/{ticketId}/resolve", healthTicketId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("GRIEVANCE_ALREADY_RESOLVED"));

        mockMvc.perform(patch("/api/v1/grievances/{ticketId}/dispatch", healthTicketId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"linemanName\":\"Late Tech\"}"))
                .andExpect(status().isConflict());

        // 11. Stats reflect resolved and remaining pending tickets
        mockMvc.perform(get("/api/v1/grievances/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalGrievances").value(2))
                .andExpect(jsonPath("$.data.resolved").value(1))
                .andExpect(jsonPath("$.data.pendingReview").value(1));
    }
}
