package com.anibeats.backend;

import com.anibeats.backend.entity.Role;
import com.anibeats.backend.entity.User;
import com.anibeats.backend.repository.LikedSongRepository;
import com.anibeats.backend.repository.PlaylistRepository;
import com.anibeats.backend.repository.PlaylistSongRepository;
import com.anibeats.backend.repository.PopRepository;
import com.anibeats.backend.repository.RefreshTokenRepository;
import com.anibeats.backend.repository.UserRepository;
import com.anibeats.backend.security.JwtService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class LibraryAndPopIntegrationTest {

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
    private JwtService jwtService;

    private User alice;
    private User bob;
    private String aliceToken;
    private String bobToken;

    @BeforeEach
    void setUp() {
        popRepository.deleteAll();
        playlistSongRepository.deleteAll();
        playlistRepository.deleteAll();
        likedSongRepository.deleteAll();
        refreshTokenRepository.deleteAll();
        userRepository.deleteAll();

        alice = userRepository.saveAndFlush(new User("AliceUser", "alice@example.com", "hash-not-used", Role.USER, true));
        bob = userRepository.saveAndFlush(new User("BobUser", "bob@example.com", "hash-not-used", Role.USER, true));
        aliceToken = jwtService.generateAccessToken(alice);
        bobToken = jwtService.generateAccessToken(bob);
    }

    @Test
    void allPart2EndpointsRequireAuthentication() throws Exception {
        String randomId = UUID.randomUUID().toString();

        mockMvc.perform(get("/api/users/me/liked")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/users/me/liked").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/users/me/liked/" + randomId)).andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/users/me/playlists")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/users/me/playlists").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/playlists/" + randomId)).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/users/me/playlists/" + randomId + "/songs").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/users/me/playlists/" + randomId + "/songs/" + randomId)).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/users/me/playlists/" + randomId)).andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/pops").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/pops")).andExpect(status().isUnauthorized());
    }

    @Test
    void likedSongsSupportsPaginationDuplicatePreventionValidationAndIdorProtection() throws Exception {
        // Spoofed userId in request body must be ignored; ownership binds to Alice from JWT.
        MvcResult firstRes = mockMvc.perform(post("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "userId", bob.getId().toString(),
                                "songTitle", "Jungle",
                                "artist", "Drake",
                                "coverUrl", "https://cdn.example.com/jungle.jpg",
                                "previewUrl", "https://cdn.example.com/jungle-preview.m4a",
                                "fullUrl", "https://cdn.example.com/jungle-full.mp3"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNotEmpty())
                .andExpect(jsonPath("$.songTitle").value("Jungle"))
                .andExpect(jsonPath("$.artist").value("Drake"))
                .andExpect(jsonPath("$.userId").doesNotExist())
                .andExpect(jsonPath("$.normalizedTitle").doesNotExist())
                .andReturn();

        String aliceSongId = objectMapper.readTree(firstRes.getResponse().getContentAsString()).get("id").asText();

        // Duplicate like with different case/whitespace returns 409 for Alice.
        mockMvc.perform(post("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "  JUNGLE  ",
                                "artist", "drake"
                        ))))
                .andExpect(status().isConflict());

        // Bob can like the exact same song independently.
        mockMvc.perform(post("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "Jungle",
                                "artist", "Drake"
                        ))))
                .andExpect(status().isCreated());

        // Unsafe URL schemes and invalid metadata are rejected.
        mockMvc.perform(post("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "Bad Cover",
                                "artist", "Tester",
                                "coverUrl", "javascript:alert(1)"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.coverUrl").isNotEmpty());

        mockMvc.perform(post("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "\u0007\u0000",
                                "artist", "Tester"
                        ))))
                .andExpect(status().isBadRequest());

        // Add two more songs for Alice and verify pagination (newest first).
        Thread.sleep(10);
        mockMvc.perform(post("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("songTitle", "Song Two", "artist", "Artist B"))))
                .andExpect(status().isCreated());
        Thread.sleep(10);
        mockMvc.perform(post("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("songTitle", "Song Three", "artist", "Artist C"))))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .param("page", "0")
                        .param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].songTitle").value("Song Three"))
                .andExpect(jsonPath("$.items[1].songTitle").value("Song Two"))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.hasNext").value(true))
                .andExpect(jsonPath("$.hasPrevious").value(false));

        // Oversized page is clamped to 50; negative page / zero size / bad UUID return 400.
        mockMvc.perform(get("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .param("size", "999"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(50));

        mockMvc.perform(get("/api/users/me/liked")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .param("page", "-1"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(delete("/api/users/me/liked/not-a-uuid")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isBadRequest());

        // IDOR check: Bob gets identical 404 for Alice's song and a random nonexistent ID.
        String bobIdorMsg = objectMapper.readTree(
                mockMvc.perform(delete("/api/users/me/liked/" + aliceSongId)
                                .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                        .andExpect(status().isNotFound())
                        .andReturn().getResponse().getContentAsString()
        ).get("message").asText();

        String missingMsg = objectMapper.readTree(
                mockMvc.perform(delete("/api/users/me/liked/" + UUID.randomUUID())
                                .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                        .andExpect(status().isNotFound())
                        .andReturn().getResponse().getContentAsString()
        ).get("message").asText();

        assertThat(bobIdorMsg).isEqualTo(missingMsg);
        assertThat(likedSongRepository.findByIdAndUserId(UUID.fromString(aliceSongId), alice.getId())).isPresent();

        // Alice can delete her own liked song.
        mockMvc.perform(delete("/api/users/me/liked/" + aliceSongId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isNoContent());
        assertThat(likedSongRepository.findByIdAndUserId(UUID.fromString(aliceSongId), alice.getId())).isEmpty();
    }

    @Test
    void playlistsEnforceOwnershipCrossPlaylistIsolationAndCascadeDelete() throws Exception {
        // Create playlist with spoofed userId; belongs to Alice.
        MvcResult createRes = mockMvc.perform(post("/api/users/me/playlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "userId", bob.getId().toString(),
                                "name", "Late Night Drive"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Late Night Drive"))
                .andExpect(jsonPath("$.songCount").value(0))
                .andExpect(jsonPath("$.userId").doesNotExist())
                .andReturn();

        JsonNode createdPlaylist = objectMapper.readTree(createRes.getResponse().getContentAsString());
        String playlist1Id = createdPlaylist.get("id").asText();
        Instant initialUpdatedAt = Instant.parse(createdPlaylist.get("updatedAt").asText());

        // Blank name rejected.
        mockMvc.perform(post("/api/users/me/playlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("name", "   "))))
                .andExpect(status().isBadRequest());

        Thread.sleep(15);

        // Add two songs transactionally.
        MvcResult song1Res = mockMvc.perform(post("/api/users/me/playlists/" + playlist1Id + "/songs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "Nightcall",
                                "artist", "Kavinsky",
                                "coverUrl", "https://cdn.example.com/nightcall.jpg"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.songTitle").value("Nightcall"))
                .andReturn();
        String song1Id = objectMapper.readTree(song1Res.getResponse().getContentAsString()).get("id").asText();

        Thread.sleep(10);
        mockMvc.perform(post("/api/users/me/playlists/" + playlist1Id + "/songs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "Midnight City",
                                "artist", "M83"
                        ))))
                .andExpect(status().isCreated());

        // Reject unsafe coverUrl.
        mockMvc.perform(post("/api/users/me/playlists/" + playlist1Id + "/songs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "songTitle", "Bad",
                                "artist", "URL",
                                "coverUrl", "data:text/html,<script>alert(1)</script>"
                        ))))
                .andExpect(status().isBadRequest());

        // List playlists returns songCount=2 and updated timestamp.
        MvcResult listRes = mockMvc.perform(get("/api/users/me/playlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].songCount").value(2))
                .andReturn();
        Instant afterAddUpdatedAt = Instant.parse(
                objectMapper.readTree(listRes.getResponse().getContentAsString()).get(0).get("updatedAt").asText()
        );
        assertThat(afterAddUpdatedAt).isAfterOrEqualTo(initialUpdatedAt);

        // Get playlist detail returns songs in insertion order.
        mockMvc.perform(get("/api/users/me/playlists/" + playlist1Id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.songs.length()").value(2))
                .andExpect(jsonPath("$.songs[0].songTitle").value("Nightcall"))
                .andExpect(jsonPath("$.songs[1].songTitle").value("Midnight City"));

        // Bob cannot see, read, mutate, or delete Alice's playlist.
        mockMvc.perform(get("/api/users/me/playlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mockMvc.perform(get("/api/users/me/playlists/" + playlist1Id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/users/me/playlists/" + playlist1Id + "/songs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("songTitle", "Intruder", "artist", "Bob"))))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/users/me/playlists/" + playlist1Id + "/songs/" + song1Id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/users/me/playlists/" + playlist1Id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                .andExpect(status().isNotFound());

        // Cross-playlist IDOR: Alice cannot delete playlist1's song through playlist2's URL.
        String playlist2Id = objectMapper.readTree(
                mockMvc.perform(post("/api/users/me/playlists")
                                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("name", "Gym"))))
                        .andExpect(status().isCreated())
                        .andReturn().getResponse().getContentAsString()
        ).get("id").asText();

        mockMvc.perform(delete("/api/users/me/playlists/" + playlist2Id + "/songs/" + song1Id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isNotFound());

        // Alice removes song1 from playlist1.
        mockMvc.perform(delete("/api/users/me/playlists/" + playlist1Id + "/songs/" + song1Id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isNoContent());
        assertThat(playlistSongRepository.countByPlaylistId(UUID.fromString(playlist1Id))).isEqualTo(1);

        // Alice deletes playlist1; remaining song is cascaded away.
        mockMvc.perform(delete("/api/users/me/playlists/" + playlist1Id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isNoContent());
        assertThat(playlistRepository.findByIdAndUserId(UUID.fromString(playlist1Id), alice.getId())).isEmpty();
        assertThat(playlistSongRepository.countByPlaylistId(UUID.fromString(playlist1Id))).isZero();
    }

    @Test
    void corsAllowsDeleteOnlyForAnibeatsVercelOrigin() throws Exception {
        String id = UUID.randomUUID().toString();
        mockMvc.perform(options("/api/users/me/liked/" + id)
                        .header(HttpHeaders.ORIGIN, "https://anibeats.vercel.app")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "DELETE")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "Authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "https://anibeats.vercel.app"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, containsString("DELETE")))
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS));

        mockMvc.perform(options("/api/users/me/liked/" + id)
                        .header(HttpHeaders.ORIGIN, "https://evil.example.com")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "DELETE"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }
}
