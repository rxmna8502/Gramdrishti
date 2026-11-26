/*
 * Purpose: Extracts client network and user-agent metadata safely from HTTP requests.
 * Why it exists: Reverse proxies and Next.js BFF routes forward client IPs via headers that must be normalized cleanly for audit logs.
 * Architecture fit: Shared HTTP metadata utility in core common package.
 */
package com.airural.platform.core.common;

import jakarta.servlet.http.HttpServletRequest;

/** Utility for normalizing client IP and User-Agent metadata. */
public final class RequestMetadata {
    private static final int MAX_IP_LENGTH = 80;
    private static final int MAX_UA_LENGTH = 500;

    private RequestMetadata() {
    }

    /** Resolves client IP checking proxy headers before falling back to remoteAddr. */
    public static String clientIp(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        String candidate = null;
        if (forwarded != null && !forwarded.isBlank()) {
            int comma = forwarded.indexOf(',');
            candidate = (comma >= 0 ? forwarded.substring(0, comma) : forwarded).trim();
        }
        if (candidate == null || candidate.isBlank()) {
            String realIp = request.getHeader("X-Real-IP");
            if (realIp != null && !realIp.isBlank()) {
                candidate = realIp.trim();
            }
        }
        if (candidate == null || candidate.isBlank()) {
            candidate = request.getRemoteAddr();
        }
        return truncate(candidate, MAX_IP_LENGTH);
    }

    /** Resolves HTTP User-Agent capped to storage length. */
    public static String userAgent(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        String ua = request.getHeader("User-Agent");
        if (ua == null || ua.isBlank()) {
            return null;
        }
        return truncate(ua.trim(), MAX_UA_LENGTH);
    }

    private static String truncate(String value, int maxLen) {
        if (value == null) {
            return null;
        }
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }
}
