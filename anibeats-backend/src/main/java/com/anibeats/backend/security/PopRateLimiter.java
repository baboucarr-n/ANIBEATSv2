package com.anibeats.backend.security;

import com.anibeats.backend.config.PopProperties;
import com.anibeats.backend.exception.RateLimitExceededException;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Lightweight, bounded per-user burst limiter applied before opening a DB transaction on
 * POST /api/pops. Authoritative POP rate limiting and 1-hour deduplication are enforced
 * directly against PostgreSQL (Redis is deferred to Part 3).
 */
@Component
public class PopRateLimiter {

    private static final Duration WINDOW = Duration.ofMinutes(1);
    private static final int MAX_TRACKED_USERS = 10_000;

    private final PopProperties popProperties;
    private final ConcurrentHashMap<UUID, Deque<Instant>> attemptsByUser = new ConcurrentHashMap<>();

    public PopRateLimiter(PopProperties popProperties) {
        this.popProperties = popProperties;
    }

    public void checkAndRecordAttempt(UUID userId) {
        Instant now = Instant.now();
        Instant cutoff = now.minus(WINDOW);

        if (attemptsByUser.size() > MAX_TRACKED_USERS) {
            pruneExpiredUsers(cutoff);
        }

        int maxAttempts = popProperties.getAttemptRateLimitPerMinute();
        AtomicBoolean allowed = new AtomicBoolean(false);
        AtomicLong retryAfterSeconds = new AtomicLong(WINDOW.toSeconds());

        attemptsByUser.compute(userId, (key, existing) -> {
            Deque<Instant> timestamps = existing != null ? existing : new ArrayDeque<>();
            while (!timestamps.isEmpty() && !timestamps.peekFirst().isAfter(cutoff)) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= maxAttempts) {
                Instant oldest = timestamps.peekFirst();
                if (oldest != null) {
                    long remaining = Duration.between(now, oldest.plus(WINDOW)).getSeconds() + 1;
                    retryAfterSeconds.set(Math.max(1L, remaining));
                }
                return timestamps;
            }
            timestamps.addLast(now);
            allowed.set(true);
            return timestamps;
        });

        if (!allowed.get()) {
            throw new RateLimitExceededException(
                    "Too many POP requests. Please wait before trying again.",
                    retryAfterSeconds.get()
            );
        }
    }

    public void clear() {
        attemptsByUser.clear();
    }

    private void pruneExpiredUsers(Instant cutoff) {
        for (UUID key : attemptsByUser.keySet()) {
            attemptsByUser.computeIfPresent(key, (k, timestamps) -> {
                while (!timestamps.isEmpty() && !timestamps.peekFirst().isAfter(cutoff)) {
                    timestamps.pollFirst();
                }
                return timestamps.isEmpty() ? null : timestamps;
            });
        }
    }
}
