/*
 * Purpose: Aggregates, filters, and exports security audit trails, active user sessions, and behavioral anomaly alerts.
 * Why it exists: Security teams and auditors need forensic visibility into logins, failures, password changes, and RBAC actions.
 * Architecture fit: Application service for the identity security & activity audit monitoring portal.
 */
package com.airural.platform.core.identity.application;

import com.airural.platform.core.identity.domain.*;
import com.airural.platform.core.identity.infrastructure.AuditEventRepository;
import com.airural.platform.core.identity.infrastructure.RefreshTokenRepository;
import com.airural.platform.core.identity.infrastructure.UserAccountRepository;
import com.airural.platform.core.identity.web.dto.ActivityDtos.*;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Application service for platform activity monitoring, session governance, and forensic audit exports. */
@Service
public class ActivityAuditService {
    private static final int MAX_EXPORT_ROWS = 2000;
    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "createdAt");

    private final AuditEventRepository auditRepository;
    private final UserAccountRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final AuditService auditService;

    public ActivityAuditService(
            AuditEventRepository auditRepository,
            UserAccountRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            AuditService auditService) {
        this.auditRepository = auditRepository;
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.auditService = auditService;
    }

    /** Queries audit events with multi-field filters and actor profile enrichment. */
    @Transactional(readOnly = true)
    public Page<ActivityEventResponse> listEvents(
            String query,
            String category,
            String eventType,
            AuditOutcome outcome,
            UUID actorUserId,
            Instant from,
            Instant to,
            Pageable pageable) {
        Pageable effectivePage = PageRequest.of(
                Math.max(0, pageable.getPageNumber()),
                Math.min(200, Math.max(1, pageable.getPageSize())),
                NEWEST_FIRST);

        List<UserAccountEntity> allUsers = userRepository.findAll();
        Map<UUID, UserAccountEntity> usersById = indexUsersWithRoles(allUsers);
        Set<UUID> queryMatchingUserIds = resolveMatchingUserIds(allUsers, query);

        Specification<AuditEventEntity> spec = buildSpecification(
                query, category, eventType, outcome, actorUserId, from, to, queryMatchingUserIds);
        Page<AuditEventEntity> page = auditRepository.findAll(spec, effectivePage);
        List<ActivityEventResponse> enriched = page.getContent().stream()
                .map(evt -> toResponse(evt, usersById))
                .toList();
        return new PageImpl<>(enriched, effectivePage, page.getTotalElements());
    }

    /** Returns recent security activity scoped exclusively to the calling user. */
    @Transactional(readOnly = true)
    public Page<ActivityEventResponse> listMyActivity(UUID userId, Pageable pageable) {
        return listEvents(null, null, null, null, userId, null, null, pageable);
    }

    /** Computes security KPIs, event breakdowns, active sessions count, and anomaly alerts. */
    @Transactional(readOnly = true)
    public ActivitySummaryResponse summary(int windowHours) {
        int clampedHours = Math.max(1, Math.min(720, windowHours));
        Instant now = Instant.now();
        Instant windowStart = now.minus(clampedHours, ChronoUnit.HOURS);

        long totalAllTime = auditRepository.count();
        List<AuditEventEntity> windowEvents = auditRepository.findByCreatedAtAfterOrderByCreatedAtDesc(windowStart);
        List<UserAccountEntity> users = userRepository.findAll();
        Map<UUID, UserAccountEntity> usersById = indexUsersWithRoles(users);
        List<RefreshTokenEntity> activeSessions = refreshTokenRepository
                .findAllByIsActiveTrueAndRevokedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(now);

        long windowSuccesses = windowEvents.stream().filter(e -> e.outcome() == AuditOutcome.SUCCESS).count();
        long windowFailures = windowEvents.size() - windowSuccesses;

        long loginSucceeded = windowEvents.stream()
                .filter(e -> "LOGIN_SUCCEEDED".equals(e.eventType()) || "EMAIL_LOGIN_SUCCEEDED".equals(e.eventType()))
                .count();
        long loginFailed = windowEvents.stream()
                .filter(e -> "LOGIN_FAILED".equals(e.eventType()) || "EMAIL_CODE_REJECTED".equals(e.eventType()))
                .count();
        long passwordChanges = windowEvents.stream()
                .filter(e -> e.eventType() != null && e.eventType().startsWith("PASSWORD"))
                .count();
        long registrations = windowEvents.stream()
                .filter(e -> "USER_REGISTERED".equals(e.eventType()))
                .count();
        long logouts = windowEvents.stream()
                .filter(e -> "LOGOUT".equals(e.eventType()) || "SESSION_REVOKED".equals(e.eventType()) || "ALL_SESSIONS_REVOKED".equals(e.eventType()))
                .count();
        long refreshes = windowEvents.stream()
                .filter(e -> "TOKEN_REFRESHED".equals(e.eventType()))
                .count();
        long emailOtp = windowEvents.stream()
                .filter(e -> e.eventType() != null && e.eventType().startsWith("EMAIL_"))
                .count();
        long adminActions = windowEvents.stream()
                .filter(e -> "IDENTITY".equals(AuditService.categorizeEventType(e.eventType())) && !"USER_REGISTERED".equals(e.eventType()))
                .count();

        long uniqueUsers = windowEvents.stream()
                .map(AuditEventEntity::actorUserId)
                .filter(Objects::nonNull)
                .distinct()
                .count();
        long uniqueIps = windowEvents.stream()
                .map(AuditEventEntity::ipAddress)
                .filter(ip -> ip != null && !ip.isBlank())
                .distinct()
                .count();

        long activeUsersCount = users.stream().filter(u -> u.status() == AccountStatus.ACTIVE).count();
        long deactivatedUsersCount = users.size() - activeUsersCount;

        Map<String, List<AuditEventEntity>> grouped = windowEvents.stream()
                .collect(Collectors.groupingBy(AuditEventEntity::eventType, LinkedHashMap::new, Collectors.toList()));
        List<EventTypeCount> byType = grouped.entrySet().stream()
                .map(entry -> {
                    long total = entry.getValue().size();
                    long ok = entry.getValue().stream().filter(e -> e.outcome() == AuditOutcome.SUCCESS).count();
                    return new EventTypeCount(
                            entry.getKey(),
                            AuditService.categorizeEventType(entry.getKey()),
                            total,
                            ok,
                            total - ok);
                })
                .sorted(Comparator.comparingLong(EventTypeCount::total).reversed())
                .toList();

        List<AnomalyAlert> alerts = detectAnomalies(windowEvents, usersById);

        return new ActivitySummaryResponse(
                clampedHours,
                now,
                totalAllTime,
                windowEvents.size(),
                windowSuccesses,
                windowFailures,
                loginSucceeded,
                loginFailed,
                passwordChanges,
                registrations,
                logouts,
                refreshes,
                emailOtp,
                adminActions,
                activeSessions.size(),
                uniqueUsers,
                uniqueIps,
                users.size(),
                activeUsersCount,
                deactivatedUsersCount,
                byType,
                alerts);
    }

    /** Lists all currently active refresh-token sessions without returning token hashes. */
    @Transactional(readOnly = true)
    public List<ActiveSessionResponse> listActiveSessions() {
        List<RefreshTokenEntity> active = refreshTokenRepository
                .findAllByIsActiveTrueAndRevokedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(Instant.now());
        return active.stream()
                .map(token -> {
                    UserAccountEntity user = token.user();
                    return new ActiveSessionResponse(
                            token.id(),
                            user.id(),
                            user.email(),
                            user.username(),
                            user.fullName(),
                            user.roles().stream().map(RoleEntity::name).sorted().toList(),
                            token.createdAt(),
                            token.expiresAt());
                })
                .toList();
    }

    /** Force-revokes a single active refresh session and records an audit event. */
    @Transactional
    public void revokeSession(UUID actorUserId, UUID sessionId, String ip, String userAgent) {
        RefreshTokenEntity token = refreshTokenRepository.findById(sessionId)
                .orElseThrow(() -> new IdentityException("SESSION_NOT_FOUND", "Active session was not found", HttpStatus.NOT_FOUND));
        String targetEmail = token.user().email();
        token.revoke();
        auditService.record(
                actorUserId,
                "SESSION_REVOKED",
                AuditOutcome.SUCCESS,
                ip,
                userAgent,
                "session=" + sessionId + "; target=" + targetEmail);
    }

    /** Revokes all active sessions belonging to a target user account. */
    @Transactional
    public int revokeAllUserSessions(UUID actorUserId, UUID targetUserId, String ip, String userAgent) {
        UserAccountEntity target = userRepository.findWithRolesById(targetUserId)
                .orElseThrow(() -> new IdentityException("USER_NOT_FOUND", "User was not found", HttpStatus.NOT_FOUND));
        List<RefreshTokenEntity> tokens = refreshTokenRepository.findAllByUserIdAndIsActiveTrueAndRevokedAtIsNull(targetUserId);
        tokens.forEach(RefreshTokenEntity::revoke);
        auditService.record(
                actorUserId,
                "ALL_SESSIONS_REVOKED",
                AuditOutcome.SUCCESS,
                ip,
                userAgent,
                "target=" + target.email() + "; revokedCount=" + tokens.size());
        return tokens.size();
    }

    /** Lists all users with activity counts, active session counts, and latest event timestamp. */
    @Transactional(readOnly = true)
    public List<UserActivityOverview> listUserActivityDirectory() {
        Instant now = Instant.now();
        Instant since = now.minus(7, ChronoUnit.DAYS);
        List<UserAccountEntity> users = userRepository.findAll();
        Map<UUID, UserAccountEntity> byId = indexUsersWithRoles(users);
        List<AuditEventEntity> recent = auditRepository.findByCreatedAtAfterOrderByCreatedAtDesc(since);
        Map<UUID, Long> sessionCounts = refreshTokenRepository
                .findAllByIsActiveTrueAndRevokedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(now)
                .stream()
                .collect(Collectors.groupingBy(t -> t.user().id(), Collectors.counting()));

        Map<UUID, List<AuditEventEntity>> eventsByActor = recent.stream()
                .filter(e -> e.actorUserId() != null)
                .collect(Collectors.groupingBy(AuditEventEntity::actorUserId));

        return byId.values().stream()
                .map(user -> {
                    List<AuditEventEntity> userEvents = eventsByActor.getOrDefault(user.id(), List.of());
                    long failures = userEvents.stream().filter(e -> e.outcome() == AuditOutcome.FAILURE).count();
                    Instant lastAt = userEvents.stream()
                            .map(AuditEventEntity::createdAt)
                            .max(Comparator.naturalOrder())
                            .orElse(user.lastLoginAt());
                    return new UserActivityOverview(
                            user.id(),
                            user.username(),
                            user.email(),
                            user.fullName(),
                            user.status(),
                            user.roles().stream().map(RoleEntity::name).sorted().toList(),
                            user.lastLoginAt(),
                            sessionCounts.getOrDefault(user.id(), 0L).intValue(),
                            userEvents.size(),
                            failures,
                            lastAt);
                })
                .sorted(Comparator.comparing(UserActivityOverview::lastActivityAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /** Exports filtered activity rows as RFC-4180 CSV with spreadsheet formula neutralization. */
    @Transactional(readOnly = true)
    public String exportCsv(
            String query,
            String category,
            String eventType,
            AuditOutcome outcome,
            UUID actorUserId,
            Instant from,
            Instant to) {
        Page<ActivityEventResponse> page = listEvents(
                query, category, eventType, outcome, actorUserId, from, to, PageRequest.of(0, MAX_EXPORT_ROWS));
        StringBuilder sb = new StringBuilder();
        sb.append("id,timestamp_utc,category,event_type,outcome,actor_user_id,actor_email,actor_full_name,actor_roles,ip_address,user_agent,details\n");
        for (ActivityEventResponse row : page.getContent()) {
            sb.append(csvCell(row.id() != null ? row.id().toString() : "")).append(',')
                    .append(csvCell(row.createdAt() != null ? row.createdAt().toString() : "")).append(',')
                    .append(csvCell(row.category())).append(',')
                    .append(csvCell(row.eventType())).append(',')
                    .append(csvCell(row.outcome())).append(',')
                    .append(csvCell(row.actorUserId() != null ? row.actorUserId().toString() : "")).append(',')
                    .append(csvCell(row.actorEmail())).append(',')
                    .append(csvCell(row.actorFullName())).append(',')
                    .append(csvCell(row.actorRoles() != null ? String.join("|", row.actorRoles()) : "")).append(',')
                    .append(csvCell(row.ipAddress())).append(',')
                    .append(csvCell(row.userAgent())).append(',')
                    .append(csvCell(row.details())).append('\n');
        }
        return sb.toString();
    }

    private Map<UUID, UserAccountEntity> indexUsersWithRoles(List<UserAccountEntity> users) {
        Map<UUID, UserAccountEntity> map = new LinkedHashMap<>();
        for (UserAccountEntity user : users) {
            userRepository.findWithRolesById(user.id()).ifPresentOrElse(
                    loaded -> map.put(loaded.id(), loaded),
                    () -> map.put(user.id(), user));
        }
        return map;
    }

    private Set<UUID> resolveMatchingUserIds(List<UserAccountEntity> users, String query) {
        if (query == null || query.isBlank()) {
            return Set.of();
        }
        String needle = query.trim().toLowerCase(Locale.ROOT);
        return users.stream()
                .filter(u -> (u.email() != null && u.email().toLowerCase(Locale.ROOT).contains(needle))
                        || (u.username() != null && u.username().toLowerCase(Locale.ROOT).contains(needle))
                        || (u.fullName() != null && u.fullName().toLowerCase(Locale.ROOT).contains(needle)))
                .map(UserAccountEntity::id)
                .collect(Collectors.toSet());
    }

    private Specification<AuditEventEntity> buildSpecification(
            String query,
            String category,
            String eventType,
            AuditOutcome outcome,
            UUID actorUserId,
            Instant from,
            Instant to,
            Set<UUID> matchingUserIds) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (actorUserId != null) {
                predicates.add(cb.equal(root.get("actorUserId"), actorUserId));
            }
            if (outcome != null) {
                predicates.add(cb.equal(root.get("outcome"), outcome));
            }
            if (eventType != null && !eventType.isBlank() && !"ALL".equalsIgnoreCase(eventType)) {
                predicates.add(cb.equal(cb.upper(root.get("eventType")), eventType.trim().toUpperCase(Locale.ROOT)));
            }
            if (category != null && !category.isBlank() && !"ALL".equalsIgnoreCase(category)) {
                String cat = category.trim().toUpperCase(Locale.ROOT);
                if ("PASSWORD".equals(cat)) {
                    predicates.add(cb.like(cb.upper(root.get("eventType")), "PASSWORD%"));
                } else if ("AUTH".equals(cat)) {
                    predicates.add(cb.or(
                            cb.like(cb.upper(root.get("eventType")), "LOGIN%"),
                            cb.like(cb.upper(root.get("eventType")), "EMAIL_%"),
                            cb.like(cb.upper(root.get("eventType")), "TOKEN_%"),
                            cb.equal(cb.upper(root.get("eventType")), "LOGOUT"),
                            cb.like(cb.upper(root.get("eventType")), "%SESSION%")));
                } else if ("IDENTITY".equals(cat)) {
                    predicates.add(cb.or(
                            cb.like(cb.upper(root.get("eventType")), "USER_%"),
                            cb.like(cb.upper(root.get("eventType")), "ROLE_%"),
                            cb.like(cb.upper(root.get("eventType")), "ORGANIZATION_%"),
                            cb.like(cb.upper(root.get("eventType")), "PERMISSION_%"),
                            cb.like(cb.upper(root.get("eventType")), "ADMIN_%"),
                            cb.like(cb.upper(root.get("eventType")), "ACTIVITY_%")));
                } else if ("OPERATIONS".equals(cat)) {
                    predicates.add(cb.and(
                            cb.notLike(cb.upper(root.get("eventType")), "PASSWORD%"),
                            cb.notLike(cb.upper(root.get("eventType")), "LOGIN%"),
                            cb.notLike(cb.upper(root.get("eventType")), "EMAIL_%"),
                            cb.notLike(cb.upper(root.get("eventType")), "TOKEN_%"),
                            cb.notEqual(cb.upper(root.get("eventType")), "LOGOUT"),
                            cb.notLike(cb.upper(root.get("eventType")), "%SESSION%"),
                            cb.notLike(cb.upper(root.get("eventType")), "USER_%"),
                            cb.notLike(cb.upper(root.get("eventType")), "ROLE_%"),
                            cb.notLike(cb.upper(root.get("eventType")), "ORGANIZATION_%"),
                            cb.notLike(cb.upper(root.get("eventType")), "PERMISSION_%"),
                            cb.notLike(cb.upper(root.get("eventType")), "ADMIN_%"),
                            cb.notLike(cb.upper(root.get("eventType")), "ACTIVITY_%")));
                }
            }
            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), from));
            }
            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), to));
            }
            if (query != null && !query.isBlank()) {
                String pattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                List<Predicate> orPredicates = new ArrayList<>();
                orPredicates.add(cb.like(cb.lower(root.get("eventType")), pattern));
                orPredicates.add(cb.like(cb.lower(cb.coalesce(root.get("details"), "")), pattern));
                orPredicates.add(cb.like(cb.lower(cb.coalesce(root.get("ipAddress"), "")), pattern));
                orPredicates.add(cb.like(cb.lower(cb.coalesce(root.get("userAgent"), "")), pattern));
                if (!matchingUserIds.isEmpty()) {
                    orPredicates.add(root.get("actorUserId").in(matchingUserIds));
                }
                predicates.add(cb.or(orPredicates.toArray(Predicate[]::new)));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private ActivityEventResponse toResponse(AuditEventEntity entity, Map<UUID, UserAccountEntity> usersById) {
        UserAccountEntity actor = entity.actorUserId() == null ? null : usersById.get(entity.actorUserId());
        String email = actor != null ? actor.email() : null;
        String username = actor != null ? actor.username() : null;
        String fullName = actor != null ? actor.fullName() : null;
        List<String> roles = actor != null
                ? actor.roles().stream().map(RoleEntity::name).sorted().toList()
                : List.of();
        return new ActivityEventResponse(
                entity.id(),
                entity.actorUserId(),
                email,
                username,
                fullName,
                roles,
                entity.eventType(),
                AuditService.categorizeEventType(entity.eventType()),
                entity.outcome().name(),
                entity.ipAddress(),
                entity.userAgent(),
                entity.details(),
                entity.createdAt());
    }

    private List<AnomalyAlert> detectAnomalies(List<AuditEventEntity> events, Map<UUID, UserAccountEntity> usersById) {
        List<AnomalyAlert> alerts = new ArrayList<>();

        Map<String, List<AuditEventEntity>> failedLoginsByTarget = events.stream()
                .filter(e -> "LOGIN_FAILED".equals(e.eventType()) || "EMAIL_CODE_REJECTED".equals(e.eventType()))
                .collect(Collectors.groupingBy(e -> {
                    if (e.actorUserId() != null && usersById.containsKey(e.actorUserId())) {
                        return usersById.get(e.actorUserId()).email();
                    }
                    return e.details() != null ? e.details() : "unknown";
                }));

        failedLoginsByTarget.forEach((target, list) -> {
            if (list.size() >= 2) {
                String severity = list.size() >= 5 ? "HIGH" : "MEDIUM";
                alerts.add(new AnomalyAlert(
                        severity,
                        "REPEATED_AUTH_FAILURE",
                        "Repeated authentication failures",
                        list.size() + " failed sign-in or OTP attempts targeting " + target,
                        target,
                        list.size(),
                        list.get(0).createdAt()));
            }
        });

        events.stream()
                .filter(e -> "LOGIN_FAILED".equals(e.eventType()) && e.details() != null && e.details().contains("DEACTIVATED"))
                .collect(Collectors.groupingBy(e -> e.details(), Collectors.toList()))
                .forEach((target, list) -> alerts.add(new AnomalyAlert(
                        "HIGH",
                        "DEACTIVATED_ACCOUNT_LOGIN",
                        "Deactivated account sign-in attempt",
                        "Blocked login attempt on disabled account: " + target,
                        target,
                        list.size(),
                        list.get(0).createdAt())));

        events.stream()
                .filter(e -> "ADMIN_PORTAL_ACCESS_DENIED".equals(e.eventType()) || "ACTIVITY_PORTAL_ACCESS_DENIED".equals(e.eventType()))
                .collect(Collectors.groupingBy(e -> e.details() != null ? e.details() : e.eventType(), Collectors.toList()))
                .forEach((target, list) -> alerts.add(new AnomalyAlert(
                        "HIGH",
                        "UNAUTHORIZED_PORTAL_ATTEMPT",
                        "Unauthorized portal access blocked",
                        "Non-privileged account rejected at restricted portal gate (" + target + ")",
                        target,
                        list.size(),
                        list.get(0).createdAt())));

        events.stream()
                .filter(e -> "PASSWORD_CHANGED".equals(e.eventType()) || "PASSWORD_RESET_BY_ADMIN".equals(e.eventType()))
                .findFirst()
                .ifPresent(latest -> {
                    long count = events.stream()
                            .filter(e -> "PASSWORD_CHANGED".equals(e.eventType()) || "PASSWORD_RESET_BY_ADMIN".equals(e.eventType()))
                            .count();
                    alerts.add(new AnomalyAlert(
                            "INFO",
                            "CREDENTIAL_ROTATION",
                            "Password change / reset activity",
                            count + " password rotation event(s) recorded in this window.",
                            latest.details() != null ? latest.details() : "identity",
                            count,
                            latest.createdAt()));
                });

        alerts.sort(Comparator.comparingInt((AnomalyAlert a) -> switch (a.severity()) {
            case "HIGH" -> 0;
            case "MEDIUM" -> 1;
            default -> 2;
        }).thenComparing(AnomalyAlert::lastSeenAt, Comparator.nullsLast(Comparator.reverseOrder())));

        return alerts;
    }

    private static String csvCell(String raw) {
        String safe = raw == null ? "" : raw;
        if (!safe.isEmpty()) {
            char first = safe.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                safe = "'" + safe;
            }
        }
        return "\"" + safe.replace("\"", "\"\"") + "\"";
    }
}
