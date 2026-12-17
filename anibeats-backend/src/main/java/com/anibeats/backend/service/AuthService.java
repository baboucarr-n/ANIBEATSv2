package com.anibeats.backend.service;

import com.anibeats.backend.config.JwtProperties;
import com.anibeats.backend.dto.AuthResponse;
import com.anibeats.backend.dto.GoogleLoginRequest;
import com.anibeats.backend.dto.LoginRequest;
import com.anibeats.backend.dto.LogoutRequest;
import com.anibeats.backend.dto.MessageResponse;
import com.anibeats.backend.dto.RefreshRequest;
import com.anibeats.backend.dto.SignupRequest;
import com.anibeats.backend.dto.UserResponse;
import com.anibeats.backend.entity.RefreshToken;
import com.anibeats.backend.entity.Role;
import com.anibeats.backend.entity.User;
import com.anibeats.backend.exception.BadRequestException;
import com.anibeats.backend.exception.ConflictException;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.repository.RefreshTokenRepository;
import com.anibeats.backend.repository.UserRepository;
import com.anibeats.backend.security.GoogleTokenClaims;
import com.anibeats.backend.security.GoogleTokenVerifier;
import com.anibeats.backend.security.JwtService;
import com.anibeats.backend.security.TokenHashService;
import com.anibeats.backend.validation.AvatarValidator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final int BCRYPT_MAX_UTF8_BYTES = 72;
    private static final String TOKEN_TYPE_BEARER = "Bearer";
    private static final String INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";
    private static final String INVALID_REFRESH_TOKEN_MESSAGE = "Invalid or expired refresh token";

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final TokenHashService tokenHashService;
    private final JwtProperties jwtProperties;
    private final GoogleTokenVerifier googleTokenVerifier;
    private final SecureRandom secureRandom = new SecureRandom();
    private final String dummyPasswordHash;

    public AuthService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            TokenHashService tokenHashService,
            JwtProperties jwtProperties,
            GoogleTokenVerifier googleTokenVerifier
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.tokenHashService = tokenHashService;
        this.jwtProperties = jwtProperties;
        this.googleTokenVerifier = googleTokenVerifier;
        // Pre-computed BCrypt hash used on unknown-email logins to reduce timing differences.
        this.dummyPasswordHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    public UserResponse signup(SignupRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String trimmedUsername = request.username().trim();
        String rawPassword = request.password();

        if (rawPassword.getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_UTF8_BYTES) {
            throw new BadRequestException("Password must not exceed 72 UTF-8 bytes");
        }

        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("An account with that email already exists");
        }
        if (userRepository.existsByUsernameIgnoreCase(trimmedUsername)) {
            throw new ConflictException("That username is already taken");
        }

        String passwordHash = passwordEncoder.encode(rawPassword);
        // Always assign Role.USER on self-registration; never accept role from client input.
        User user = new User(trimmedUsername, normalizedEmail, passwordHash, Role.USER, true);

        try {
            User saved = userRepository.saveAndFlush(user);
            return UserResponse.from(saved);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("An account with that email or username already exists");
        }
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String rawPassword = request.password();

        if (rawPassword.getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_UTF8_BYTES) {
            passwordEncoder.matches("invalid-password", dummyPasswordHash);
            throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
        }

        User user = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);
        if (user == null) {
            passwordEncoder.matches(rawPassword, dummyPasswordHash);
            throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
        }

        boolean passwordMatches = passwordEncoder.matches(rawPassword, user.getPasswordHash());
        if (!passwordMatches || !user.isEnabled()) {
            throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
        }

        return issueTokens(user);
    }

    @Transactional
    public AuthResponse loginWithGoogle(GoogleLoginRequest request) {
        GoogleTokenClaims claims = googleTokenVerifier.verify(request.idToken());
        String normalizedEmail = claims.email().trim().toLowerCase(Locale.ROOT);
        String googlePicture = AvatarValidator.sanitizeGooglePictureUrl(claims.picture());

        User user = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);
        if (user != null) {
            if (!user.isEnabled()) {
                throw new UnauthorizedException("This account cannot be used to sign in");
            }
            // Use Google's picture only as a default until the user uploads or removes their own.
            if (!user.isAvatarCustom() && googlePicture != null && !googlePicture.equals(user.getAvatarUrl())) {
                user.setAvatarUrl(googlePicture);
                user = userRepository.saveAndFlush(user);
            }
            return issueTokens(user);
        }

        String username = generateUniqueUsername(claims.name(), normalizedEmail);
        byte[] randomSecret = new byte[32];
        secureRandom.nextBytes(randomSecret);
        // Unreachable random BCrypt hash keeps password_hash non-null without enabling password guessing.
        String unreachablePasswordHash = passwordEncoder.encode(
                Base64.getUrlEncoder().withoutPadding().encodeToString(randomSecret)
        );

        User created = new User(username, normalizedEmail, unreachablePasswordHash, Role.USER, true);
        created.setAvatarUrl(googlePicture);
        created.setAvatarCustom(false);

        try {
            User saved = userRepository.saveAndFlush(created);
            return issueTokens(saved);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("Could not complete Google sign-in. Please try again");
        }
    }

    @Transactional(noRollbackFor = UnauthorizedException.class)
    public AuthResponse refresh(RefreshRequest request) {
        String rawRefreshToken = request.refreshToken().trim();
        String tokenHash = tokenHashService.sha256Hex(rawRefreshToken);

        RefreshToken existing = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new UnauthorizedException(INVALID_REFRESH_TOKEN_MESSAGE));

        if (!tokenHashService.hashesEqual(tokenHash, existing.getTokenHash())) {
            throw new UnauthorizedException(INVALID_REFRESH_TOKEN_MESSAGE);
        }

        if (existing.isRevoked()) {
            // Token replay detected: revoke all active sessions for this user and commit before throwing 401.
            refreshTokenRepository.revokeAllActiveByUserId(existing.getUserId());
            log.warn("Refresh token reuse detected; revoked all active tokens for userId={}", existing.getUserId());
            throw new UnauthorizedException(INVALID_REFRESH_TOKEN_MESSAGE);
        }

        Instant now = Instant.now();
        if (!existing.getExpiresAt().isAfter(now)) {
            refreshTokenRepository.revokeIfActive(existing.getId());
            throw new UnauthorizedException(INVALID_REFRESH_TOKEN_MESSAGE);
        }

        int revokedRows = refreshTokenRepository.revokeIfActive(existing.getId());
        if (revokedRows == 0) {
            // Concurrent reuse race lost: revoke all active sessions for this user.
            refreshTokenRepository.revokeAllActiveByUserId(existing.getUserId());
            log.warn("Concurrent refresh token reuse detected; revoked all active tokens for userId={}", existing.getUserId());
            throw new UnauthorizedException(INVALID_REFRESH_TOKEN_MESSAGE);
        }

        User user = userRepository.findById(existing.getUserId()).orElse(null);
        if (user == null || !user.isEnabled()) {
            refreshTokenRepository.revokeAllActiveByUserId(existing.getUserId());
            throw new UnauthorizedException(INVALID_REFRESH_TOKEN_MESSAGE);
        }

        return issueTokens(user);
    }

    @Transactional
    public MessageResponse logout(LogoutRequest request) {
        String rawRefreshToken = request.refreshToken().trim();
        String tokenHash = tokenHashService.sha256Hex(rawRefreshToken);
        refreshTokenRepository.revokeByTokenHash(tokenHash);
        return new MessageResponse("Logged out successfully");
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(UUID userId) {
        User user = userRepository.findById(userId)
                .filter(User::isEnabled)
                .orElseThrow(() -> new UnauthorizedException("Authentication required"));
        return UserResponse.from(user);
    }

    private AuthResponse issueTokens(User user) {
        String accessToken = jwtService.generateAccessToken(user);
        String rawRefreshToken = tokenHashService.generateOpaqueToken();
        String refreshTokenHash = tokenHashService.sha256Hex(rawRefreshToken);
        Instant refreshExpiresAt = Instant.now().plusSeconds(jwtProperties.getRefreshTokenExpirationSeconds());

        RefreshToken refreshTokenEntity = new RefreshToken(user.getId(), refreshTokenHash, refreshExpiresAt);
        refreshTokenRepository.save(refreshTokenEntity);

        return new AuthResponse(
                accessToken,
                rawRefreshToken,
                TOKEN_TYPE_BEARER,
                jwtService.getAccessTokenExpirationSeconds(),
                UserResponse.from(user)
        );
    }

    private String generateUniqueUsername(String displayName, String normalizedEmail) {
        String base = sanitizeUsernameBase(displayName);
        if (base.length() < 3) {
            int atIndex = normalizedEmail.indexOf('@');
            String localPart = atIndex > 0 ? normalizedEmail.substring(0, atIndex) : normalizedEmail;
            base = sanitizeUsernameBase(localPart);
        }
        if (base.length() >= 3) {
            String direct = base.length() > 32 ? base.substring(0, 32) : base;
            if (!userRepository.existsByUsernameIgnoreCase(direct)) {
                return direct;
            }
        }
        String prefix = base.isEmpty() ? "listener" : (base.length() > 27 ? base.substring(0, 27) : base);
        for (int attempt = 0; attempt < 10; attempt++) {
            int suffix = 1000 + secureRandom.nextInt(9000);
            String candidate = prefix + "_" + suffix;
            if (!userRepository.existsByUsernameIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return "user_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private String sanitizeUsernameBase(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String replaced = raw.trim()
                .replaceAll("[^a-zA-Z0-9_.-]", "_")
                .replaceAll("_+", "_")
                .replaceAll("^[._-]+|[._-]+$", "");
        return replaced.length() > 32 ? replaced.substring(0, 32) : replaced;
    }
}
