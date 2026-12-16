package com.anibeats.backend.dto;

import com.anibeats.backend.entity.LikedSong;

import java.time.Instant;
import java.util.UUID;

public record LikedSongResponse(
        UUID id,
        String songTitle,
        String artist,
        String coverUrl,
        String previewUrl,
        String fullUrl,
        Instant createdAt
) {
    public static LikedSongResponse from(LikedSong song) {
        return new LikedSongResponse(
                song.getId(),
                song.getSongTitle(),
                song.getArtist(),
                song.getCoverUrl(),
                song.getPreviewUrl(),
                song.getFullUrl(),
                song.getCreatedAt()
        );
    }
}
