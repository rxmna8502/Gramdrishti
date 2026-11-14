/*
 * Purpose: High-performance Server-Sent Events (SSE) broadcaster for platform telemetry and civic events.
 * Why it exists: Provides real-time event streaming to web portals, operations command centers, and field technicians without polling.
 * Architecture fit: Infrastructure adapter in the Events bounded context.
 */
package com.airural.platform.core.events.infrastructure;

import java.io.IOException;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Component
public class SseBroadcaster {
    private static final Logger log = LoggerFactory.getLogger(SseBroadcaster.class);
    private static final long EMITTER_TIMEOUT = 1_800_000L; // 30 minutes
    private static final int MAX_BUFFER_SIZE = 25;

    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();
    private final ConcurrentLinkedDeque<Map<String, Object>> recentEvents = new ConcurrentLinkedDeque<>();

    public record TelemetryEvent(
            String id,
            String type,
            Instant timestamp,
            Object data
    ) {}

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT);
        emitters.add(emitter);

        emitter.onCompletion(() -> {
            emitters.remove(emitter);
            log.debug("SSE client completed, active count: {}", emitters.size());
        });

        emitter.onTimeout(() -> {
            emitters.remove(emitter);
            emitter.complete();
            log.debug("SSE client timed out, active count: {}", emitters.size());
        });

        emitter.onError(throwable -> {
            emitters.remove(emitter);
            log.debug("SSE client error, active count: {}", emitters.size());
        });

        try {
            // Send initial connection handshake
            Map<String, Object> handshake = Map.of(
                    "status", "CONNECTED",
                    "system", "GramDristi Sovereign Real-Time Telemetry",
                    "timestamp", Instant.now().toString(),
                    "activeSubscribers", emitters.size()
            );
            emitter.send(SseEmitter.event()
                    .name("connection.established")
                    .id(UUID.randomUUID().toString())
                    .data(handshake));

            // Deliver recent buffered events for catch-up
            for (Map<String, Object> event : recentEvents) {
                emitter.send(SseEmitter.event()
                        .name(String.valueOf(event.get("type")))
                        .id(String.valueOf(event.get("id")))
                        .data(event));
            }
        } catch (IOException ex) {
            emitters.remove(emitter);
            log.warn("Failed to deliver SSE initial handshake: {}", ex.getMessage());
        }

        return emitter;
    }

    public void broadcast(String eventType, Object payload) {
        String eventId = UUID.randomUUID().toString();
        Instant now = Instant.now();

        Map<String, Object> event = new LinkedHashMap<>();
        event.put("id", eventId);
        event.put("type", eventType);
        event.put("timestamp", now.toString());
        event.put("data", payload);

        // Maintain bounded circular buffer
        recentEvents.addLast(event);
        while (recentEvents.size() > MAX_BUFFER_SIZE) {
            recentEvents.pollFirst();
        }

        List<SseEmitter> deadEmitters = new ArrayList<>();
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .id(eventId)
                        .name(eventType)
                        .data(event));
            } catch (IOException | IllegalStateException ex) {
                deadEmitters.add(emitter);
            }
        }

        if (!deadEmitters.isEmpty()) {
            emitters.removeAll(deadEmitters);
            log.debug("Cleaned up {} disconnected SSE emitters, remaining: {}", deadEmitters.size(), emitters.size());
        }
    }

    @Scheduled(fixedRate = 15000)
    public void sendHeartbeat() {
        if (emitters.isEmpty()) {
            return;
        }

        Map<String, Object> heartbeat = Map.of(
                "pulse", "HEARTBEAT",
                "timestamp", Instant.now().toString(),
                "activeSubscribers", emitters.size()
        );

        broadcast("telemetry.heartbeat", heartbeat);
    }

    public int getActiveSubscriberCount() {
        return emitters.size();
    }
}

