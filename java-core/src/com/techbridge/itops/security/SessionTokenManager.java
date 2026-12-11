package com.techbridge.itops.security;

import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Pure Core Java HMAC-SHA256 stateless Bearer token issuer and verifier.
 * Enforces expiration and RBAC role claims without external JWT dependencies.
 */
public final class SessionTokenManager {
    private static final String HMAC_ALG = "HmacSHA256";
    private static final long TTL_SECONDS = 8 * 3600L;
    private final byte[] secretKey;

    public SessionTokenManager(byte[] secretKey) {
        this.secretKey = secretKey.clone();
    }

    public String issueToken(String username, Role role) {
        long expiresAt = Instant.now().getEpochSecond() + TTL_SECONDS;
        String payload = username + "|" + role.name() + "|" + expiresAt;
        String encodedPayload = Base64.getUrlEncoder().withoutPadding()
            .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        String signature = sign(encodedPayload);
        return encodedPayload + "." + signature;
    }

    public Optional<SessionPrincipal> verifyToken(String bearerToken) {
        if (bearerToken == null || !bearerToken.contains(".")) {
            return Optional.empty();
        }
        String[] parts = bearerToken.split("\\.", 2);
        if (parts.length != 2) {
            return Optional.empty();
        }

        String expectedSig = sign(parts[0]);
        if (!MessageDigest.isEqual(
                expectedSig.getBytes(StandardCharsets.UTF_8),
                parts[1].getBytes(StandardCharsets.UTF_8))) {
            return Optional.empty();
        }

        try {
            String payload = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
            String[] fields = payload.split("\\|", 3);
            if (fields.length != 3) {
                return Optional.empty();
            }
            long expiresAt = Long.parseLong(fields[2]);
            if (Instant.now().getEpochSecond() > expiresAt) {
                return Optional.empty();
            }
            return Optional.of(new SessionPrincipal(fields[0], Role.valueOf(fields[1])));
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    private String sign(String data) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALG);
            mac.init(new SecretKeySpec(secretKey, HMAC_ALG));
            byte[] digest = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException("HMAC token signing error.", e);
        }
    }

    public enum Role {
        ADMIN, TECHNICIAN, EMPLOYEE
    }

    public record SessionPrincipal(String username, Role role) {}
}
