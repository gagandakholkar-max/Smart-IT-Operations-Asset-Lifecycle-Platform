package com.techbridge.itops.dao;

import com.techbridge.itops.security.DbConnectionManager;
import com.techbridge.itops.security.InputValidator;
import com.techbridge.itops.security.SecurityAuditLogger;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Transaction-safe Support Ticket DAO (Module 2: ticket + ticket_status_history).
 * Guarantees every status transition appends an immutable history row.
 */
public final class SupportTicketDao {
    private final DbConnectionManager db;

    public SupportTicketDao(DbConnectionManager db) {
        this.db = db;
    }

    public int raiseTicket(int empId, int categoryId, Integer assetId, String priority, String description, String actor) throws SQLException {
        int validEmp = InputValidator.requirePositiveId(empId, "Employee ID");
        int validCategory = InputValidator.requirePositiveId(categoryId, "Category ID");
        String validPriority = InputValidator.requireAllowed(priority, InputValidator.TICKET_PRIORITIES, "Priority");
        String validDesc = InputValidator.requireText(description, "Issue description", 255);

        return db.executeInTransaction(conn -> {
            String insertTicket = """
                INSERT INTO ticket (emp_id, category_id, asset_id, technician_id, priority, status, create_date, issue_description)
                VALUES (?, ?, ?, NULL, ?, 'Open', ?, ?)
                """;
            int ticketId;
            try (PreparedStatement ps = conn.prepareStatement(insertTicket, Statement.RETURN_GENERATED_KEYS)) {
                ps.setInt(1, validEmp);
                ps.setInt(2, validCategory);
                if (assetId != null && assetId > 0) {
                    ps.setInt(3, assetId);
                } else {
                    ps.setNull(3, Types.INTEGER);
                }
                ps.setString(4, validPriority);
                ps.setDate(5, Date.valueOf(LocalDate.now()));
                ps.setString(6, validDesc);
                ps.executeUpdate();
                try (ResultSet keys = ps.getGeneratedKeys()) {
                    if (!keys.next()) {
                        throw new SQLException("Failed to create ticket.");
                    }
                    ticketId = keys.getInt(1);
                }
            }

            String insertHistory = """
                INSERT INTO ticket_status_history (ticket_id, status, change_date, changed_by, remarks)
                VALUES (?, 'Open', ?, ?, ?)
                """;
            try (PreparedStatement ps = conn.prepareStatement(insertHistory)) {
                ps.setInt(1, ticketId);
                ps.setTimestamp(2, Timestamp.from(Instant.now()));
                ps.setString(3, InputValidator.requireText(actor, "Actor", 100));
                ps.setString(4, "Ticket opened via secure portal");
                ps.executeUpdate();
            }

            SecurityAuditLogger.logSecurityEvent(actor, "RAISE_TICKET", "SUCCESS", "ticketId=" + ticketId);
            return ticketId;
        });
    }

    public void updateTicketStatus(int ticketId, Integer technicianId, String nextStatus, String remarks, String actor) throws SQLException {
        int validTicketId = InputValidator.requirePositiveId(ticketId, "Ticket ID");
        String validStatus = InputValidator.requireAllowed(nextStatus, InputValidator.TICKET_STATUSES, "Ticket status");
        String validRemarks = InputValidator.requireText(remarks, "Remarks", 255);

        db.executeInTransaction(conn -> {
            String updateSql = "UPDATE ticket SET status = ?, technician_id = COALESCE(?, technician_id) WHERE ticket_id = ?";
            try (PreparedStatement ps = conn.prepareStatement(updateSql)) {
                ps.setString(1, validStatus);
                if (technicianId != null && technicianId > 0) {
                    ps.setInt(2, technicianId);
                } else {
                    ps.setNull(2, Types.INTEGER);
                }
                ps.setInt(3, validTicketId);
                int updated = ps.executeUpdate();
                if (updated == 0) {
                    throw new IllegalArgumentException("Ticket #" + validTicketId + " not found.");
                }
            }

            String historySql = """
                INSERT INTO ticket_status_history (ticket_id, status, change_date, changed_by, remarks)
                VALUES (?, ?, ?, ?, ?)
                """;
            try (PreparedStatement ps = conn.prepareStatement(historySql)) {
                ps.setInt(1, validTicketId);
                ps.setString(2, validStatus);
                ps.setTimestamp(3, Timestamp.from(Instant.now()));
                ps.setString(4, InputValidator.requireText(actor, "Actor", 100));
                ps.setString(5, validRemarks);
                ps.executeUpdate();
            }

            SecurityAuditLogger.logSecurityEvent(actor, "UPDATE_TICKET", "SUCCESS", "ticketId=" + validTicketId + " status=" + validStatus);
            return null;
        });
    }
}
