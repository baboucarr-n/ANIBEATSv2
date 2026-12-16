package com.anibeats.backend.repository;

import com.anibeats.backend.entity.LikedSong;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface LikedSongRepository extends JpaRepository<LikedSong, UUID> {

    Page<LikedSong> findByUserIdOrderByCreatedAtDescIdDesc(UUID userId, Pageable pageable);

    Optional<LikedSong> findByIdAndUserId(UUID id, UUID userId);

    boolean existsByUserIdAndNormalizedTitleAndNormalizedArtist(
            UUID userId,
            String normalizedTitle,
            String normalizedArtist
    );
}
