package com.anibeats.backend.config;

import jakarta.annotation.PostConstruct;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.net.URI;

@Component
@ConfigurationProperties(prefix = "app.cors")
public class CorsProperties {

    private String allowedOrigin = "https://anibeats.vercel.app";

    @PostConstruct
    void validate() {
        if (allowedOrigin == null || allowedOrigin.isBlank()) {
            throw new IllegalStateException("app.cors.allowed-origin must be configured");
        }
        String trimmed = allowedOrigin.trim();
        if (trimmed.contains("*")) {
            throw new IllegalStateException("Wildcard CORS origins are strictly forbidden");
        }
        URI uri = URI.create(trimmed);
        String scheme = uri.getScheme();
        if ((!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme))
                || uri.getHost() == null || uri.getHost().isBlank()) {
            throw new IllegalStateException("app.cors.allowed-origin must be a valid origin (e.g. https://anibeats.vercel.app)");
        }
        if (trimmed.endsWith("/")) {
            throw new IllegalStateException("app.cors.allowed-origin must not end with a trailing slash");
        }
        if (uri.getRawUserInfo() != null
                || (uri.getRawPath() != null && !uri.getRawPath().isEmpty())
                || uri.getRawQuery() != null
                || uri.getRawFragment() != null) {
            throw new IllegalStateException("app.cors.allowed-origin must not include credentials, path, query, or fragment");
        }
        this.allowedOrigin = trimmed;
    }

    public String getAllowedOrigin() {
        return allowedOrigin;
    }

    public void setAllowedOrigin(String allowedOrigin) {
        this.allowedOrigin = allowedOrigin;
    }
}
