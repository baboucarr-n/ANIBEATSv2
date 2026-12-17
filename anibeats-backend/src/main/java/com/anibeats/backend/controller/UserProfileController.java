package com.anibeats.backend.controller;

import com.anibeats.backend.dto.UpdateAvatarRequest;
import com.anibeats.backend.dto.UserResponse;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.security.AuthenticatedUser;
import com.anibeats.backend.service.UserProfileService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/users/me")
public class UserProfileController {

    private final UserProfileService userProfileService;

    public UserProfileController(UserProfileService userProfileService) {
        this.userProfileService = userProfileService;
    }

    @PutMapping("/avatar")
    public ResponseEntity<UserResponse> updateAvatar(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody UpdateAvatarRequest request
    ) {
        return ResponseEntity.ok(userProfileService.updateAvatar(requireUserId(principal), request.avatarUrl()));
    }

    @DeleteMapping("/avatar")
    public ResponseEntity<UserResponse> removeAvatar(
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return ResponseEntity.ok(userProfileService.removeAvatar(requireUserId(principal)));
    }

    private UUID requireUserId(AuthenticatedUser principal) {
        if (principal == null || principal.id() == null) {
            throw new UnauthorizedException("Authentication required");
        }
        return principal.id();
    }
}
