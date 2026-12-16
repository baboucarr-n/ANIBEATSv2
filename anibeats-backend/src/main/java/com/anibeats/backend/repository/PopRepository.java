package com.anibeats.backend.repository;

import com.anibeats.backend.dto.PopResponse;
import com.anibeats.backend.entity.Pop;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.UUID;

public interface PopRepository extends JpaRepository<Pop, UUID> {

    boolean existsByUserIdAndNormalizedTitleAndNormalizedArtistAndCreatedAtAfter(
            UUID userId,
            String normalizedTitle,
            String normalizedArtist,
            Instant since
    );

    long countByUserIdAndCreatedAtAfter(UUID userId, Instant since);

    long countByNormalizedTitleAndNormalizedArtist(String normalizedTitle, String normalizedArtist);

    @Query(
            value = """
                    SELECT new com.anibeats.backend.dto.PopResponse(
                        p.id,
                        u.username,
                        p.songTitle,
                        p.artist,
                        p.createdAt
                    )
                    FROM Pop p
                    JOIN User u ON p.userId = u.id
                    ORDER BY p.createdAt DESC, p.id DESC
                    """,
            countQuery = "SELECT COUNT(p.id) FROM Pop p"
    )
    Page<PopResponse> findRecentPops(Pageable pageable);
}
