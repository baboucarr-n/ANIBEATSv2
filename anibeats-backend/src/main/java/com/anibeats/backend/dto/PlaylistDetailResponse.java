package com.anibeats.backend.dto;

import com.anibeats.backend.entity.Playlist;
import com.anibeats.backend.entity.PlaylistSong;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record PlaylistDetailResponse(
        UUID id,
        String name,
        Instant createdAt,
        Instant updatedAt,
        List<PlaylistSongResponse> songs
) {
    public static PlaylistDetailResponse from(Playlist playlist, List<PlaylistSong> songs) {
        List<PlaylistSongResponse> songResponses = songs.stream()
                .map(PlaylistSongResponse::from)
                .toList();
        return new PlaylistDetailResponse(
                playlist.getId(),
                playlist.getName(),
                playlist.getCreatedAt(),
                playlist.getUpdatedAt(),
                songResponses
        );
    }
}
