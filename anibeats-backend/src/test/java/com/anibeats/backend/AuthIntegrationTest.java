package com.anibeats.backend;

import com.anibeats.backend.entity.RefreshToken;
import com.anibeats.backend.entity.Role;
import com.anibeats.backend.entity.User;
import com.anibeats.backend.repository.RefreshTokenRepository;
import com.anibeats.backend.repository.UserRepository;
import com.anibeats.backend.security.TokenHashService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private TokenHashService tokenHashService;

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    @BeforeEach
    void cleanDatabase() {
        refreshTokenRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void healthEndpointIsPublicAndReturnsUp() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.service").value("anibeats-backend"))
                .andExpect(jsonPath("$.timestamp").isNotEmpty());
    }

    @Test
    void signupNormalizesEmailHashesWithBcrypt12ForcesUserRoleAndOmitsPasswordHash() throws Exception {
        String payload = objectMapper.writeValueAsString(Map.of(
                "email", "Alice.Beats@Example.COM",
                "username", "Alice_01",
                "password", "StrongPass!234",
                "role", "ADMIN",
                "enabled", false
        ));

        MvcResult result = mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNotEmpty())
                .andExpect(jsonPath("$.email").value("alice.beats@example.com"))
                .andExpect(jsonPath("$.username").value("Alice_01"))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.password").doesNotExist())
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain("StrongPass!234");
        assertThat(result.getResponse().getContentAsString()).doesNotContain("passwordHash");

        User saved = userRepository.findByEmailIgnoreCase("alice.beats@example.com").orElseThrow();
        assertThat(saved.getEmail()).isEqualTo("alice.beats@example.com");
        assertThat(saved.getRole()).isEqualTo(Role.USER);
        assertThat(saved.isEnabled()).isTrue();
        assertThat(saved.getPasswordHash()).startsWith("$2a$12$");
    }

    @Test
    void signupRejectsDuplicateEmailAndUsernameCaseInsensitively() throws Exception {
        signupUser("dup@example.com", "DupUser", "StrongPass!234");

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "DUP@EXAMPLE.COM",
                                "username", "OtherUser",
                                "password", "StrongPass!234"
                        ))))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "other@example.com",
                                "username", "dupuser",
                                "password", "StrongPass!234"
                        ))))
                .andExpect(status().isConflict());
    }

    @Test
    void signupValidatesFieldsAndRejectsOver72Utf8BytePasswordWithoutEchoingSecret() throws Exception {
        MvcResult invalidResult = mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "not-an-email",
                                "username", "ab",
                                "password", "short"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.email").isNotEmpty())
                .andExpect(jsonPath("$.fieldErrors.username").isNotEmpty())
                .andExpect(jsonPath("$.fieldErrors.password").isNotEmpty())
                .andReturn();

        assertThat(invalidResult.getResponse().getContentAsString()).doesNotContain("short");

        // 25 four-byte UTF-8 emojis = 50 UTF-16 chars (passes @Size max=72), 100 UTF-8 bytes (exceeds BCrypt limit)
        String longUtf8Password = "\uD83C\uDFB5".repeat(25);
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "utf8@example.com",
                                "username", "utf8user",
                                "password", longUtf8Password
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void loginReturnsTokensAndStoresOnlyRefreshTokenHash() throws Exception {
        signupUser("login@example.com", "LoginUser", "StrongPass!234");

        JsonNode loginJson = loginUser("LOGIN@EXAMPLE.COM", "StrongPass!234");
        String accessToken = loginJson.get("accessToken").asText();
        String refreshToken = loginJson.get("refreshToken").asText();

        assertThat(accessToken).isNotBlank();
        assertThat(refreshToken).isNotBlank();
        assertThat(loginJson.get("tokenType").asText()).isEqualTo("Bearer");
        assertThat(loginJson.get("expiresIn").asLong()).isEqualTo(900L);
        assertThat(loginJson.get("user").get("passwordHash")).isNull();
        assertThat(loginJson.get("user").get("email").asText()).isEqualTo("login@example.com");

        List<RefreshToken> storedTokens = refreshTokenRepository.findAll();
        assertThat(storedTokens).hasSize(1);
        RefreshToken stored = storedTokens.get(0);
        assertThat(stored.getTokenHash()).isNotEqualTo(refreshToken);
        assertThat(stored.getTokenHash()).isEqualTo(tokenHashService.sha256Hex(refreshToken));
        assertThat(stored.isRevoked()).isFalse();
        assertThat(stored.getExpiresAt()).isAfter(Instant.now().plusSeconds(604000));
    }

    @Test
    void loginReturnsIdenticalGenericErrorForWrongPasswordUnknownEmailAndDisabledAccount() throws Exception {
        signupUser("user@example.com", "ValidUser", "StrongPass!234");

        String wrongPasswordBody = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "user@example.com",
                                "password", "WrongPass!999"
                        ))))
                .andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();

        String unknownEmailBody = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "nobody@example.com",
                                "password", "StrongPass!234"
                        ))))
                .andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();

        User user = userRepository.findByEmailIgnoreCase("user@example.com").orElseThrow();
        user.setEnabled(false);
        userRepository.saveAndFlush(user);

        String disabledBody = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "user@example.com",
                                "password", "StrongPass!234"
                        ))))
                .andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();

        String msg1 = objectMapper.readTree(wrongPasswordBody).get("message").asText();
        String msg2 = objectMapper.readTree(unknownEmailBody).get("message").asText();
        String msg3 = objectMapper.readTree(disabledBody).get("message").asText();
        assertThat(msg1).isEqualTo("Invalid email or password");
        assertThat(msg2).isEqualTo(msg1);
        assertThat(msg3).isEqualTo(msg1);
    }

    @Test
    void meReturnsProfileForValidJwtAndRejectsMissingInvalidOrDisabledAccounts() throws Exception {
        signupUser("me@example.com", "MeUser", "StrongPass!234");
        JsonNode loginJson = loginUser("me@example.com", "StrongPass!234");
        String accessToken = loginJson.get("accessToken").asText();
        UUID userId = UUID.fromString(loginJson.get("user").get("id").asText());

        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer invalid.token.value"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(userId.toString()))
                .andExpect(jsonPath("$.username").value("MeUser"))
                .andExpect(jsonPath("$.email").value("me@example.com"))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        // Disabling the user immediately invalidates /api/auth/me even with an unexpired JWT
        User user = userRepository.findById(userId).orElseThrow();
        user.setEnabled(false);
        userRepository.saveAndFlush(user);

        mockMvc.perform(get("/api/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void meRejectsTamperedAlgorithmWrongIssuerWrongTypeMissingExpAndExpiredJwt() throws Exception {
        signupUser("jwt@example.com", "JwtUser", "StrongPass!234");
        User user = userRepository.findByEmailIgnoreCase("jwt@example.com").orElseThrow();
        byte[] keyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
        SecretKey hs256Key = new SecretKeySpec(keyBytes, "HmacSHA256");
        SecretKey hs384Key = new SecretKeySpec(keyBytes, "HmacSHA384");
        Instant now = Instant.now();

        // alg: none unsigned JWT
        String noneHeader = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"none\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        String nonePayload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(("{\"sub\":\"" + user.getId() + "\",\"iss\":\"anibeats-backend\",\"token_type\":\"access\",\"role\":\"ADMIN\",\"username\":\"JwtUser\",\"exp\":" + now.plusSeconds(900).getEpochSecond() + "}").getBytes(StandardCharsets.UTF_8));
        String algNoneToken = noneHeader + "." + nonePayload + ".";

        // HS384 instead of pinned HS256
        String hs384Token = Jwts.builder()
                .subject(user.getId().toString())
                .issuer("anibeats-backend")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(900)))
                .claim("token_type", "access")
                .claim("role", "USER")
                .claim("username", "JwtUser")
                .signWith(hs384Key, Jwts.SIG.HS384)
                .compact();

        // Wrong issuer
        String wrongIssuerToken = Jwts.builder()
                .subject(user.getId().toString())
                .issuer("other-service")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(900)))
                .claim("token_type", "access")
                .claim("role", "USER")
                .claim("username", "JwtUser")
                .signWith(hs256Key, Jwts.SIG.HS256)
                .compact();

        // Wrong token_type
        String wrongTypeToken = Jwts.builder()
                .subject(user.getId().toString())
                .issuer("anibeats-backend")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(900)))
                .claim("token_type", "refresh")
                .claim("role", "USER")
                .claim("username", "JwtUser")
                .signWith(hs256Key, Jwts.SIG.HS256)
                .compact();

        // Missing exp claim
        String missingExpToken = Jwts.builder()
                .subject(user.getId().toString())
                .issuer("anibeats-backend")
                .issuedAt(Date.from(now))
                .claim("token_type", "access")
                .claim("role", "USER")
                .claim("username", "JwtUser")
                .signWith(hs256Key, Jwts.SIG.HS256)
                .compact();

        // Expired token (past 30s clock skew)
        String expiredToken = Jwts.builder()
                .subject(user.getId().toString())
                .issuer("anibeats-backend")
                .issuedAt(Date.from(now.minusSeconds(1000)))
                .expiration(Date.from(now.minusSeconds(120)))
                .claim("token_type", "access")
                .claim("role", "USER")
                .claim("username", "JwtUser")
                .signWith(hs256Key, Jwts.SIG.HS256)
                .compact();

        for (String badToken : List.of(algNoneToken, hs384Token, wrongIssuerToken, wrongTypeToken, missingExpToken, expiredToken)) {
            mockMvc.perform(get("/api/auth/me")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + badToken))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Test
    void refreshRotatesTokenAndReusingRevokedTokenRevokesAllUserSessions() throws Exception {
        signupUser("rotate@example.com", "RotateUser", "StrongPass!234");
        JsonNode loginJson = loginUser("rotate@example.com", "StrongPass!234");
        String firstRefresh = loginJson.get("refreshToken").asText();

        // First rotation succeeds and returns a new refresh token
        MvcResult rotateResult = mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", firstRefresh))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(900))
                .andReturn();

        String secondRefresh = objectMapper.readTree(rotateResult.getResponse().getContentAsString())
                .get("refreshToken").asText();
        assertThat(secondRefresh).isNotEqualTo(firstRefresh);

        RefreshToken firstEntity = refreshTokenRepository.findByTokenHash(tokenHashService.sha256Hex(firstRefresh)).orElseThrow();
        assertThat(firstEntity.isRevoked()).isTrue();

        // Replaying the already-revoked first refresh token must fail with 401 AND revoke the second token
        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", firstRefresh))))
                .andExpect(status().isUnauthorized());

        RefreshToken secondEntity = refreshTokenRepository.findByTokenHash(tokenHashService.sha256Hex(secondRefresh)).orElseThrow();
        assertThat(secondEntity.isRevoked()).isTrue();

        // The second (previously active) refresh token must now be rejected too
        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", secondRefresh))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logoutRevokesRefreshTokenWithoutLeakingExistence() throws Exception {
        signupUser("logout@example.com", "LogoutUser", "StrongPass!234");
        JsonNode loginJson = loginUser("logout@example.com", "StrongPass!234");
        String refreshToken = loginJson.get("refreshToken").asText();

        mockMvc.perform(post("/api/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", refreshToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Logged out successfully"));

        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", refreshToken))))
                .andExpect(status().isUnauthorized());

        // Unknown token returns the exact same 200 response
        mockMvc.perform(post("/api/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", "nonexistent-token-value"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Logged out successfully"));
    }

    @Test
    void corsAllowsOnlyAnibeatsVercelOrigin() throws Exception {
        mockMvc.perform(options("/api/auth/login")
                        .header(HttpHeaders.ORIGIN, "https://anibeats.vercel.app")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "Content-Type,Authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "https://anibeats.vercel.app"))
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS));

        mockMvc.perform(options("/api/auth/login")
                        .header(HttpHeaders.ORIGIN, "https://evil.example.com")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    private void signupUser(String email, String username, String password) throws Exception {
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "username", username,
                                "password", password
                        ))))
                .andExpect(status().isCreated());
    }

    private JsonNode loginUser(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }
}
