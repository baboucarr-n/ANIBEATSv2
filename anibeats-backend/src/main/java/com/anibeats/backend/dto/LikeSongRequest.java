package com.anibeats.backend.dto;

import com.anibeats.backend.validation.SafeHttpUrl;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Intentionally excludes userId; ownership is always derived from the verified JWT principal.
 */
public record LikeSongRequest(
        @NotBlank(message = "Song title is required")
        @Size(max = 255, message = "Song title must be at most 255 characters")
        String songTitle,

        @NotBlank(message = "Artist is required")
        @Size(max = 255, message = "Artist must be at most 255 characters")
        String artist,

        @Size(max = 2048, message = "Cover URL must be at most 2048 characters")
        @SafeHttpUrl(message = "Cover URL must be a valid http or https URL")
        String coverUrl,

        @Size(max = 2048, message = "Preview URL must be at most 2048 characters")
        @SafeHttpUrl(message = "Preview URL must be a valid http or https URL")
        String previewUrl,

        @Size(max = 2048, message = "Full URL must be at most 2048 characters")
        @SafeHttpUrl(message = "Full URL must be a valid http or https URL")
        String fullUrl
) {
}
