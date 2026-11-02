package com.airural.platform.core.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.airural.platform.core.identity.domain.RoleEntity;
import com.airural.platform.core.identity.infrastructure.RoleRepository;
import com.fasterxml.jackson.databind.*;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** Opt-in real SMTP test. Accounts exist only in the isolated in-memory test database. */
@EnabledIfEnvironmentVariable(named = "EMAIL_DELIVERY_SMOKE", matches = "true")
@ActiveProfiles("test")
@SpringBootTest(properties = {"airural.security.email.enabled=true", "spring.mail.host=127.0.0.1", "spring.mail.port=1025",
    "spring.datasource.url=jdbc:h2:mem:email_delivery_smoke;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH"})
@AutoConfigureMockMvc
class LocalEmailDeliverySmokeTests {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired RoleRepository roles;

    @Test void registrationCodeIsDeliveredToLocalInboxAndVerifiesExactlyOnce() throws Exception {
        roles.save(new RoleEntity("FIELD_SURVEYOR", "Isolated SMTP test", Set.of()));
        String email = "smtp-smoke-" + UUID.randomUUID() + "@example.test";
        String body = mapper.writeValueAsString(Map.of("email", email, "username", UUID.randomUUID().toString(),
                "fullName", "Local SMTP Test", "password", "LocalSmokePassword-123", "organizationCode", "PLATFORM"));
        JsonNode challenge = mapper.readTree(mvc.perform(post("/api/v1/auth/email/register")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).path("data");
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        JsonNode messages = inbox(client, "http://127.0.0.1:8025/api/v1/messages").path("messages");
        String messageId = null;
        for (JsonNode message : messages) {
            if (message.path("To").toString().contains(email)) messageId = message.path("ID").asText();
        }
        assertThat(messageId).as("real email delivered to Mailpit").isNotBlank();
        String text = inbox(client, "http://127.0.0.1:8025/api/v1/message/" + messageId).path("Text").asText();
        var match = Pattern.compile("code is: ([0-9]{6})").matcher(text);
        assertThat(match.find()).isTrue();
        String verification = mapper.writeValueAsString(Map.of("challengeId", challenge.path("challengeId").asText(), "code", match.group(1)));
        JsonNode session = mapper.readTree(mvc.perform(post("/api/v1/auth/email/verify").contentType(MediaType.APPLICATION_JSON)
                .content(verification)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data");
        assertThat(session.path("accessToken").asText()).isNotBlank();
        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + session.path("accessToken").asText())).andExpect(status().isOk());
        mvc.perform(post("/api/v1/auth/email/verify").contentType(MediaType.APPLICATION_JSON).content(verification)).andExpect(status().isBadRequest());
    }

    private JsonNode inbox(HttpClient client, String url) throws Exception {
        var response = client.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(5)).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        return mapper.readTree(response.body());
    }
}
