package com.anibeats.backend.security;

import com.anibeats.backend.config.JwtProperties;
import com.anibeats.backend.entity.Role;
import com.anibeats.backend.entity.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {

    private static final String EXPECTED_ALGORITHM = "HS256";
    private static final String CLAIM_TOKEN_TYPE = "token_type";
    private static final String TOKEN_TYPE_ACCESS = "access";
    private static final String CLAIM_ROLE = "role";
    private static final String CLAIM_USERNAME = "username";
    private static final int MAX_TOKEN_LENGTH = 4096;
    private static final long CLOCK_SKEW_SECONDS = 30L;

    private final JwtProperties jwtProperties;
    private final SecretKey signingKey;
    private final JwtParser jwtParser;

    public JwtService(JwtProperties jwtProperties) {
        this.jwtProperties = jwtProperties;
        byte[] secretBytes = jwtProperties.getSecret().getBytes(StandardCharsets.UTF_8);
        this.signingKey = new SecretKeySpec(secretBytes, "HmacSHA256");
        this.jwtParser = Jwts.parser()
                .verifyWith(this.signingKey)
                .requireIssuer(jwtProperties.getIssuer())
                .require(CLAIM_TOKEN_TYPE, TOKEN_TYPE_ACCESS)
                .clockSkewSeconds(CLOCK_SKEW_SECONDS)
                .build();
    }

    public String generateAccessToken(User user) {
        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(jwtProperties.getAccessTokenExpirationSeconds());

        return Jwts.builder()
                .id(UUID.randomUUID().toString())
                .subject(user.getId().toString())
                .issuer(jwtProperties.getIssuer())
                .issuedAt(Date.from(now))
                .notBefore(Date.from(now))
                .expiration(Date.from(expiresAt))
                .claim(CLAIM_TOKEN_TYPE, TOKEN_TYPE_ACCESS)
                .claim(CLAIM_ROLE, user.getRole().name())
                .claim(CLAIM_USERNAME, user.getUsername())
                .signWith(signingKey, Jwts.SIG.HS256)
                .compact();
    }

    public AuthenticatedUser parseAndValidateAccessToken(String token) {
        if (token == null || token.isBlank() || token.length() > MAX_TOKEN_LENGTH) {
            throw new JwtException("Invalid access token");
        }

        Jws<Claims> jws = jwtParser.parseSignedClaims(token);
        String algorithm = jws.getHeader().getAlgorithm();
        if (!EXPECTED_ALGORITHM.equals(algorithm)) {
            throw new JwtException("Unsupported JWT algorithm");
        }

        Claims claims = jws.getPayload();
        if (claims.getExpiration() == null || claims.getSubject() == null) {
            throw new JwtException("Missing required JWT claims");
        }

        String roleValue = claims.get(CLAIM_ROLE, String.class);
        String username = claims.get(CLAIM_USERNAME, String.class);
        if (roleValue == null || roleValue.isBlank() || username == null || username.isBlank()) {
            throw new JwtException("Missing required JWT identity claims");
        }

        UUID userId = UUID.fromString(claims.getSubject());
        Role role = Role.valueOf(roleValue);
        return new AuthenticatedUser(userId, username, role);
    }

    public long getAccessTokenExpirationSeconds() {
        return jwtProperties.getAccessTokenExpirationSeconds();
    }
}
