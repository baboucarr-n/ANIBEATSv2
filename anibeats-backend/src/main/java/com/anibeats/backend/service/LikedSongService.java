package com.anibeats.backend.service;

import com.anibeats.backend.dto.LikeSongRequest;
import com.anibeats.backend.dto.LikedSongResponse;
import com.anibeats.backend.dto.PageResponse;
import com.anibeats.backend.entity.LikedSong;
import com.anibeats.backend.entity.User;
import com.anibeats.backend.exception.BadRequestException;
import com.anibeats.backend.exception.ConflictException;
import com.anibeats.backend.exception.NotFoundException;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.repository.LikedSongRepository;
import com.anibeats.backend.repository.UserRepository;
import com.anibeats.backend.util.PaginationUtils;
import com.anibeats.backend.util.TextNormalizer;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class LikedSongService {

    private static final String DUPLICATE_LIKE_MESSAGE = "Song is already in your liked songs";
    private static final String LIKED_SONG_NOT_FOUND_MESSAGE = "Liked song not found";

    private final LikedSongRepository likedSongRepository;
    private final UserRepository userRepository;

    public LikedSongService(LikedSongRepository likedSongRepository, UserRepository userRepository) {
        this.likedSongRepository = likedSongRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<LikedSongResponse> getLikedSongs(UUID userId, int page, int size) {
        requireEnabledUser(userId);
        Pageable pageable = PaginationUtils.toPageable(page, size);
        Page<LikedSongResponse> result = likedSongRepository
                .findByUserIdOrderByCreatedAtDescIdDesc(userId, pageable)
                .map(LikedSongResponse::from);
        return PageResponse.from(result);
    }

    public LikedSongResponse likeSong(UUID userId, LikeSongRequest request) {
        requireEnabledUser(userId);

        String songTitle = TextNormalizer.cleanDisplay(request.songTitle());
        String artist = TextNormalizer.cleanDisplay(request.artist());
        if (songTitle.isEmpty()) {
            throw new BadRequestException("Song title is required");
        }
        if (artist.isEmpty()) {
            throw new BadRequestException("Artist is required");
        }

        String normalizedTitle = TextNormalizer.normalizeKey(songTitle);
        String normalizedArtist = TextNormalizer.normalizeKey(artist);
        if (likedSongRepository.existsByUserIdAndNormalizedTitleAndNormalizedArtist(
                userId, normalizedTitle, normalizedArtist)) {
            throw new ConflictException(DUPLICATE_LIKE_MESSAGE);
        }

        LikedSong likedSong = new LikedSong(
                userId,
                songTitle,
                artist,
                TextNormalizer.normalizeOptionalUrl(request.coverUrl()),
                TextNormalizer.normalizeOptionalUrl(request.previewUrl()),
                TextNormalizer.normalizeOptionalUrl(request.fullUrl())
        );

        try {
            LikedSong saved = likedSongRepository.saveAndFlush(likedSong);
            return LikedSongResponse.from(saved);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException(DUPLICATE_LIKE_MESSAGE);
        }
    }

    @Transactional
    public void removeLikedSong(UUID userId, UUID likedSongId) {
        requireEnabledUser(userId);
        LikedSong likedSong = likedSongRepository.findByIdAndUserId(likedSongId, userId)
                .orElseThrow(() -> new NotFoundException(LIKED_SONG_NOT_FOUND_MESSAGE));
        likedSongRepository.delete(likedSong);
    }

    private void requireEnabledUser(UUID userId) {
        userRepository.findById(userId)
                .filter(User::isEnabled)
                .orElseThrow(() -> new UnauthorizedException("Authentication required"));
    }
}
