package com.techbridge.itops.security;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Objects;

/**
 * Pure Core Java configuration loader.
 * Enforces strict environment variable isolation — never stores or logs plaintext secrets.
 */
public final class DbConfig {
    private final String jdbcUrl;
    private final String dbUser;
    private final char[] dbPassword;
    private final byte[] tokenSigningKey;

    private DbConfig(String jdbcUrl, String dbUser, char[] dbPassword, byte[] tokenSigningKey) {
        this.jdbcUrl = jdbcUrl;
        this.dbUser = dbUser;
        this.dbPassword = dbPassword;
        this.tokenSigningKey = tokenSigningKey;
    }

    public static DbConfig fromEnvironment() {
        String url = requireEnv("ITOPS_DB_URL", "jdbc:mysql://localhost:3306/asset_ticket_management?useSSL=true&requireSSL=true");
        String user = requireEnv("ITOPS_DB_USER", "itops_app");
        String rawPass = System.getenv("ITOPS_DB_PASSWORD");
        if (rawPass == null || rawPass.isBlank()) {
            throw new IllegalStateException("Missing required environment variable: ITOPS_DB_PASSWORD");
        }

        String rawSecret = System.getenv("ITOPS_SESSION_SECRET");
        byte[] signingKey;
        if (rawSecret != null && rawSecret.length() >= 32) {
            signingKey = rawSecret.getBytes(StandardCharsets.UTF_8);
        } else {
            // Ephemeral high-entropy signing key in memory when env secret is omitted
            signingKey = new byte[32];
            new SecureRandom().nextBytes(signingKey);
        }

        return new DbConfig(url, user, rawPass.toCharArray(), signingKey);
    }

    private static String requireEnv(String key, String defaultValue) {
        String val = System.getenv(key);
        return (val == null || val.isBlank()) ? Objects.requireNonNull(defaultValue) : val.trim();
    }

    public String getJdbcUrl() {
        return jdbcUrl;
    }

    public String getDbUser() {
        return dbUser;
    }

    public String getDbPasswordUnsafe() {
        return new String(dbPassword);
    }

    public byte[] getTokenSigningKeyCopy() {
        return tokenSigningKey.clone();
    }
}
