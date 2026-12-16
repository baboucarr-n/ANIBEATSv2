CREATE TABLE playlist_songs (
    id UUID PRIMARY KEY,
    playlist_id UUID NOT NULL,
    song_title VARCHAR(255) NOT NULL,
    artist VARCHAR(255) NOT NULL,
    cover_url VARCHAR(2048),
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_playlist_songs_playlist FOREIGN KEY (playlist_id) REFERENCES playlists (id) ON DELETE CASCADE
);

CREATE INDEX idx_playlist_songs_playlist_created ON playlist_songs (playlist_id, created_at ASC);
