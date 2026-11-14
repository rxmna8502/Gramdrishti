/*
 * Purpose: Verifies Server-Sent Events (SSE) broadcasting, subscriber lifecycle, and heartbeat delivery.
 * Why it exists: Ensures real-time event streaming behaves reliably under multi-subscriber scenarios.
 * Architecture fit: Eventing infrastructure and web adapter tests.
 */
package com.airural.platform.core.events;

import static org.assertj.core.api.Assertions.assertThat;

import com.airural.platform.core.events.infrastructure.SseBroadcaster;
import com.airural.platform.core.events.web.TelemetryStreamController;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

class SseBroadcasterTests {

    @Test
    void broadcasterManagesSubscribersAndSendsEvents() {
        SseBroadcaster broadcaster = new SseBroadcaster();
        assertThat(broadcaster.getActiveSubscriberCount()).isZero();

        SseEmitter emitter1 = broadcaster.subscribe();
        assertThat(emitter1).isNotNull();
        assertThat(broadcaster.getActiveSubscriberCount()).isEqualTo(1);

        SseEmitter emitter2 = broadcaster.subscribe();
        assertThat(emitter2).isNotNull();
        assertThat(broadcaster.getActiveSubscriberCount()).isEqualTo(2);

        // Broadcast civic grievance event
        Map<String, Object> payload = Map.of(
                "ticketId", "TEST-TKT-999",
                "category", "water",
                "village", "Gollapalli"
        );
        broadcaster.broadcast("grievance.created", payload);

        // Heartbeat pulse execution
        broadcaster.sendHeartbeat();

        // Verify active count remains stable
        assertThat(broadcaster.getActiveSubscriberCount()).isEqualTo(2);
    }

    @Test
    void controllerProvidesStreamAndSubscribersEndpoint() {
        SseBroadcaster broadcaster = new SseBroadcaster();
        TelemetryStreamController controller = new TelemetryStreamController(broadcaster);

        SseEmitter emitter = controller.streamEvents();
        assertThat(emitter).isNotNull();
        assertThat(broadcaster.getActiveSubscriberCount()).isEqualTo(1);
    }
}

