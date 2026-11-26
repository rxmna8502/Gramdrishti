/*
 * Purpose: Broadcasts authenticated real-time user and security activity events via Server-Sent Events (SSE).
 * Why it exists: Security & Activity monitoring portals need live feeds of logins, failures, and password changes without exposing PII on public streams.
 * Architecture fit: Infrastructure adapter in the identity security module.
 */
package com.airural.platform.core.identity.application;

import com.airural.platform.core.identity.web.dto.ActivityDtos.ActivityEventResponse;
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

/** Authenticated SSE broadcaster for real-time security and user activity events. */
@Component
public class ActivityStreamBroadcaster {
    private static final Logger log = LoggerFactory.getLogger(ActivityStreamBroadcaster.class);
    private static final long EMITTER_TIMEOUT = 1_800_000L;
    private static final int MAX_BUFFER_SIZE = 40;

    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();
    private final ConcurrentLinkedDeque<ActivityEventResponse> recentEvents = new ConcurrentLinkedDeque<>();

    /** Subscribes an authenticated administrator or auditor SSE client. */
    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT);
        emitters.add(emitter);

        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> {
            emitters.remove(emitter);
            emitter.complete();
        });
        emitter.onError(throwable -> emitters.remove(emitter));

        try {
            Map<String, Object> handshake = Map.of(
                    "status", "CONNECTED",
                    "channel", "audit.activity.stream",
                    "timestamp", Instant.now().toString(),
                    "activeSubscribers", emitters.size());
            emitter.send(SseEmitter.event()
                    .name("connection.established")
                    .id(UUID.randomUUID().toString())
                    .data(handshake));

            for (ActivityEventResponse recent : recentEvents) {
                emitter.send(SseEmitter.event()
                        .name("activity.recorded")
                        .id(recent.id().toString())
                        .data(recent));
            }
        } catch (IOException | IllegalStateException ex) {
            emitters.remove(emitter);
            log.debug("Failed to initialize activity SSE subscriber: {}", ex.getMessage());
        }

        return emitter;
    }

    /** Pushes a newly recorded activity event to all live monitoring subscribers. */
    public void broadcast(ActivityEventResponse event) {
        if (event == null) {
            return;
        }
        recentEvents.addLast(event);
        while (recentEvents.size() > MAX_BUFFER_SIZE) {
            recentEvents.pollFirst();
        }

        List<SseEmitter> dead = new ArrayList<>();
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .id(event.id().toString())
                        .name("activity.recorded")
                        .data(event));
            } catch (IOException | IllegalStateException ex) {
                dead.add(emitter);
            }
        }
        if (!dead.isEmpty()) {
            emitters.removeAll(dead);
        }
    }

    /** Sends periodic keep-alive heartbeats while monitoring tabs are open. */
    @Scheduled(fixedRate = 15000)
    public void sendHeartbeat() {
        if (emitters.isEmpty()) {
            return;
        }
        Map<String, Object> heartbeat = Map.of(
                "pulse", "HEARTBEAT",
                "timestamp", Instant.now().toString(),
                "activeSubscribers", emitters.size());
        List<SseEmitter> dead = new ArrayList<>();
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .id(UUID.randomUUID().toString())
                        .name("activity.heartbeat")
                        .data(heartbeat));
            } catch (IOException | IllegalStateException ex) {
                dead.add(emitter);
            }
        }
        if (!dead.isEmpty()) {
            emitters.removeAll(dead);
        }
    }

    public int getActiveSubscriberCount() {
        return emitters.size();
    }
}
