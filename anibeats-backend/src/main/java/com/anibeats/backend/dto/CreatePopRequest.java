package com.anibeats.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Intentionally excludes userId and username; identity is always resolved server-side from the
 * verified JWT and the users table in PostgreSQL.
 */
public record CreatePopRequest(
        @NotBlank(message = "Song title is required")
        @Size(max = 255, message = "Song title must be at most 255 characters")
        String songTitle,

        @NotBlank(message = "Artist is required")
        @Size(max = 255, message = "Artist must be at most 255 characters")
        String artist
) {
}
