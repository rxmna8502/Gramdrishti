/*
 * Purpose: Asynchronously dispatches citizen notifications and field SMS through the mobile gateway.
 * Why it exists: Connects Kafka event streams (notification.created) to field technician and citizen communication channels.
 * Architecture fit: Consumer integration service in the event-driven backbone.
 */
package com.airural.platform.core.events.application;

import com.airural.platform.shared.events.PlatformEvent;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class NotificationDispatchService {
    private static final Logger log = LoggerFactory.getLogger(NotificationDispatchService.class);
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;
    private final String gatewayUrl;
    private final Counter dispatchSuccessCounter;
    private final Counter dispatchFailureCounter;

    public NotificationDispatchService(
            ObjectMapper objectMapper,
            MeterRegistry meterRegistry,
            @Value("${airural.notifications.sms.gateway-url:${MOBILE_SMS_GATEWAY_URL:http://web-portal:3000/api/sms/send}}") String gatewayUrl) {
        this.objectMapper = objectMapper;
        this.gatewayUrl = gatewayUrl != null && !gatewayUrl.isBlank() ? gatewayUrl : "http://web-portal:3000/api/sms/send";
        this.httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(3))
                .build();
        this.dispatchSuccessCounter = Counter.builder("platform.notifications.sms.success").register(meterRegistry);
        this.dispatchFailureCounter = Counter.builder("platform.notifications.sms.failure").register(meterRegistry);
    }

    /**
     * Consumes a notification platform event from Kafka and forwards the SMS payload to the mobile gateway.
     */
    public void dispatchNotification(PlatformEvent event) {
        Map<String, Object> payload = event.payload();
        if (payload == null || payload.isEmpty()) {
            log.warn("Notification event {} has an empty payload; skipping dispatch", event.eventId());
            return;
        }

        String phone = payload.containsKey("citizenPhone")
                ? String.valueOf(payload.get("citizenPhone"))
                : payload.containsKey("phone") ? String.valueOf(payload.get("phone")) : null;

        String message = payload.containsKey("smsMessage")
                ? String.valueOf(payload.get("smsMessage"))
                : payload.containsKey("message") ? String.valueOf(payload.get("message")) : null;

        String ticketId = payload.containsKey("ticketId") ? String.valueOf(payload.get("ticketId")) : "N/A";

        if (phone == null || phone.isBlank() || message == null || message.isBlank()) {
            log.info("Notification event {} missing recipient phone or message content; eventType={}",
                    event.eventId(), event.eventType());
            return;
        }

        String cleanPhone = phone.replaceAll("\\D", "");
        if (cleanPhone.length() > 10) {
            cleanPhone = cleanPhone.substring(cleanPhone.length() - 10);
        }

        log.info("Dispatching field notification for ticket #{} to recipient +91{} via gateway {}", ticketId, cleanPhone, gatewayUrl);

        try {
            Map<String, String> requestBody = Map.of(
                    "phone", cleanPhone,
                    "text", message
            );

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(gatewayUrl))
                    .timeout(Duration.ofSeconds(4))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(requestBody)))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                log.info("SMS notification forwarded to gateway for ticket #{}: status={}, body={}",
                        ticketId, response.statusCode(), response.body());
                dispatchSuccessCounter.increment();
            } else {
                log.warn("SMS gateway responded with non-200 for ticket #{}: status={}, body={}",
                        ticketId, response.statusCode(), response.body());
                dispatchFailureCounter.increment();
            }
        } catch (Exception ex) {
            log.warn("Could not reach SMS gateway at {} for ticket #{}: {}. Notification remains preserved in Kafka/PostgreSQL log.",
                    gatewayUrl, ticketId, ex.getMessage());
            dispatchFailureCounter.increment();
        }
    }
}
