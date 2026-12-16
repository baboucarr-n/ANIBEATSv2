package com.anibeats.backend.dto;

import java.time.Instant;
import java.util.UUID;

public record PopCreateResponse(
        UUID id,
        String username,
        String songTitle,
        String artist,
        Instant createdAt,
        long popCount
) {
}
