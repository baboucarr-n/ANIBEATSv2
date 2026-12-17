package com.anibeats.backend.config;

import jakarta.annotation.PostConstruct;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "app.google")
public class GoogleAuthProperties {

    private String clientId = "";

    @PostConstruct
    void normalize() {
        this.clientId = clientId == null ? "" : clientId.trim();
    }

    public String getClientId() {
        return clientId;
    }

    public void setClientId(String clientId) {
        this.clientId = clientId == null ? "" : clientId.trim();
    }

    public boolean isConfigured() {
        return clientId != null && !clientId.isBlank();
    }

    @Override
    public String toString() {
        return "GoogleAuthProperties{configured=" + isConfigured() + "}";
    }
}
