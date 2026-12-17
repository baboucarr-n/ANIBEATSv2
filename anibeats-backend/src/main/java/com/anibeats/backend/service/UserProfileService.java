package com.anibeats.backend.service;

import com.anibeats.backend.dto.UserResponse;
import com.anibeats.backend.entity.User;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.repository.UserRepository;
import com.anibeats.backend.validation.AvatarValidator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class UserProfileService {

    private final UserRepository userRepository;

    public UserProfileService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional
    public UserResponse updateAvatar(UUID userId, String rawAvatarUrl) {
        String validated = AvatarValidator.validateUploadedAvatarDataUrl(rawAvatarUrl);
        User user = requireEnabledUser(userId);
        user.setAvatarUrl(validated);
        user.setAvatarCustom(true);
        User saved = userRepository.saveAndFlush(user);
        return UserResponse.from(saved);
    }

    @Transactional
    public UserResponse removeAvatar(UUID userId) {
        User user = requireEnabledUser(userId);
        user.setAvatarUrl(null);
        // Mark as customized so future Google sign-ins do not resurrect a picture the user removed.
        user.setAvatarCustom(true);
        User saved = userRepository.saveAndFlush(user);
        return UserResponse.from(saved);
    }

    private User requireEnabledUser(UUID userId) {
        return userRepository.findById(userId)
                .filter(User::isEnabled)
                .orElseThrow(() -> new UnauthorizedException("Authentication required"));
    }
}
