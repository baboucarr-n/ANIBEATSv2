package com.anibeats.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record GoogleLoginRequest(
        @NotBlank(message = "Google ID token is required")
        @Size(max = 16384, message = "Google ID token is too long")
        String idToken
) {
    @Override
    public String toString() {
        return "GoogleLoginRequest{idToken='[REDACTED]'}";
    }
}
