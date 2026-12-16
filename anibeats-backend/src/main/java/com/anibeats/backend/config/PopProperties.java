package com.anibeats.backend.config;

import jakarta.annotation.PostConstruct;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "app.pops")
public class PopProperties {

    private int rateLimitPerMinute = 10;
    private int attemptRateLimitPerMinute = 30;
    private long duplicateWindowMinutes = 60L;

    @PostConstruct
    void validate() {
        if (rateLimitPerMinute <= 0) {
            throw new IllegalStateException("app.pops.rate-limit-per-minute must be positive");
        }
        if (attemptRateLimitPerMinute < rateLimitPerMinute) {
            throw new IllegalStateException("app.pops.attempt-rate-limit-per-minute must be >= app.pops.rate-limit-per-minute");
        }
        if (duplicateWindowMinutes <= 0) {
            throw new IllegalStateException("app.pops.duplicate-window-minutes must be positive");
        }
    }

    public int getRateLimitPerMinute() {
        return rateLimitPerMinute;
    }

    public void setRateLimitPerMinute(int rateLimitPerMinute) {
        this.rateLimitPerMinute = rateLimitPerMinute;
    }

    public int getAttemptRateLimitPerMinute() {
        return attemptRateLimitPerMinute;
    }

    public void setAttemptRateLimitPerMinute(int attemptRateLimitPerMinute) {
        this.attemptRateLimitPerMinute = attemptRateLimitPerMinute;
    }

    public long getDuplicateWindowMinutes() {
        return duplicateWindowMinutes;
    }

    public void setDuplicateWindowMinutes(long duplicateWindowMinutes) {
        this.duplicateWindowMinutes = duplicateWindowMinutes;
    }
}
