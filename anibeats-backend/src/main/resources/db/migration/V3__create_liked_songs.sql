CREATE TABLE liked_songs (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    song_title VARCHAR(255) NOT NULL,
    artist VARCHAR(255) NOT NULL,
    normalized_title VARCHAR(255) NOT NULL,
    normalized_artist VARCHAR(255) NOT NULL,
    cover_url VARCHAR(2048),
    preview_url VARCHAR(2048),
    full_url VARCHAR(2048),
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_liked_songs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_liked_songs_user_song UNIQUE (user_id, normalized_title, normalized_artist)
);

CREATE INDEX idx_liked_songs_user_created ON liked_songs (user_id, created_at DESC);
