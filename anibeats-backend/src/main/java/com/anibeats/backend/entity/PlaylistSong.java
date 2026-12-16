package com.anibeats.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "playlist_songs")
public class PlaylistSong {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "playlist_id", nullable = false, updatable = false)
    private UUID playlistId;

    @Column(name = "song_title", nullable = false, length = 255)
    private String songTitle;

    @Column(name = "artist", nullable = false, length = 255)
    private String artist;

    @Column(name = "cover_url", length = 2048)
    private String coverUrl;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PlaylistSong() {
        // Required by JPA
    }

    public PlaylistSong(UUID playlistId, String songTitle, String artist, String coverUrl) {
        this.playlistId = playlistId;
        this.songTitle = songTitle;
        this.artist = artist;
        this.coverUrl = coverUrl;
    }

    @PrePersist
    void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getPlaylistId() {
        return playlistId;
    }

    public String getSongTitle() {
        return songTitle;
    }

    public String getArtist() {
        return artist;
    }

    public String getCoverUrl() {
        return coverUrl;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
