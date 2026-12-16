package com.anibeats.backend.service;

import com.anibeats.backend.config.PopProperties;
import com.anibeats.backend.dto.CreatePopRequest;
import com.anibeats.backend.dto.PageResponse;
import com.anibeats.backend.dto.PopCreateResponse;
import com.anibeats.backend.dto.PopResponse;
import com.anibeats.backend.entity.Pop;
import com.anibeats.backend.entity.User;
import com.anibeats.backend.exception.BadRequestException;
import com.anibeats.backend.exception.ConflictException;
import com.anibeats.backend.exception.RateLimitExceededException;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.repository.PopRepository;
import com.anibeats.backend.repository.UserRepository;
import com.anibeats.backend.util.PaginationUtils;
import com.anibeats.backend.util.TextNormalizer;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Service
public class PopService {

    private static final long RATE_LIMIT_WINDOW_SECONDS = 60L;

    private final PopRepository popRepository;
    private final UserRepository userRepository;
    private final PopProperties popProperties;

    public PopService(
            PopRepository popRepository,
            UserRepository userRepository,
            PopProperties popProperties
    ) {
        this.popRepository = popRepository;
        this.userRepository = userRepository;
        this.popProperties = popProperties;
    }

    @Transactional
    public PopCreateResponse createPop(UUID userId, CreatePopRequest request) {
        String songTitle = TextNormalizer.cleanDisplay(request.songTitle());
        String artist = TextNormalizer.cleanDisplay(request.artist());
        if (songTitle.isEmpty()) {
            throw new BadRequestException("Song title is required");
        }
        if (artist.isEmpty()) {
            throw new BadRequestException("Artist is required");
        }

        // Lock this user's row to serialize concurrent POPs per user and fetch the
        // authoritative username from PostgreSQL (never trusted from request input).
        User user = userRepository.findByIdForUpdate(userId)
                .filter(User::isEnabled)
                .orElseThrow(() -> new UnauthorizedException("Authentication required"));

        Instant now = Instant.now();
        Instant rateLimitCutoff = now.minusSeconds(RATE_LIMIT_WINDOW_SECONDS);
        long recentPopsByUser = popRepository.countByUserIdAndCreatedAtAfter(userId, rateLimitCutoff);
        if (recentPopsByUser >= popProperties.getRateLimitPerMinute()) {
            throw new RateLimitExceededException(
                    "Too many POPs. Please wait before trying again.",
                    RATE_LIMIT_WINDOW_SECONDS
            );
        }

        String normalizedTitle = TextNormalizer.normalizeKey(songTitle);
        String normalizedArtist = TextNormalizer.normalizeKey(artist);
        Instant duplicateCutoff = now.minus(Duration.ofMinutes(popProperties.getDuplicateWindowMinutes()));
        if (popRepository.existsByUserIdAndNormalizedTitleAndNormalizedArtistAndCreatedAtAfter(
                userId, normalizedTitle, normalizedArtist, duplicateCutoff)) {
            throw new ConflictException("You can only POP the same song once per hour");
        }

        Pop saved = popRepository.saveAndFlush(new Pop(userId, songTitle, artist, now));
        long popCount = popRepository.countByNormalizedTitleAndNormalizedArtist(normalizedTitle, normalizedArtist);

        return new PopCreateResponse(
                saved.getId(),
                user.getUsername(),
                saved.getSongTitle(),
                saved.getArtist(),
                saved.getCreatedAt(),
                popCount
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<PopResponse> getRecentPops(UUID userId, int page, int size) {
        userRepository.findById(userId)
                .filter(User::isEnabled)
                .orElseThrow(() -> new UnauthorizedException("Authentication required"));

        Pageable pageable = PaginationUtils.toPageable(page, size);
        return PageResponse.from(popRepository.findRecentPops(pageable));
    }
}
