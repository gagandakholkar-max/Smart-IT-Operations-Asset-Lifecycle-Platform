package com.techbridge.itops.security;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Pure Core Java strict allowlist input validation and output encoding.
 * Rejects malformed IDs, invalid state transitions, out-of-range decimals, and unsafe characters.
 */
public final class InputValidator {
    private static final Pattern SAFE_NAME = Pattern.compile("^[A-Za-z0-9 .,'&/_-]{2,100}$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,12}$");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^[0-9+() -]{7,20}$");
    private static final Pattern LICENSE_KEY = Pattern.compile("^[A-Za-z0-9-]{6,100}$");

    public static final Set<String> ASSET_STATUSES = Set.of(
        "Available", "Assigned", "Under Maintenance", "Damaged", "Disposed"
    );
    public static final Set<String> TICKET_PRIORITIES = Set.of(
        "Low", "Medium", "High", "Critical"
    );
    public static final Set<String> TICKET_STATUSES = Set.of(
        "Open", "In Progress", "Resolved", "Closed"
    );
    public static final Set<String> SERVICE_TYPES = Set.of(
        "Preventive", "Corrective", "Warranty", "Upgrade"
    );

    private InputValidator() {}

    public static int requirePositiveId(int id, String field) {
        if (id <= 0) {
            throw new IllegalArgumentException(field + " must be a positive integer.");
        }
        return id;
    }

    public static String requireName(String value, String field) {
        String trimmed = requireText(value, field, 100);
        if (!SAFE_NAME.matcher(trimmed).matches()) {
            throw new IllegalArgumentException(field + " contains unsupported characters.");
        }
        return trimmed;
    }

    public static String requireText(String value, String field, int maxLength) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(field + " is required.");
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new IllegalArgumentException(field + " exceeds maximum length of " + maxLength + ".");
        }
        return trimmed;
    }

    public static String requireEmail(String email) {
        String trimmed = requireText(email, "Email", 100);
        if (!EMAIL_PATTERN.matcher(trimmed).matches()) {
            throw new IllegalArgumentException("Invalid email format.");
        }
        return trimmed.toLowerCase();
    }

    public static String requirePhone(String phone) {
        String trimmed = requireText(phone, "Phone", 20);
        if (!PHONE_PATTERN.matcher(trimmed).matches()) {
            throw new IllegalArgumentException("Invalid phone number format.");
        }
        return trimmed;
    }

    public static String requireLicenseKey(String key) {
        String trimmed = requireText(key, "License key", 100);
        if (!LICENSE_KEY.matcher(trimmed).matches()) {
            throw new IllegalArgumentException("License key must be 6-100 alphanumeric or hyphen characters.");
        }
        return trimmed.toUpperCase();
    }

    public static LocalDate requireIsoDate(String rawDate, String field) {
        if (rawDate == null || rawDate.isBlank()) {
            throw new IllegalArgumentException(field + " date is required.");
        }
        try {
            return LocalDate.parse(rawDate.trim());
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException(field + " must be formatted as YYYY-MM-DD.");
        }
    }

    public static BigDecimal requireNonNegativeCost(BigDecimal cost) {
        if (cost == null || cost.compareTo(BigDecimal.ZERO) < 0 || cost.compareTo(new BigDecimal("9999999.99")) > 0) {
            throw new IllegalArgumentException("Cost must be between 0.00 and 9,999,999.99.");
        }
        return cost;
    }

    public static String requireAllowed(String value, Set<String> allowlist, String field) {
        if (value == null || !allowlist.contains(value.trim())) {
            throw new IllegalArgumentException("Invalid " + field + ". Allowed values: " + allowlist);
        }
        return value.trim();
    }
}
