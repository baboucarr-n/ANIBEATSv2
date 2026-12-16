package com.anibeats.backend.repository;

import com.anibeats.backend.entity.PlaylistSong;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PlaylistSongRepository extends JpaRepository<PlaylistSong, UUID> {

    List<PlaylistSong> findByPlaylistIdOrderByCreatedAtAscIdAsc(UUID playlistId);

    Optional<PlaylistSong> findByIdAndPlaylistId(UUID id, UUID playlistId);

    long countByPlaylistId(UUID playlistId);
}
