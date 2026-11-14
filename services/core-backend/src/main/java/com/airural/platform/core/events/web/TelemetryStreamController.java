/*
 * Purpose: REST controller exposing Server-Sent Events (SSE) telemetry and event streams.
 * Why it exists: Provides client applications, administrative dashboards, and edge workers with low-latency event push notifications.
 * Architecture fit: Web adapter in the Events bounded context.
 */
package com.airural.platform.core.events.web;

import com.airural.platform.core.common.ApiResponse;
import com.airural.platform.core.common.RequestIds;
import com.airural.platform.core.events.infrastructure.SseBroadcaster;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Tag(name = "Telemetry Streaming", description = "Server-Sent Events endpoints for real-time civic and system events")
@RestController
@RequestMapping("/api/v1/telemetry")
public class TelemetryStreamController {

    private final SseBroadcaster broadcaster;

    public TelemetryStreamController(SseBroadcaster broadcaster) {
        this.broadcaster = broadcaster;
    }

    @Operation(summary = "Real-time Telemetry Stream", description = "Connects an SSE stream for real-time grievance, dispatch, and work order events.")
    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamEvents() {
        return broadcaster.subscribe();
    }

    @Operation(summary = "Active Subscriber Telemetry", description = "Returns the count of active SSE client subscribers.")
    @GetMapping("/subscribers")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getSubscriberStats(HttpServletRequest request) {
        Map<String, Object> stats = Map.of(
                "activeSubscribers", broadcaster.getActiveSubscriberCount(),
                "channel", "telemetry.civic.stream",
                "mode", "SERVER_SENT_EVENTS"
        );
        return ResponseEntity.ok(ApiResponse.success(stats, RequestIds.from(request)));
    }
}

