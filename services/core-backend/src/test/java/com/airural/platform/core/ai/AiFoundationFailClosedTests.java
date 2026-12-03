/*
 * Purpose: Verifies fail-closed behavior for governed RAG queries and absence of synthetic NO_VECTOR_MATCH citations.
 * Why it exists: Ensures Commit 3 grounding safeguards hold even when rag-service is unreachable or no local vectors match.
 * Architecture fit: API integration test targeting AiFoundationService in the AI bounded context.
 */
package com.airural.platform.core.ai;

import static org.assertj.core.api.Assertions.assertThat;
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
        "spring.datasource.url=jdbc:h2:mem:airural_ai_fail_closed_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
        "airural.ai.rag-service-url=http://127.0.0.1:59999"
})
class AiFoundationFailClosedTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void governedFailClosedAndUnmatchedFallbackNeverEmitSyntheticNoVectorMatch() throws Exception {
        String registerBody = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "grounding.admin",
                                  "email": "grounding.admin@example.gov",
                                  "fullName": "Grounding Admin",
                                  "password": "VeryStrongPassword123!",
                                  "organizationCode": "PLATFORM"
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        String token = objectMapper.readTree(registerBody).at("/data/accessToken").asText();

        // 1. Governed query fails closed when rag-service is unreachable
        String governedResponse = mockMvc.perform(post("/api/v1/ai/rag/query")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "query": "How do we diagnose pump air-lock vs distribution pipeline leak?",
                                  "collectionName": "knowledge",
                                  "topK": 3,
                                  "context": {
                                    "domain": "water_sanitation",
                                    "governed_only": true
                                  }
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.supportStatus").value("RAG_SERVICE_UNAVAILABLE"))
                .andExpect(jsonPath("$.data.citationValidationStatus").value("FAILED"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode governedData = objectMapper.readTree(governedResponse).at("/data");
        assertThat(governedData.at("/citations")).isEmpty();
        assertThat(governedResponse).doesNotContain("NO_VECTOR_MATCH");

        // 2. Unmatched non-governed query never fabricates a NO_VECTOR_MATCH citation
        String unmatchedResponse = mockMvc.perform(post("/api/v1/ai/rag/query")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "query": "Unrelated quantum superconductor query with zero local documents",
                                  "collectionName": "knowledge",
                                  "topK": 3
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.supportStatus").value("INSUFFICIENT_EVIDENCE"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode unmatchedData = objectMapper.readTree(unmatchedResponse).at("/data");
        assertThat(unmatchedData.at("/citations")).isEmpty();
        assertThat(unmatchedResponse).doesNotContain("NO_VECTOR_MATCH");
    }
}
