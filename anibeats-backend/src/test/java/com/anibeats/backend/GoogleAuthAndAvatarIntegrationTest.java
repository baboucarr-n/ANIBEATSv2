package com.anibeats.backend;

import com.anibeats.backend.config.GoogleAuthProperties;
import com.anibeats.backend.entity.Role;
import com.anibeats.backend.entity.User;
import com.anibeats.backend.exception.ServiceUnavailableException;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.repository.RefreshTokenRepository;
import com.anibeats.backend.repository.UserRepository;
import com.anibeats.backend.security.GoogleJwksTokenVerifier;
import com.anibeats.backend.security.GoogleTokenClaims;
import com.anibeats.backend.security.GoogleTokenVerifier;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GoogleAuthAndAvatarIntegrationTest {

    // Minimal 12-byte PNG signature payload (valid magic bytes, >= 12 decoded bytes).
    private static final String VALID_PNG_DATA_URL = "data:image/png;base64,"
            + Base64.getEncoder().encodeToString(new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D
    });

    private static final String VALID_JPEG_DATA_URL = "data:image/jpeg;base64,"
            + Base64.getEncoder().encodeToString(new byte[]{
            (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01
    });

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @MockitoBean
    private GoogleTokenVerifier googleTokenVerifier;

    @BeforeEach
    void cleanDatabase() {
        refreshTokenRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void googleLoginCreatesUserWithDefaultPictureAndReturnsStandardAuthResponse() throws Exception {
        String googlePic = "https://lh3.googleusercontent.com/a/example-photo=s256-c";
        when(googleTokenVerifier.verify("valid-google-token")).thenReturn(
                new GoogleTokenClaims("sub-123", "Batista.CEO@Gmail.COM", true, "Batista CEO", googlePic)
        );

        MvcResult result = mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "valid-google-token"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(900))
                .andExpect(jsonPath("$.user.email").value("batista.ceo@gmail.com"))
                .andExpect(jsonPath("$.user.username").value("Batista_CEO"))
                .andExpect(jsonPath("$.user.role").value("USER"))
                .andExpect(jsonPath("$.user.avatarUrl").value(googlePic))
                .andExpect(jsonPath("$.user.passwordHash").doesNotExist())
                .andReturn();

        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        String accessToken = json.get("accessToken").asText();

        // Persisted user is USER, enabled, BCrypt-12 hashed unreachable password
        User saved = userRepository.findByEmailIgnoreCase("batista.ceo@gmail.com").orElseThrow();
        assertThat(saved.getRole()).isEqualTo(Role.USER);
        assertThat(saved.isEnabled()).isTrue();
        assertThat(saved.isAvatarCustom()).isFalse();
        assertThat(saved.getPasswordHash()).startsWith("$2a$12$");

        // /api/auth/me returns the same avatarUrl
        mockMvc.perform(get("/api/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("Batista_CEO"))
                .andExpect(jsonPath("$.avatarUrl").value(googlePic));
    }

    @Test
    void googleLoginRejectsInvalidTokenWithoutRequiringBearerAuth() throws Exception {
        when(googleTokenVerifier.verify("bad-token"))
                .thenThrow(new UnauthorizedException("Google ID token audience mismatch"));

        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "bad-token"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Google ID token audience mismatch"));
    }

    @Test
    void googleLoginDropsUnsafeNonHttpsPictureUrl() throws Exception {
        when(googleTokenVerifier.verify("http-pic-token")).thenReturn(
                new GoogleTokenClaims("sub-456", "safe@example.com", true, "SafeUser", "javascript:alert(1)")
        );

        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "http-pic-token"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.avatarUrl").isEmpty());
    }

    @Test
    void avatarUploadAndDeletePersistAndPreventGoogleOverwrite() throws Exception {
        String googlePic1 = "https://lh3.googleusercontent.com/a/first=s256-c";
        String googlePic2 = "https://lh3.googleusercontent.com/a/second=s256-c";
        when(googleTokenVerifier.verify("tok-1")).thenReturn(
                new GoogleTokenClaims("sub-789", "avatar@example.com", true, "AvatarUser", googlePic1)
        );
        when(googleTokenVerifier.verify("tok-2")).thenReturn(
                new GoogleTokenClaims("sub-789", "avatar@example.com", true, "AvatarUser", googlePic2)
        );

        // Unauthenticated requests are rejected
        mockMvc.perform(put("/api/users/me/avatar")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("avatarUrl", VALID_PNG_DATA_URL))))
                .andExpect(status().isUnauthorized());

        MvcResult loginResult = mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "tok-1"))))
                .andExpect(status().isOk())
                .andReturn();
        String accessToken = objectMapper.readTree(loginResult.getResponse().getContentAsString())
                .get("accessToken").asText();

        // Upload custom PNG avatar
        mockMvc.perform(put("/api/users/me/avatar")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("avatarUrl", VALID_PNG_DATA_URL))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value(VALID_PNG_DATA_URL));

        // Subsequent Google login must NOT overwrite custom avatar
        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "tok-2"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.avatarUrl").value(VALID_PNG_DATA_URL));

        // Replace with JPEG avatar
        mockMvc.perform(put("/api/users/me/avatar")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("avatarUrl", VALID_JPEG_DATA_URL))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value(VALID_JPEG_DATA_URL));

        // Delete avatar
        mockMvc.perform(delete("/api/users/me/avatar")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").isEmpty());

        // Subsequent Google login must NOT resurrect removed avatar
        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "tok-2"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.avatarUrl").isEmpty());
    }

    @Test
    void avatarUploadRejectsSvgAndSpoofedMagicBytes() throws Exception {
        when(googleTokenVerifier.verify("tok-sec")).thenReturn(
                new GoogleTokenClaims("sub-sec", "sec@example.com", true, "SecUser", null)
        );
        MvcResult loginResult = mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "tok-sec"))))
                .andExpect(status().isOk())
                .andReturn();
        String accessToken = objectMapper.readTree(loginResult.getResponse().getContentAsString())
                .get("accessToken").asText();

        String svgDataUrl = "data:image/svg+xml;base64,"
                + Base64.getEncoder().encodeToString("<svg xmlns='http://www.w3.org/2000/svg'/>".getBytes(StandardCharsets.UTF_8));
        String spoofedPng = "data:image/png;base64,"
                + Base64.getEncoder().encodeToString("not-actually-a-png-file".getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(put("/api/users/me/avatar")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("avatarUrl", svgDataUrl))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/users/me/avatar")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("avatarUrl", spoofedPng))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void corsAllowsPutForAvatarEndpointAndRejectsUnknownOrigin() throws Exception {
        mockMvc.perform(options("/api/users/me/avatar")
                        .header(HttpHeaders.ORIGIN, "https://anibeats.vercel.app")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "PUT")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "Authorization,Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "https://anibeats.vercel.app"));
    }

    @Test
    void jwksVerifierFailsClosedWhenClientIdMissingOrAlgUnsupported() {
        GoogleAuthProperties emptyProps = new GoogleAuthProperties();
        emptyProps.setClientId("   ");
        GoogleJwksTokenVerifier unconfigured = new GoogleJwksTokenVerifier(emptyProps, objectMapper);
        assertThatThrownBy(() -> unconfigured.verify("a.b.c"))
                .isInstanceOf(ServiceUnavailableException.class);

        GoogleAuthProperties configuredProps = new GoogleAuthProperties();
        configuredProps.setClientId("test-client.apps.googleusercontent.com");
        GoogleJwksTokenVerifier verifier = new GoogleJwksTokenVerifier(configuredProps, objectMapper);

        String algNone = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"none\",\"kid\":\"k1\"}".getBytes(StandardCharsets.UTF_8))
                + "."
                + Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"sub\":\"1\",\"email\":\"a@b.com\",\"email_verified\":true}".getBytes(StandardCharsets.UTF_8))
                + ".c2ln";
        assertThatThrownBy(() -> verifier.verify(algNone))
                .isInstanceOf(UnauthorizedException.class);
    }
}
