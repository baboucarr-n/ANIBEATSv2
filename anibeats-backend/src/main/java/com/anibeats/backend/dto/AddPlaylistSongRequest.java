package com.anibeats.backend.dto;

import com.anibeats.backend.validation.SafeHttpUrl;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AddPlaylistSongRequest(
        @NotBlank(message = "Song title is required")
        @Size(max = 255, message = "Song title must be at most 255 characters")
        String songTitle,

        @NotBlank(message = "Artist is required")
        @Size(max = 255, message = "Artist must be at most 255 characters")
        String artist,

        @Size(max = 2048, message = "Cover URL must be at most 2048 characters")
        @SafeHttpUrl(message = "Cover URL must be a valid http or https URL")
        String coverUrl
) {
}
