package com.anibeats.backend.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Public-facing POP feed entry; intentionally omits userId, email, role, and passwordHash.
 */
public record PopResponse(
        UUID id,
        String username,
        String songTitle,
        String artist,
        Instant createdAt
) {
}
