/*
 * Purpose: Verifies representative endpoint-to-authority contracts in the Spring Security filter chain.
 * Why it exists: Broad request matching is easy to weaken accidentally when new controllers are added.
 * Architecture fit: Exercises the deployed HTTP authorization boundary without changing production policy or controller behavior.
 */
package com.airural.platform.core.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Contract coverage for representative read and write permission families. */
@ActiveProfiles("test")
@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_CLASS)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:airural_security_contract_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
        "spring.jpa.properties.hibernate.hbm2ddl.import_files="
})
class SecurityEndpointPermissionContractTests {
    private static final List<PermissionCase> CONTRACTS = List.of(
            permission("identity administration", HttpMethod.GET, "/api/v1/admin/users", "USER_MANAGE"),
            permission("activity summary read", HttpMethod.GET, "/api/v1/admin/activity/summary", "AUDIT_READ"),
            permission("activity events read", HttpMethod.GET, "/api/v1/admin/activity/events", "AUDIT_VIEWER"),
            permission("session revoke", HttpMethod.POST, "/api/v1/admin/activity/sessions/00000000-0000-0000-0000-000000000001/revoke", "USER_MANAGE"),
            permission("survey read", HttpMethod.GET, "/api/v1/surveys", "SURVEY_READ"),
            permission("survey write", HttpMethod.POST, "/api/v1/surveys", "SURVEY_MANAGE"),
            permission("evidence read", HttpMethod.GET, "/api/v1/evidence", "EVIDENCE_READ"),
            permission("geospatial read", HttpMethod.GET, "/api/v1/geospatial/households", "GEO_READ"),
            permission("geography read", HttpMethod.GET, "/api/v1/geography/hierarchy", "GEO_READ"),
            permission("event audit read", HttpMethod.GET, "/api/v1/events/audit", "AUDIT_READ"),
            permission("AI model read", HttpMethod.GET, "/api/v1/ai/models", "AI_READ"),
            permission("AI inference", HttpMethod.POST, "/api/v1/ai/inference", "SERVING_INFER"),
            permission("agent read", HttpMethod.GET, "/api/v1/agents", "AGENT_READ"),
            permission("agent execution", HttpMethod.POST, "/api/v1/agents/execute", "AGENT_EXECUTE"),
            permission("decision read", HttpMethod.GET, "/api/v1/decision", "DECISION_READ"),
            permission("decision analysis", HttpMethod.POST, "/api/v1/decision/analyze", "DECISION_ANALYZE"),
            permission("report read", HttpMethod.GET, "/api/v1/reports", "REPORT_READ"),
            permission("report generation", HttpMethod.POST, "/api/v1/reports", "REPORT_GENERATE"),
            permission("platform read", HttpMethod.GET, "/api/v1/platform", "PLATFORM_READ"),
            permission("dataset read", HttpMethod.GET, "/api/v1/datasets", "DATASET_READ"),
            permission("knowledge read", HttpMethod.GET, "/api/v1/knowledge/sources", "KNOWLEDGE_READ"),
            permission("training read", HttpMethod.GET, "/api/v1/training/jobs", "TRAINING_READ"),
            permission("fine-tuning read", HttpMethod.GET, "/api/v1/finetuning/jobs", "FINETUNING_READ"),
            permission("evaluation read", HttpMethod.GET, "/api/v1/evaluation/results", "EVALUATION_READ"),
            permission("multimodal review", HttpMethod.POST, "/api/v1/evaluation/multimodal/reviews", "AI_SAFETY_REVIEW"),
            permission("optimization read", HttpMethod.GET, "/api/v1/optimization/jobs", "OPTIMIZATION_READ"),
            permission("learning read", HttpMethod.GET, "/api/v1/learning/candidates", "LEARNING_READ"),
            permission("governance read", HttpMethod.GET, "/api/v1/governance/policies", "GOVERNANCE_READ"),
            permission("research read", HttpMethod.GET, "/api/v1/research/projects", "RESEARCH_READ"));

    @Autowired
    private MockMvc mockMvc;

    @Test
    void protectedEndpointsRejectWrongAuthoritiesAndAcceptRequiredAuthorities() throws Exception {
        for (PermissionCase contract : CONTRACTS) {
            mockMvc.perform(request(contract))
                    .andExpect(status().isUnauthorized());

            mockMvc.perform(request(contract).with(user("without-required-authority")
                            .authorities(new SimpleGrantedAuthority("UNRELATED_PERMISSION"))))
                    .andExpect(status().isForbidden());

            int allowedStatus = mockMvc.perform(request(contract).with(user("with-required-authority")
                            .authorities(new SimpleGrantedAuthority(contract.authority()))))
                    .andReturn()
                    .getResponse()
                    .getStatus();

            assertThat(allowedStatus)
                    .as("authorized %s request %s should pass the security filter", contract.name(), contract.path())
                    .isNotIn(401, 403);
        }
    }

    @Test
    void protectedIdentityEndpointRequiresAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/users/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void authenticationBootstrapEndpointsRemainPublic() throws Exception {
        for (PermissionCase contract : List.of(
                permission("login", HttpMethod.POST, "/api/v1/auth/login", "unused"),
                permission("register", HttpMethod.POST, "/api/v1/auth/register", "unused"),
                permission("refresh", HttpMethod.POST, "/api/v1/auth/refresh", "unused"))) {
            int responseStatus = mockMvc.perform(request(contract))
                    .andReturn()
                    .getResponse()
                    .getStatus();
            assertThat(responseStatus)
                    .as("public %s endpoint must not require authentication", contract.name())
                    .isNotIn(401, 403);
        }
    }

    private MockHttpServletRequestBuilder request(PermissionCase contract) {
        MockHttpServletRequestBuilder request;
        if (HttpMethod.GET.equals(contract.method())) {
            request = get(contract.path());
        } else if (HttpMethod.POST.equals(contract.method())) {
            request = post(contract.path());
        } else if (HttpMethod.PUT.equals(contract.method())) {
            request = put(contract.path());
        } else if (HttpMethod.PATCH.equals(contract.method())) {
            request = patch(contract.path());
        } else if (HttpMethod.DELETE.equals(contract.method())) {
            request = delete(contract.path());
        } else {
            throw new IllegalArgumentException("Unsupported contract method: " + contract.method());
        }
        return request.contentType(MediaType.APPLICATION_JSON).content("{}");
    }

    private static PermissionCase permission(String name, HttpMethod method, String path, String authority) {
        return new PermissionCase(name, method, path, authority);
    }

    private record PermissionCase(String name, HttpMethod method, String path, String authority) {
    }
}
