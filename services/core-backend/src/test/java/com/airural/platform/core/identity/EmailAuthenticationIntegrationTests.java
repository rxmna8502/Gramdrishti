package com.airural.platform.core.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.airural.platform.core.identity.application.EmailCodeSender;
import com.airural.platform.core.identity.infrastructure.UserAccountRepository;
import com.airural.platform.core.identity.infrastructure.RoleRepository;
import com.airural.platform.core.identity.domain.RoleEntity;
import java.util.Set;
import com.fasterxml.jackson.databind.*;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
    "airural.security.email.enabled=true",
    "spring.datasource.url=jdbc:h2:mem:email_auth_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH"
})
@ActiveProfiles("test")
@AutoConfigureMockMvc
class EmailAuthenticationIntegrationTests {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired UserAccountRepository users;
    @Autowired RoleRepository roles;
    @MockBean EmailCodeSender sender;
    final Map<String, String> codes = new ConcurrentHashMap<>();

    @BeforeEach void captureDelivery() {
        if (roles.findByName("FIELD_SURVEYOR").isEmpty()) {
            roles.save(new RoleEntity("FIELD_SURVEYOR", "Isolated test field role", Set.of()));
        }
        doAnswer(invocation -> { codes.put(invocation.getArgument(0), invocation.getArgument(1)); return null; })
                .when(sender).send(anyString(), anyString());
    }

    Map<String, String> registration(String email) {
        return Map.of("email", email, "username", UUID.randomUUID().toString(), "fullName", "Email Test User",
                "password", "LocalTestPassword-123", "organizationCode", "PLATFORM");
    }

    JsonNode request(String path, Object payload, int expected) throws Exception {
        return mapper.readTree(mvc.perform(post("/api/v1/auth/" + path)
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(payload)))
                .andExpect(status().is(expected)).andReturn().getResponse().getContentAsString());
    }

    @Test void explicitVerificationCreatesLeastPrivilegeAccountAndSingleUseTokens() throws Exception {
        String email = "verified-" + UUID.randomUUID() + "@example.test";
        JsonNode challenge = request("email/register", registration(email), 200).path("data");
        assertThat(users.existsByEmail(email)).isFalse();
        assertThat(challenge.has("code")).isFalse();
        Map<String, String> verify = Map.of("challengeId", challenge.path("challengeId").asText(), "code", codes.get(email));
        JsonNode session = request("email/verify", verify, 200).path("data");
        String token = session.path("accessToken").asText();
        assertThat(token).isNotBlank();
        JsonNode me = mapper.readTree(mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data");
        assertThat(me.path("roles").toString()).contains("FIELD_SURVEYOR").doesNotContain("ADMINISTRATOR");
        request("email/verify", verify, 400);
        mvc.perform(get("/api/v1/admin/users").header("Authorization", "Bearer " + token)).andExpect(status().isForbidden());
        JsonNode login = request("email/login", Map.of("email", email), 200).path("data");
        request("email/verify", Map.of("challengeId", login.path("challengeId").asText(), "code", codes.get(email)), 200);
    }

    @Test void invalidAttemptsRemainPersistedAndLockTheChallenge() throws Exception {
        String email = "attempts-" + UUID.randomUUID() + "@example.test";
        JsonNode challenge = request("email/register", registration(email), 200).path("data");
        String correct = codes.get(email);
        String wrong = correct.equals("000000") ? "000001" : "000000";
        for (int i = 0; i < 5; i++) request("email/verify", Map.of("challengeId", challenge.path("challengeId").asText(), "code", wrong), 400);
        request("email/verify", Map.of("challengeId", challenge.path("challengeId").asText(), "code", correct), 400);
        assertThat(users.existsByEmail(email)).isFalse();
    }

    @Test void resendIsThrottledAndLegacyRegistrationCannotBypassVerification() throws Exception {
        String email = "resend-" + UUID.randomUUID() + "@example.test";
        request("email/login", Map.of("email", email), 200);
        request("email/login", Map.of("email", email), 429);
        request("register", registration(email), 400);
        assertThat(users.existsByEmail(email)).isFalse();
    }

    @Test void unauthenticatedAccessAndMalformedCodesFailClosed() throws Exception {
        mvc.perform(get("/api/v1/users/me")).andExpect(status().isUnauthorized());
        request("email/verify", Map.of("challengeId", UUID.randomUUID().toString(), "code", "bad"), 400);
        request("email/verify", Map.of("challengeId", UUID.randomUUID().toString(), "code", "123456"), 400);
    }
}
