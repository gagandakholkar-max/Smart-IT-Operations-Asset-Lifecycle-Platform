package com.techbridge.itops;

import com.techbridge.itops.dao.CoreMasterDao;
import com.techbridge.itops.security.DbConfig;
import com.techbridge.itops.security.DbConnectionManager;
import com.techbridge.itops.security.SecurityAuditLogger;
import com.techbridge.itops.security.SessionTokenManager;
import com.techbridge.itops.server.SecureHttpServer;

/**
 * Main entry point for the Core Java secure execution server.
 * Zero external frameworks: uses only JDK standard libraries and JDBC.
 */
public final class Main {
    public static void main(String[] args) throws Exception {
        DbConfig config = DbConfig.fromEnvironment();
        DbConnectionManager dbManager = new DbConnectionManager(config);
        SessionTokenManager tokenManager = new SessionTokenManager(config.getTokenSigningKeyCopy());
        CoreMasterDao coreMasterDao = new CoreMasterDao(dbManager);

        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
        SecureHttpServer server = new SecureHttpServer(port, tokenManager, coreMasterDao);
        server.start();

        SecurityAuditLogger.logSecurityEvent("SYSTEM", "SERVER_START", "SUCCESS", "Core Java SecureHttpServer listening on port " + port);
    }
}
