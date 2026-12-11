package com.techbridge.itops.server;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.techbridge.itops.dao.CoreMasterDao;
import com.techbridge.itops.security.SecurityAuditLogger;
import com.techbridge.itops.security.SessionTokenManager;
import com.techbridge.itops.security.SessionTokenManager.Role;
import com.techbridge.itops.security.SessionTokenManager.SessionPrincipal;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.Executors;

/**
 * Pure Core Java HTTP Server using JDK built-in com.sun.net.httpserver.HttpServer.
 * Enforces security headers, Bearer token verification, and role-based access control.
 */
public final class SecureHttpServer {
    private final HttpServer server;
    private final SessionTokenManager tokenManager;
    private final CoreMasterDao coreMasterDao;

    public SecureHttpServer(int port, SessionTokenManager tokenManager, CoreMasterDao coreMasterDao) throws IOException {
        this.server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        this.tokenManager = tokenManager;
        this.coreMasterDao = coreMasterDao;
        this.server.setExecutor(Executors.newFixedThreadPool(8));
        registerRoutes();
    }

    private void registerRoutes() {
        server.createContext("/api/health", exchange -> {
            if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
                return;
            }
            sendJson(exchange, 200, "{\"status\":\"healthy\",\"runtime\":\"Core Java JDK\"}");
        });

        server.createContext("/api/assets", exchange -> {
            Optional<SessionPrincipal> principal = authenticate(exchange);
            if (principal.isEmpty()) {
                SecurityAuditLogger.logSecurityEvent("anonymous", "GET /api/assets", "DENIED", "Missing or invalid Bearer token");
                sendJson(exchange, 401, "{\"error\":\"Authentication required\"}");
                return;
            }

            if ("GET".equalsIgnoreCase(exchange.getRequestMethod())) {
                try {
                    List<Map<String, Object>> assets = coreMasterDao.listAssetsWithCategory();
                    sendJson(exchange, 200, "{\"count\":" + assets.size() + "}");
                } catch (Exception e) {
                    sendJson(exchange, 500, "{\"error\":\"Database read failed\"}");
                }
                return;
            }

            if ("POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                if (!hasRole(principal.get(), Set.of(Role.ADMIN))) {
                    SecurityAuditLogger.logSecurityEvent(principal.get().username(), "POST /api/assets", "FORBIDDEN", "Insufficient role");
                    sendJson(exchange, 403, "{\"error\":\"Admin role required\"}");
                    return;
                }
                sendJson(exchange, 201, "{\"message\":\"Asset registration endpoint protected by RBAC\"}");
                return;
            }

            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
        });
    }

    private Optional<SessionPrincipal> authenticate(HttpExchange exchange) {
        String authHeader = exchange.getRequestHeaders().getFirst("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return Optional.empty();
        }
        return tokenManager.verifyToken(authHeader.substring(7).trim());
    }

    private boolean hasRole(SessionPrincipal principal, Set<Role> allowedRoles) {
        return allowedRoles.contains(principal.role());
    }

    private void sendJson(HttpExchange exchange, int statusCode, String jsonBody) throws IOException {
        Headers headers = exchange.getResponseHeaders();
        headers.set("Content-Type", "application/json; charset=UTF-8");
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("Cache-Control", "no-store");
        byte[] bytes = jsonBody.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(statusCode, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    public void start() {
        server.start();
    }
}
