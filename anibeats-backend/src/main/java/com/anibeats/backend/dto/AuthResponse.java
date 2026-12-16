package com.anibeats.backend.dto;

public record AuthResponse(
        String accessToken,
        String refreshToken,
        String tokenType,
        long expiresIn,
        UserResponse user
) {
    @Override
    public String toString() {
        return "AuthResponse{accessToken='[REDACTED]', refreshToken='[REDACTED]', tokenType='" + tokenType
                + "', expiresIn=" + expiresIn + ", userId=" + (user != null ? user.id() : null) + "}";
    }
}
