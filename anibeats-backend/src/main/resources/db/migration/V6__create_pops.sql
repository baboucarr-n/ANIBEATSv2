CREATE TABLE pops (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    song_title VARCHAR(255) NOT NULL,
    artist VARCHAR(255) NOT NULL,
    normalized_title VARCHAR(255) NOT NULL,
    normalized_artist VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_pops_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX idx_pops_created_at ON pops (created_at DESC);
CREATE INDEX idx_pops_user_created_at ON pops (user_id, created_at DESC);
CREATE INDEX idx_pops_user_song_created ON pops (user_id, normalized_title, normalized_artist, created_at DESC);
CREATE INDEX idx_pops_song ON pops (normalized_title, normalized_artist);
