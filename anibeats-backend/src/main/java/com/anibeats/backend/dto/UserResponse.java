package com.anibeats.backend.dto;

import com.anibeats.backend.entity.Role;
import com.anibeats.backend.entity.User;

import java.time.Instant;
import java.util.UUID;

public record UserResponse(
        UUID id,
        String username,
        String email,
        Role role,
        String avatarUrl,
        Instant createdAt
) {
    public static UserResponse from(User user) {
        return new UserResponse(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getRole(),
                user.getAvatarUrl(),
                user.getCreatedAt()
        );
    }

    @Override
    public String toString() {
        return "UserResponse{id=" + id + ", username='" + username + "', role=" + role
                + ", hasAvatar=" + (avatarUrl != null) + ", createdAt=" + createdAt + "}";
    }
}
