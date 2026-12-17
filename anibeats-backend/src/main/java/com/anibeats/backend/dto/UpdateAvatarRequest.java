package com.anibeats.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateAvatarRequest(
        @NotBlank(message = "Avatar image is required")
        @Size(max = 360000, message = "Avatar image is too large")
        String avatarUrl
) {
    @Override
    public String toString() {
        int length = avatarUrl != null ? avatarUrl.length() : 0;
        return "UpdateAvatarRequest{avatarUrl='[REDACTED]', length=" + length + "}";
    }
}
