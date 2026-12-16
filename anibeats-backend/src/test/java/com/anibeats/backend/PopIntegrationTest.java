package com.anibeats.backend;

import com.anibeats.backend.entity.Pop;
import com.anibeats.backend.entity.Role;
import com.anibeats.backend.entity.User;
import com.anibeats.backend.repository.LikedSongRepository;
import com.anibeats.backend.repository.PlaylistRepository;
import com.anibeats.backend.repository.PlaylistSongRepository;
import com.anibeats.backend.repository.PopRepository;
import com.anibeats.backend.repository.RefreshTokenRepository;
import com.anibeats.backend.repository.UserRepository;
import com.anibeats.backend.security.JwtService;
import com.anibeats.backend.security.PopRateLimiter;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "app.pops.rate-limit-per-minute=3",
        "app.pops.attempt-rate-limit-per-minute=30",
        "app.pops.duplicate-window-minutes=60"
})
class PopIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private LikedSongRepository likedSongRepository;

    @Autowired
    private PlaylistSongRepository playlistSongRepository;

    @Autowired
    private PlaylistRepository playlistRepository;

    @Autowired
    private PopRepository popRepository;

    @Autowired
    private PopRateLimiter popRateLimiter;

    @Autowired
    private JwtService jwtService;

    private User alice;
    private User bob;
    private String aliceToken;
    private String bobToken;

    @BeforeEach
    void setUp() {
        popRateLimiter.clear();
        popRepository.deleteAll();
        playlistSongRepository.deleteAll();
        playlistRepository.deleteAll();
        likedSongRepository.deleteAll();
        refreshTokenRepository.deleteAll();
        userRepository.deleteAll();

        alice = userRepository.saveAndFlush(new User("AliceReal", "alice.secret@example.com", "secret-hash-value", Role.USER, true));
        bob = userRepository.saveAndFlush(new User("BobReal", "bob.secret@example.com", "secret-hash-value", Role.USER, true));
        aliceToken = jwtService.generateAccessToken(alice);
        bobToken = jwtService.generateAccessToken(bob);
    }

    @Test
    void popPreventsIdentitySpoofingEnforcesOneHourDuplicateRuleAndReturnsCount() throws Exception {
        // Spoofed userId and username in payload must be completely ignored.
        mockMvc.perform(post("/api/pops")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "userId", bob.getId().toString(),
                                "username", "SpoofedAdmin",
                                "songTitle", "Jungle",
                                "artist", "Drake"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("AliceReal"))
                .andExpect(jsonPath("$.songTitle").value("Jungle"))
                .andExpect(jsonPath("$.artist").value("Drake"))
                .andExpect(jsonPath("$.popCount").value(1))
                .andExpect(jsonPath("$.userId").doesNotExist())
                .andExpect(jsonPath("$.email").doesNotExist());

        // Same user popping the same song again within 1 hour (case/whitespace variant) is rejected.
        mockMvc.perform(post("/api/pops")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "  JUNGLE  ",
                                "artist", "drake"
                        ))))
                .andExpect(status().isConflict());

        // Different user can pop the same song and increments total popCount to 2.
        Thread.sleep(10);
        mockMvc.perform(post("/api/pops")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "jungle",
                                "artist", "Drake"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("BobReal"))
                .andExpect(jsonPath("$.popCount").value(2));

        // GET /api/pops returns recent pops paginated with zero sensitive user info.
        MvcResult feedRes = mockMvc.perform(get("/api/pops")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .param("page", "0")
                        .param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].username").value("BobReal"))
                .andExpect(jsonPath("$.items[0].songTitle").value("jungle"))
                .andExpect(jsonPath("$.items[0].artist").value("Drake"))
                .andExpect(jsonPath("$.items[0].createdAt").isNotEmpty())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.hasNext").value(true))
                .andReturn();

        String feedBody = feedRes.getResponse().getContentAsString();
        assertThat(feedBody).doesNotContain("userId");
        assertThat(feedBody).doesNotContain("email");
        assertThat(feedBody).doesNotContain("passwordHash");
        assertThat(feedBody).doesNotContain("role");
        assertThat(feedBody).doesNotContain("bob.secret@example.com");
        assertThat(feedBody).doesNotContain("secret-hash-value");
    }

    @Test
    void popAllowsSameSongAgainAfterOneHourWindowExpires() throws Exception {
        popRepository.saveAndFlush(new Pop(
                alice.getId(),
                "Blinding Lights",
                "The Weeknd",
                Instant.now().minusSeconds(3660)
        ));

        mockMvc.perform(post("/api/pops")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "Blinding Lights",
                                "artist", "The Weeknd"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.popCount").value(2));
    }

    @Test
    void popEnforcesPerUserRateLimitAndBlocksDisabledUsers() throws Exception {
        for (int i = 1; i <= 3; i++) {
            mockMvc.perform(post("/api/pops")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "songTitle", "Track " + i,
                                    "artist", "Artist " + i
                            ))))
                    .andExpect(status().isCreated());
        }

        // 4th pop within 1 minute returns 429 Too Many Requests with Retry-After header.
        mockMvc.perform(post("/api/pops")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "Track 4",
                                "artist", "Artist 4"
                        ))))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER));

        // Bob is unaffected by Alice's rate limit.
        mockMvc.perform(post("/api/pops")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "Track 4",
                                "artist", "Artist 4"
                        ))))
                .andExpect(status().isCreated());

        // Disabled user is rejected with 401.
        bob.setEnabled(false);
        userRepository.saveAndFlush(bob);
        mockMvc.perform(post("/api/pops")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "Track 5",
                                "artist", "Artist 5"
                        ))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/pops")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                .andExpect(status().isUnauthorized());
    }
}
