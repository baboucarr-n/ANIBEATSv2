package com.anibeats.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Intentionally excludes userId; ownership is always derived from the verified JWT principal.
 */
public record CreatePlaylistRequest(
        @NotBlank(message = "Playlist name is required")
        @Size(min = 1, max = 120, message = "Playlist name must be between 1 and 120 characters")
        String name
) {
}
