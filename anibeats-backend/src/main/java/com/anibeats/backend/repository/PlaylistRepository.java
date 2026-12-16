package com.anibeats.backend.repository;

import com.anibeats.backend.dto.PlaylistSummaryResponse;
import com.anibeats.backend.entity.Playlist;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PlaylistRepository extends JpaRepository<Playlist, UUID> {

    Optional<Playlist> findByIdAndUserId(UUID id, UUID userId);

    long countByUserId(UUID userId);

    @Query("""
            SELECT new com.anibeats.backend.dto.PlaylistSummaryResponse(
                p.id,
                p.name,
                COUNT(ps.id),
                p.createdAt,
                p.updatedAt
            )
            FROM Playlist p
            LEFT JOIN PlaylistSong ps ON ps.playlistId = p.id
            WHERE p.userId = :userId
            GROUP BY p.id, p.name, p.createdAt, p.updatedAt
            ORDER BY p.updatedAt DESC, p.createdAt DESC
            """)
    List<PlaylistSummaryResponse> findSummariesByUserId(@Param("userId") UUID userId);
}
