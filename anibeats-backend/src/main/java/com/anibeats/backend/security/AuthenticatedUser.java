package com.anibeats.backend.security;

import com.anibeats.backend.entity.Role;

import java.util.UUID;

public record AuthenticatedUser(
        UUID id,
        String username,
        Role role
) {
}
