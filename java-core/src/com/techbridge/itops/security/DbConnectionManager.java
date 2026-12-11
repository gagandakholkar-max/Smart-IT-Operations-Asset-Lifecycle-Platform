package com.techbridge.itops.security;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

/**
 * Pure Core Java JDBC Connection Manager with explicit transaction boundaries.
 */
public final class DbConnectionManager {
    private final DbConfig config;

    public DbConnectionManager(DbConfig config) {
        this.config = config;
    }

    public Connection openConnection() throws SQLException {
        return DriverManager.getConnection(
            config.getJdbcUrl(),
            config.getDbUser(),
            config.getDbPasswordUnsafe()
        );
    }

    public <T> T executeInTransaction(SqlTransaction<T> work) throws SQLException {
        try (Connection conn = openConnection()) {
            boolean originalAutoCommit = conn.getAutoCommit();
            conn.setAutoCommit(false);
            try {
                T result = work.run(conn);
                conn.commit();
                return result;
            } catch (Exception ex) {
                try {
                    conn.rollback();
                } catch (SQLException rollbackEx) {
                    ex.addSuppressed(rollbackEx);
                }
                if (ex instanceof SQLException sqlEx) {
                    throw sqlEx;
                }
                throw new SQLException("Transaction aborted safely: " + ex.getMessage(), ex);
            } finally {
                conn.setAutoCommit(originalAutoCommit);
            }
        }
    }

    @FunctionalInterface
    public interface SqlTransaction<T> {
        T run(Connection conn) throws Exception;
    }
}
