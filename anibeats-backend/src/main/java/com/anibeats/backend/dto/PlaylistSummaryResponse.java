package com.anibeats.backend.dto;

import java.time.Instant;
import java.util.UUID;

public record PlaylistSummaryResponse(
        UUID id,
        String name,
        long songCount,
        Instant createdAt,
        Instant updatedAt
) {
}
