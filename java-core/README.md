# Core Java Secure Execution Backend — Smart IT Operations & Asset Lifecycle Platform

This directory contains the complete **pure Core Java (JDK 17+)** implementation of the platform's secure execution layer, requiring zero external application frameworks (no Spring, Hibernate, or third-party JWT libraries).

## Architecture & Security Controls

1. **Environment-Isolated Secrets (`DbConfig.java`)**: Database credentials and session signing secrets are loaded strictly from `System.getenv(...)`.
2. **Parameterized JDBC Queries (`CoreMasterDao`, `LifecycleDao`, `SupportTicketDao`, `SoftwareLicenseDao`)**: Every SQL operation uses `java.sql.PreparedStatement` bind parameters to eliminate SQL injection.
3. **ACID Transaction Boundaries (`DbConnectionManager.java`)**: Multi-table operations (assigning an asset + updating `asset.status`, raising a ticket + inserting `ticket_status_history`, verifying software seat counts before assignment, and preventing disposal of assigned assets) run inside explicit `setAutoCommit(false)` transactions with automatic rollback on failure.
4. **Cryptographic Password Hashing (`PasswordHasher.java`)**: Uses `PBKDF2WithHmacSHA256` (120,000 iterations, 16-byte `SecureRandom` salt) and constant-time `MessageDigest.isEqual`.
5. **Stateless HMAC-SHA256 Sessions (`SessionTokenManager.java`)**: Signs and verifies RBAC session tokens (`ADMIN`, `TECHNICIAN`, `EMPLOYEE`) with `javax.crypto.Mac`.
6. **Strict Input Allowlisting (`InputValidator.java`)**: Validates IDs, names, emails, ISO dates, positive `BigDecimal` repair costs, and allowed lifecycle state enums.
7. **Built-in JDK HTTP Server (`SecureHttpServer.java`)**: Runs on `com.sun.net.httpserver.HttpServer` with `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and RBAC route enforcement.

## Compile & Run (JDK 17+ with MySQL Connector/J)

```bash
# 1. Load MySQL schema
mysql -u root -p < java-core/sql/asset_ticket_management.sql

# 2. Configure environment variables
export ITOPS_DB_URL="jdbc:mysql://localhost:3306/asset_ticket_management?useSSL=true"
export ITOPS_DB_USER="itops_app"
export ITOPS_DB_PASSWORD="your_strong_db_password"

# 3. Compile pure Core Java sources
mkdir -p java-core/out
javac -d java-core/out $(find java-core/src -name "*.java")

# 4. Run with MySQL Connector/J on classpath
java -cp "java-core/out:lib/mysql-connector-j.jar" com.techbridge.itops.Main
```
