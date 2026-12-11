package com.techbridge.itops.security;

import java.time.Instant;
import java.util.logging.Level;
import java.util.logging.Logger;

/**
 * Structured security and lifecycle audit logger using standard java.util.logging.
 * Sanitizes log fields to prevent log injection.
 */
public final class SecurityAuditLogger {
    private static final Logger LOGGER = Logger.getLogger("TechBridgeITOpsAudit");

    private SecurityAuditLogger() {}

    public static void logSecurityEvent(String actor, String action, String outcome, String detail) {
        String safeMessage = String.format(
            "ts=%s actor=%s action=%s outcome=%s detail=%s",
            Instant.now(),
            sanitize(actor),
            sanitize(action),
            sanitize(outcome),
            sanitize(detail)
        );
        LOGGER.log(Level.INFO, safeMessage);
    }

    private static String sanitize(String input) {
        if (input == null) {
            return "none";
        }
        return input.replaceAll("[\\r\\n\\t]+", " ").trim();
    }
}
