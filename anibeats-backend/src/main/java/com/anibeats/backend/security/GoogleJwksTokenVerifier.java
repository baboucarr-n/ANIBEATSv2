package com.anibeats.backend.security;

import com.anibeats.backend.config.GoogleAuthProperties;
import com.anibeats.backend.exception.ServiceUnavailableException;
import com.anibeats.backend.exception.UnauthorizedException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.RSAPublicKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Cryptographically verifies Google ID tokens (RS256) against Google's official JWKS endpoint,
 * enforcing issuer, audience (GOOGLE_CLIENT_ID), expiration, and verified email claims.
 */
@Service
public class GoogleJwksTokenVerifier implements GoogleTokenVerifier {

    private static final Logger log = LoggerFactory.getLogger(GoogleJwksTokenVerifier.class);

    private static final URI GOOGLE_JWKS_URI = URI.create("https://www.googleapis.com/oauth2/v3/certs");
    private static final Set<String> VALID_ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");
    private static final String EXPECTED_ALG = "RS256";
    private static final String INVALID_TOKEN_MESSAGE = "Invalid or expired Google ID token";

    private static final Duration HTTP_TIMEOUT = Duration.ofSeconds(5);
    private static final int MAX_JWKS_BYTES = 262_144;
    private static final int MAX_TOKEN_LENGTH = 16_384;
    private static final long CLOCK_SKEW_SECONDS = 60L;
    private static final long MAX_FUTURE_IAT_SECONDS = 300L;
    private static final long MIN_CACHE_SECONDS = 300L;
    private static final long DEFAULT_CACHE_SECONDS = 1800L;
    private static final long MAX_CACHE_SECONDS = 3600L;
    private static final long MIN_FORCED_REFRESH_INTERVAL_SECONDS = 30L;
    private static final Pattern MAX_AGE_PATTERN = Pattern.compile("max-age\\s*=\\s*(\\d+)", Pattern.CASE_INSENSITIVE);

    private final GoogleAuthProperties googleAuthProperties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    private final Object cacheLock = new Object();
    private volatile Map<String, PublicKey> cachedKeys = Collections.emptyMap();
    private volatile Instant cacheExpiresAt = Instant.EPOCH;
    private volatile Instant lastFetchAttemptAt = Instant.EPOCH;

    public GoogleJwksTokenVerifier(GoogleAuthProperties googleAuthProperties, ObjectMapper objectMapper) {
        this.googleAuthProperties = googleAuthProperties;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(HTTP_TIMEOUT)
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
    }

    @Override
    public GoogleTokenClaims verify(String idToken) {
        String expectedClientId = googleAuthProperties.getClientId();
        if (expectedClientId == null || expectedClientId.isBlank()) {
            log.warn("Google login rejected because GOOGLE_CLIENT_ID is not configured");
            throw new ServiceUnavailableException("Google sign-in is not configured on the server");
        }

        if (idToken == null || idToken.isBlank() || idToken.length() > MAX_TOKEN_LENGTH) {
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }

        String trimmed = idToken.trim();
        for (int i = 0; i < trimmed.length(); i++) {
            char c = trimmed.charAt(i);
            if (Character.isWhitespace(c) || Character.isISOControl(c)) {
                throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
            }
        }

        String[] parts = trimmed.split("\\.", -1);
        if (parts.length != 3 || parts[0].isEmpty() || parts[1].isEmpty() || parts[2].isEmpty()) {
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }

        JsonNode header = decodeJsonSegment(parts[0]);
        JsonNode payload = decodeJsonSegment(parts[1]);
        byte[] signatureBytes = decodeBase64Url(parts[2]);

        String alg = header.path("alg").asText("");
        if (!EXPECTED_ALG.equals(alg)) {
            log.debug("Google ID token rejected: unsupported algorithm");
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }

        String kid = header.path("kid").asText("");
        if (kid.isBlank() || kid.length() > 256) {
            log.debug("Google ID token rejected: missing kid header");
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }

        PublicKey publicKey = resolvePublicKey(kid);
        if (publicKey == null) {
            log.warn("Google ID token rejected: signing key not found in Google JWKS");
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }

        byte[] signingInput = (parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII);
        if (!verifyRs256Signature(signingInput, signatureBytes, publicKey)) {
            log.warn("Google ID token rejected: signature verification failed");
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }

        return validateClaims(payload, expectedClientId);
    }

    private GoogleTokenClaims validateClaims(JsonNode payload, String expectedClientId) {
        if (payload == null || !payload.isObject()) {
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }

        String issuer = payload.path("iss").asText("");
        if (!VALID_ISSUERS.contains(issuer)) {
            log.warn("Google ID token rejected: unexpected issuer");
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }

        if (!matchesAudience(payload.get("aud"), payload.get("azp"), expectedClientId)) {
            log.warn("Google ID token rejected: audience does not match configured GOOGLE_CLIENT_ID");
            throw new UnauthorizedException("Google ID token audience mismatch");
        }

        JsonNode expNode = payload.get("exp");
        if (expNode == null || !expNode.isNumber()) {
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }
        long nowEpoch = Instant.now().getEpochSecond();
        if (expNode.asLong() <= nowEpoch - CLOCK_SKEW_SECONDS) {
            log.debug("Google ID token rejected: token expired");
            throw new UnauthorizedException("Google ID token has expired");
        }

        JsonNode iatNode = payload.get("iat");
        if (iatNode != null && iatNode.isNumber() && iatNode.asLong() > nowEpoch + MAX_FUTURE_IAT_SECONDS) {
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }

        String subject = payload.path("sub").asText("").trim();
        String email = payload.path("email").asText("").trim();
        JsonNode emailVerifiedNode = payload.get("email_verified");
        boolean emailVerified = emailVerifiedNode != null && emailVerifiedNode.isBoolean() && emailVerifiedNode.asBoolean();

        if (subject.isEmpty() || email.isEmpty() || email.length() > 255) {
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }
        if (!emailVerified) {
            log.warn("Google ID token rejected: email is not verified");
            throw new UnauthorizedException("Google account email must be verified");
        }

        String name = payload.path("name").isTextual() ? payload.get("name").asText("").trim() : null;
        if (name != null && name.isEmpty()) {
            name = null;
        }
        String picture = payload.path("picture").isTextual() ? payload.get("picture").asText("").trim() : null;
        if (picture != null && picture.isEmpty()) {
            picture = null;
        }

        return new GoogleTokenClaims(subject, email, true, name, picture);
    }

    private boolean matchesAudience(JsonNode audNode, JsonNode azpNode, String expectedClientId) {
        if (audNode == null) {
            return false;
        }
        if (audNode.isTextual()) {
            return expectedClientId.equals(audNode.asText());
        }
        if (audNode.isArray() && !audNode.isEmpty()) {
            boolean found = false;
            for (JsonNode entry : audNode) {
                if (entry.isTextual() && expectedClientId.equals(entry.asText())) {
                    found = true;
                    break;
                }
            }
            if (!found) {
                return false;
            }
            if (audNode.size() > 1) {
                return azpNode != null && azpNode.isTextual() && expectedClientId.equals(azpNode.asText());
            }
            return true;
        }
        return false;
    }

    private PublicKey resolvePublicKey(String kid) {
        Instant now = Instant.now();
        Map<String, PublicKey> keys = this.cachedKeys;
        if (now.isBefore(this.cacheExpiresAt)) {
            PublicKey existing = keys.get(kid);
            if (existing != null) {
                return existing;
            }
        }

        synchronized (cacheLock) {
            now = Instant.now();
            PublicKey existing = this.cachedKeys.get(kid);
            if (existing != null && now.isBefore(this.cacheExpiresAt)) {
                return existing;
            }

            boolean cacheExpired = !now.isBefore(this.cacheExpiresAt);
            boolean canForceRefresh = !now.isBefore(this.lastFetchAttemptAt.plusSeconds(MIN_FORCED_REFRESH_INTERVAL_SECONDS));
            if (cacheExpired || canForceRefresh) {
                refreshJwksLocked(now);
            }
            return this.cachedKeys.get(kid);
        }
    }

    private void refreshJwksLocked(Instant now) {
        this.lastFetchAttemptAt = now;
        HttpRequest request = HttpRequest.newBuilder(GOOGLE_JWKS_URI)
                .timeout(HTTP_TIMEOUT)
                .header("Accept", "application/json")
                .GET()
                .build();

        try {
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() != 200) {
                log.error("Failed to fetch Google JWKS (HTTP {})", response.statusCode());
                if (this.cachedKeys.isEmpty()) {
                    throw new ServiceUnavailableException("Unable to reach Google sign-in service");
                }
                return;
            }
            byte[] body = response.body();
            if (body == null || body.length == 0 || body.length > MAX_JWKS_BYTES) {
                log.error("Google JWKS response had unexpected size");
                if (this.cachedKeys.isEmpty()) {
                    throw new ServiceUnavailableException("Unable to verify Google sign-in right now");
                }
                return;
            }

            Map<String, PublicKey> parsed = parseJwks(body);
            if (parsed.isEmpty()) {
                log.error("Google JWKS response contained no usable RSA keys");
                if (this.cachedKeys.isEmpty()) {
                    throw new ServiceUnavailableException("Unable to verify Google sign-in right now");
                }
                return;
            }

            long ttlSeconds = parseCacheMaxAge(response.headers().firstValue("Cache-Control").orElse(null));
            this.cachedKeys = Collections.unmodifiableMap(parsed);
            this.cacheExpiresAt = now.plusSeconds(ttlSeconds);
        } catch (ServiceUnavailableException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.error("Interrupted while fetching Google JWKS");
            if (this.cachedKeys.isEmpty()) {
                throw new ServiceUnavailableException("Unable to verify Google sign-in right now");
            }
        } catch (IOException | GeneralSecurityException | IllegalArgumentException ex) {
            log.error("Error loading Google JWKS ({})", ex.getClass().getSimpleName());
            if (this.cachedKeys.isEmpty()) {
                throw new ServiceUnavailableException("Unable to reach Google sign-in service");
            }
        }
    }

    private Map<String, PublicKey> parseJwks(byte[] body) throws IOException, GeneralSecurityException {
        JsonNode root = objectMapper.readTree(body);
        JsonNode keysNode = root != null ? root.get("keys") : null;
        if (keysNode == null || !keysNode.isArray()) {
            return Collections.emptyMap();
        }

        KeyFactory rsaFactory = KeyFactory.getInstance("RSA");
        Map<String, PublicKey> result = new HashMap<>();

        for (JsonNode jwk : keysNode) {
            String kty = jwk.path("kty").asText("");
            String use = jwk.path("use").asText("sig");
            String alg = jwk.path("alg").asText(EXPECTED_ALG);
            String kid = jwk.path("kid").asText("");
            String n = jwk.path("n").asText("");
            String e = jwk.path("e").asText("");

            if (!"RSA".equals(kty) || (!"sig".equals(use) && !use.isEmpty()) || (!EXPECTED_ALG.equals(alg) && !alg.isEmpty())) {
                continue;
            }
            if (kid.isBlank() || n.isBlank() || e.isBlank()) {
                continue;
            }
            try {
                BigInteger modulus = new BigInteger(1, Base64.getUrlDecoder().decode(n));
                BigInteger exponent = new BigInteger(1, Base64.getUrlDecoder().decode(e));
                if (modulus.bitLength() < 2048 || exponent.signum() <= 0) {
                    continue;
                }
                PublicKey key = rsaFactory.generatePublic(new RSAPublicKeySpec(modulus, exponent));
                result.put(kid, key);
            } catch (IllegalArgumentException | GeneralSecurityException ignored) {
                // Skip malformed individual JWK entry while retaining valid keys.
            }
        }
        return result;
    }

    private long parseCacheMaxAge(String cacheControl) {
        if (cacheControl == null || cacheControl.isBlank()) {
            return DEFAULT_CACHE_SECONDS;
        }
        Matcher matcher = MAX_AGE_PATTERN.matcher(cacheControl);
        if (!matcher.find()) {
            return DEFAULT_CACHE_SECONDS;
        }
        try {
            long parsed = Long.parseLong(matcher.group(1));
            return Math.max(MIN_CACHE_SECONDS, Math.min(MAX_CACHE_SECONDS, parsed));
        } catch (NumberFormatException ex) {
            return DEFAULT_CACHE_SECONDS;
        }
    }

    private boolean verifyRs256Signature(byte[] signingInput, byte[] signatureBytes, PublicKey publicKey) {
        try {
            Signature signature = Signature.getInstance("SHA256withRSA");
            signature.initVerify(publicKey);
            signature.update(signingInput);
            return signature.verify(signatureBytes);
        } catch (GeneralSecurityException ex) {
            return false;
        }
    }

    private JsonNode decodeJsonSegment(String segment) {
        byte[] decoded = decodeBase64Url(segment);
        try {
            return objectMapper.readTree(decoded);
        } catch (IOException ex) {
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }
    }

    private byte[] decodeBase64Url(String segment) {
        try {
            return Base64.getUrlDecoder().decode(segment);
        } catch (IllegalArgumentException ex) {
            throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
        }
    }
}
