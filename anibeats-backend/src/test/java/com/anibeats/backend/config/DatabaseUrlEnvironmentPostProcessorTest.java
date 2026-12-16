package com.anibeats.backend.config;

import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DatabaseUrlEnvironmentPostProcessorTest {

    private final DatabaseUrlEnvironmentPostProcessor processor = new DatabaseUrlEnvironmentPostProcessor();
    private final SpringApplication app = new SpringApplication();

    @Test
    void convertsSupabasePostgresqlUriAndAppendsSslModeRequire() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "postgresql://postgres.proj:p%40ss+word%231@aws-0-us-east-1.pooler.supabase.com:5432/postgres");

        processor.postProcessEnvironment(env, app);

        assertThat(env.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://aws-0-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require");
        assertThat(env.getProperty("spring.datasource.username")).isEqualTo("postgres.proj");
        assertThat(env.getProperty("spring.datasource.password")).isEqualTo("p@ss+word#1");
    }

    @Test
    void doesNotForceSslModeForLocalhost() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "postgres://postgres:secret@localhost:5432/anibeats");

        processor.postProcessEnvironment(env, app);

        assertThat(env.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://localhost:5432/anibeats");
        assertThat(env.getProperty("spring.datasource.username")).isEqualTo("postgres");
        assertThat(env.getProperty("spring.datasource.password")).isEqualTo("secret");
    }

    @Test
    void leavesJdbcUrlUntouched() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "jdbc:postgresql://localhost:5432/anibeats");

        processor.postProcessEnvironment(env, app);

        assertThat(env.containsProperty("spring.datasource.url")).isFalse();
    }

    @Test
    void rejectsMalformedUriWithoutLeakingPassword() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "postgresql://user:SuperSecretPassword123@bad host:5432/postgres");

        assertThatThrownBy(() -> processor.postProcessEnvironment(env, app))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("DATABASE_URL is malformed")
                .hasMessageNotContaining("SuperSecretPassword123");
    }

    @Test
    void validatesJwtAndCorsPropertiesStrictly() {
        JwtProperties jwt = new JwtProperties();
        jwt.setSecret("too-short");
        assertThatThrownBy(jwt::validate).isInstanceOf(IllegalStateException.class);

        CorsProperties corsWildcard = new CorsProperties();
        corsWildcard.setAllowedOrigin("*");
        assertThatThrownBy(corsWildcard::validate).isInstanceOf(IllegalStateException.class);

        CorsProperties corsWithPath = new CorsProperties();
        corsWithPath.setAllowedOrigin("https://anibeats.vercel.app/app");
        assertThatThrownBy(corsWithPath::validate).isInstanceOf(IllegalStateException.class);

        CorsProperties corsValid = new CorsProperties();
        corsValid.setAllowedOrigin("https://anibeats.vercel.app");
        corsValid.validate();
        assertThat(corsValid.getAllowedOrigin()).isEqualTo("https://anibeats.vercel.app");
    }
}
