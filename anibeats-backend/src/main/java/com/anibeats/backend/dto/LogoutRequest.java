package com.anibeats.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LogoutRequest(
        @NotBlank(message = "Refresh token is required")
        @Size(max = 512, message = "Refresh token is invalid")
        String refreshToken
) {
    @Override
    public String toString() {
        return "LogoutRequest{refreshToken='[REDACTED]'}";
    }
}
