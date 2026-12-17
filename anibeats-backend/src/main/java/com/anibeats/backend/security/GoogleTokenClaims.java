package com.anibeats.backend.security;

public record GoogleTokenClaims(
        String subject,
        String email,
        boolean emailVerified,
        String name,
        String picture
) {
    @Override
    public String toString() {
        return "GoogleTokenClaims{subject='[REDACTED]', emailVerified=" + emailVerified + "}";
    }
}
