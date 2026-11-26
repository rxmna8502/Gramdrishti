/*
 * Purpose: Verifies activity audit logs, password change, admin password reset, session revocation, and RBAC enforcement end to end.
 * Why it exists: Security monitoring and admin governance portals depend on verified telemetry and fail-closed authorization.
 * Architecture fit: Integration coverage for identity audit tracking and lifecycle security controls.
 */
package com.airural.platform.core.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.airural.platform.core.identity.domain.RoleEntity;
import com.airural.platform.core.identity.infrastructure.PermissionRepository;
import com.airural.platform.core.identity.infrastructure.RoleRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** Integration tests for platform activity monitoring, password rotation, and session control. */
@ActiveProfiles("test")
@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_CLASS)
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:airural_activity_audit_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH")
class ActivityAuditIntegrationTests {
    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private PermissionRepository permissionRepository;

    @BeforeEach
    void ensureDefaultAndAuditorRoles() {
        if (roleRepository.findByName("FIELD_SURVEYOR").isEmpty()) {
            roleRepository.save(new RoleEntity("FIELD_SURVEYOR", "Default field surveyor test role", Set.of()));
        }
        if (roleRepository.findByName("AUDITOR").isEmpty()) {
            var auditRead = permissionRepository.findByName("AUDIT_READ").stream().collect(java.util.stream.Collectors.toSet());
            roleRepository.save(new RoleEntity("AUDITOR", "Read-only auditor test role", auditRead));
        }
    }

    @Test
    void tracksLoginsFailuresPasswordChangesAndEnforcesAuditRbac() throws Exception {
        // First registered user becomes ADMINISTRATOR (bootstrap).
        JsonNode adminTokens = register("sec.admin", "sec.admin@example.gov", "AdminPassStrong#2026");
        String adminJwt = adminTokens.at("/data/accessToken").asText();

        // Second user becomes FIELD_SURVEYOR.
        JsonNode fieldTokens = register("field.user", "field.user@example.gov", "FieldPassStrong#2026");
        String fieldJwt = fieldTokens.at("/data/accessToken").asText();
        String fieldRefresh = fieldTokens.at("/data/refreshToken").asText();

        String fieldUserId = objectMapper.readTree(mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + fieldJwt))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString())
                .at("/data/id").asText();

        // Non-admin user must be denied access to activity monitoring endpoints.
        mockMvc.perform(get("/api/v1/admin/activity/summary"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/activity/summary")
                        .header("Authorization", "Bearer " + fieldJwt))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/activity/events")
                        .header("Authorization", "Bearer " + fieldJwt))
                .andExpect(status().isForbidden());

        // Trigger repeated failed logins for anomaly detection (known and unknown email).
        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-Forwarded-For", "198.51.100.44")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"field.user@example.gov\",\"password\":\"WrongPassword!\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-Forwarded-For", "198.51.100.44")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"field.user@example.gov\",\"password\":\"WrongPassword2!\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"missing.user@example.gov\",\"password\":\"WrongPassword!\"}"))
                .andExpect(status().isUnauthorized());

        // Wrong current password must fail and record PASSWORD_CHANGE_FAILED.
        mockMvc.perform(post("/api/v1/users/me/password")
                        .header("Authorization", "Bearer " + fieldJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"BadCurrentPass!\",\"newPassword\":\"NewFieldPass#2026\"}"))
                .andExpect(status().isBadRequest());

        // Valid password change updates password, revokes prior refresh token, and records PASSWORD_CHANGED.
        JsonNode pwChanged = objectMapper.readTree(mockMvc.perform(post("/api/v1/users/me/password")
                        .header("Authorization", "Bearer " + fieldJwt)
                        .header("X-Forwarded-For", "203.0.113.9")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"FieldPassStrong#2026\",\"newPassword\":\"NewFieldPass#2026\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(pwChanged.at("/data/revokedRefreshSessions").asInt()).isGreaterThanOrEqualTo(1);

        // Old refresh token is now invalid, old password fails, new password succeeds.
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + fieldRefresh + "\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"field.user@example.gov\",\"password\":\"FieldPassStrong#2026\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"field.user@example.gov\",\"password\":\"NewFieldPass#2026\"}"))
                .andExpect(status().isOk());

        // Signed-in field user can view own security activity.
        String myActivityJson = mockMvc.perform(get("/api/v1/users/me/activity")
                        .header("Authorization", "Bearer " + fieldJwt))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(myActivityJson).contains("PASSWORD_CHANGED").contains("LOGIN_FAILED");

        // Admin role update & password reset & deactivation/activation are tracked.
        mockMvc.perform(put("/api/v1/admin/users/" + fieldUserId + "/roles")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roles\":[\"AUDITOR\",\"ANALYST\"]}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/admin/users/" + fieldUserId + "/reset-password")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newPassword\":\"AdminResetPass#2026\"}"))
                .andExpect(status().isOk());

        // Verify activity summary, events filter, CSV export, and sessions work for admin.
        JsonNode summary = objectMapper.readTree(mockMvc.perform(get("/api/v1/admin/activity/summary?windowHours=24")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(summary.at("/data/passwordChangeCount").asLong()).isGreaterThanOrEqualTo(3L);
        assertThat(summary.at("/data/loginFailedCount").asLong()).isGreaterThanOrEqualTo(4L);
        assertThat(summary.at("/data/alerts").toString()).contains("REPEATED_AUTH_FAILURE");

        String eventsJson = mockMvc.perform(get("/api/v1/admin/activity/events?category=PASSWORD&q=field.user")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(eventsJson).contains("PASSWORD_CHANGED").contains("PASSWORD_RESET_BY_ADMIN").contains("203.0.113.9");

        String csv = mockMvc.perform(get("/api/v1/admin/activity/export")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(csv).contains("timestamp_utc,category,event_type").contains("PASSWORD_CHANGED");

        // Now user has AUDITOR role -> can read activity summary and events, but still cannot revoke sessions.
        String updatedFieldJwt = objectMapper.readTree(mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"field.user@example.gov\",\"password\":\"AdminResetPass#2026\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString())
                .at("/data/accessToken").asText();

        mockMvc.perform(get("/api/v1/admin/activity/summary")
                        .header("Authorization", "Bearer " + updatedFieldJwt))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/admin/activity/users/" + fieldUserId + "/revoke-sessions")
                        .header("Authorization", "Bearer " + updatedFieldJwt))
                .andExpect(status().isForbidden());

        // Active sessions list and session revocation by admin.
        JsonNode sessions = objectMapper.readTree(mockMvc.perform(get("/api/v1/admin/activity/sessions")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(sessions.at("/data").size()).isGreaterThanOrEqualTo(1);
        String targetSessionId = sessions.at("/data/0/sessionId").asText();

        mockMvc.perform(post("/api/v1/admin/activity/sessions/" + targetSessionId + "/revoke")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk());
    }

    private JsonNode register(String username, String email, String password) throws Exception {
        String payload = """
                {
                  "username": "%s",
                  "email": "%s",
                  "fullName": "%s Fullname",
                  "phoneNumber": "+910000000000",
                  "password": "%s",
                  "organizationCode": "PLATFORM"
                }
                """.formatted(username, email, username, password);
        String body = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }
}
