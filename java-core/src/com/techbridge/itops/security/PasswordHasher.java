package com.techbridge.itops.security;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.security.spec.InvalidKeySpecException;
import java.util.HexFormat;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/**
 * Pure Core Java cryptographic password hashing using PBKDF2WithHmacSHA256
 * and constant-time comparison to prevent timing side-channel leaks.
 */
public final class PasswordHasher {
    private static final String ALGORITHM = "PBKDF2WithHmacSHA256";
    private static final int ITERATIONS = 120_000;
    private static final int KEY_LENGTH_BITS = 256;
    private static final int SALT_BYTES = 16;
    private static final SecureRandom RANDOM = new SecureRandom();

    private PasswordHasher() {}

    public static HashedCredential hashPassword(char[] password) {
        if (password == null || password.length < 8) {
            throw new IllegalArgumentException("Password must be at least 8 characters long.");
        }
        byte[] salt = new byte[SALT_BYTES];
        RANDOM.nextBytes(salt);
        byte[] derived = pbkdf2(password, salt);
        HexFormat hex = HexFormat.of();
        return new HashedCredential(hex.formatHex(salt), hex.formatHex(derived));
    }

    public static boolean verifyPassword(char[] candidate, String saltHex, String expectedHashHex) {
        if (candidate == null || saltHex == null || expectedHashHex == null) {
            return false;
        }
        HexFormat hex = HexFormat.of();
        byte[] salt = hex.parseHex(saltHex);
        byte[] expected = hex.parseHex(expectedHashHex);
        byte[] actual = pbkdf2(candidate, salt);
        return MessageDigest.isEqual(actual, expected);
    }

    private static byte[] pbkdf2(char[] password, byte[] salt) {
        PBEKeySpec spec = new PBEKeySpec(password, salt, ITERATIONS, KEY_LENGTH_BITS);
        try {
            SecretKeyFactory skf = SecretKeyFactory.getInstance(ALGORITHM);
            return skf.generateSecret(spec).getEncoded();
        } catch (NoSuchAlgorithmException | InvalidKeySpecException e) {
            throw new IllegalStateException("Cryptographic key derivation failed.", e);
        } finally {
            spec.clearPassword();
        }
    }

    public record HashedCredential(String saltHex, String hashHex) {}
}
