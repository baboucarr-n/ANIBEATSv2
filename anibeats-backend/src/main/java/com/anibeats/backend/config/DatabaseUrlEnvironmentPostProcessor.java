package com.anibeats.backend.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import org.springframework.web.util.UriUtils;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Normalizes standard PostgreSQL connection URIs (postgres:// or postgresql://, as provided by
 * Supabase and Render) into Spring JDBC properties without logging any credentials.
 * If DATABASE_URL is already a jdbc: URL, it is left untouched.
 */
public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor {

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        String rawUrl = environment.getProperty("DATABASE_URL");
        if (rawUrl == null) {
            return;
        }
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty() || trimmed.regionMatches(true, 0, "jdbc:", 0, 5)) {
            return;
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("postgres://") && !lower.startsWith("postgresql://")) {
            return;
        }

        final URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException ex) {
            // Never propagate ex.getMessage(), which embeds the raw URI including password.
            throw new IllegalStateException(
                    "DATABASE_URL is malformed; verify the format and ensure special characters in the password are URL-encoded");
        }

        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new IllegalStateException("DATABASE_URL is missing a valid PostgreSQL host");
        }
        int port = uri.getPort();
        String path = uri.getRawPath();
        if (path == null || path.isBlank() || "/".equals(path)) {
            throw new IllegalStateException("DATABASE_URL is missing a database name");
        }

        StringBuilder jdbcUrl = new StringBuilder("jdbc:postgresql://").append(host);
        if (port > 0) {
            jdbcUrl.append(':').append(port);
        }
        jdbcUrl.append(path);

        String rawQuery = uri.getRawQuery();
        boolean isLocal = "localhost".equalsIgnoreCase(host)
                || "127.0.0.1".equals(host)
                || "::1".equals(host)
                || "[::1]".equals(host);
        boolean hasSslMode = rawQuery != null && rawQuery.toLowerCase(Locale.ROOT).contains("sslmode=");
        if (rawQuery != null && !rawQuery.isBlank()) {
            jdbcUrl.append('?').append(rawQuery);
            if (!isLocal && !hasSslMode) {
                jdbcUrl.append("&sslmode=require");
            }
        } else if (!isLocal) {
            jdbcUrl.append("?sslmode=require");
        }

        Map<String, Object> overrides = new HashMap<>();
        overrides.put("spring.datasource.url", jdbcUrl.toString());

        String rawUserInfo = uri.getRawUserInfo();
        if (rawUserInfo != null && !rawUserInfo.isEmpty()) {
            try {
                int colonIndex = rawUserInfo.indexOf(':');
                if (colonIndex >= 0) {
                    String username = UriUtils.decode(rawUserInfo.substring(0, colonIndex), StandardCharsets.UTF_8);
                    String password = UriUtils.decode(rawUserInfo.substring(colonIndex + 1), StandardCharsets.UTF_8);
                    overrides.put("spring.datasource.username", username);
                    overrides.put("spring.datasource.password", password);
                } else {
                    String username = UriUtils.decode(rawUserInfo, StandardCharsets.UTF_8);
                    overrides.put("spring.datasource.username", username);
                }
            } catch (IllegalArgumentException ex) {
                throw new IllegalStateException(
                        "DATABASE_URL contains invalid percent-encoding in credentials; verify password encoding");
            }
        }

        environment.getPropertySources().addFirst(new MapPropertySource("normalizedDatabaseUrl", overrides));
    }
}
