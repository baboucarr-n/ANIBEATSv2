package com.anibeats.backend.dto;

import com.anibeats.backend.entity.PlaylistSong;

import java.time.Instant;
import java.util.UUID;

public record PlaylistSongResponse(
        UUID id,
        String songTitle,
        String artist,
        String coverUrl,
        Instant createdAt
) {
    public static PlaylistSongResponse from(PlaylistSong song) {
        return new PlaylistSongResponse(
                song.getId(),
                song.getSongTitle(),
                song.getArtist(),
                song.getCoverUrl(),
                song.getCreatedAt()
        );
    }
}
