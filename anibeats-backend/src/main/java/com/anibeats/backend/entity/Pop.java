package com.anibeats.backend.entity;

import com.anibeats.backend.util.TextNormalizer;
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
@Table(name = "pops")
public class Pop {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "song_title", nullable = false, length = 255)
    private String songTitle;

    @Column(name = "artist", nullable = false, length = 255)
    private String artist;

    @Column(name = "normalized_title", nullable = false, length = 255)
    private String normalizedTitle;

    @Column(name = "normalized_artist", nullable = false, length = 255)
    private String normalizedArtist;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected Pop() {
        // Required by JPA
    }

    public Pop(UUID userId, String songTitle, String artist, Instant createdAt) {
        this.userId = userId;
        this.songTitle = songTitle;
        this.artist = artist;
        this.normalizedTitle = TextNormalizer.normalizeKey(songTitle);
        this.normalizedArtist = TextNormalizer.normalizeKey(artist);
        this.createdAt = createdAt;
    }

    @PrePersist
    void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
        this.normalizedTitle = TextNormalizer.normalizeKey(this.songTitle);
        this.normalizedArtist = TextNormalizer.normalizeKey(this.artist);
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getSongTitle() {
        return songTitle;
    }

    public String getArtist() {
        return artist;
    }

    public String getNormalizedTitle() {
        return normalizedTitle;
    }

    public String getNormalizedArtist() {
        return normalizedArtist;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
