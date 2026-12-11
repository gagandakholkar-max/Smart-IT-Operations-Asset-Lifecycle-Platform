package com.techbridge.itops.dao;

import com.techbridge.itops.security.DbConnectionManager;
import com.techbridge.itops.security.InputValidator;
import com.techbridge.itops.security.SecurityAuditLogger;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.time.LocalDate;

/**
 * Transaction-safe Asset Lifecycle Engine (Module 3).
 * Enforces state machine rules across asset_assignment, warranty, maintenance, and asset_disposal.
 */
public final class LifecycleDao {
    private final DbConnectionManager db;

    public LifecycleDao(DbConnectionManager db) {
        this.db = db;
    }

    public int assignAsset(int empId, int assetId, String assignDateIso, String actor) throws SQLException {
        int validEmp = InputValidator.requirePositiveId(empId, "Employee ID");
        int validAsset = InputValidator.requirePositiveId(assetId, "Asset ID");
        LocalDate assignDate = InputValidator.requireIsoDate(assignDateIso, "Assign");

        return db.executeInTransaction(conn -> {
            String currentStatus = lockAndReadAssetStatus(conn, validAsset);
            if (!"Available".equals(currentStatus)) {
                throw new IllegalStateException("Asset #" + validAsset + " cannot be assigned from status: " + currentStatus);
            }

            String insertAssign = "INSERT INTO asset_assignment (emp_id, asset_id, assign_date, return_date) VALUES (?, ?, ?, NULL)";
            int assignmentId;
            try (PreparedStatement ps = conn.prepareStatement(insertAssign, Statement.RETURN_GENERATED_KEYS)) {
                ps.setInt(1, validEmp);
                ps.setInt(2, validAsset);
                ps.setDate(3, Date.valueOf(assignDate));
                ps.executeUpdate();
                try (ResultSet keys = ps.getGeneratedKeys()) {
                    if (!keys.next()) {
                        throw new SQLException("Failed to create asset assignment.");
                    }
                    assignmentId = keys.getInt(1);
                }
            }

            updateAssetStatus(conn, validAsset, "Assigned");
            SecurityAuditLogger.logSecurityEvent(actor, "ASSIGN_ASSET", "SUCCESS", "assetId=" + validAsset + " empId=" + validEmp);
            return assignmentId;
        });
    }

    public void returnAsset(int assignmentId, String returnDateIso, String actor) throws SQLException {
        int validAssignmentId = InputValidator.requirePositiveId(assignmentId, "Assignment ID");
        LocalDate returnDate = InputValidator.requireIsoDate(returnDateIso, "Return");

        db.executeInTransaction(conn -> {
            String selectSql = "SELECT asset_id, return_date FROM asset_assignment WHERE assignment_id = ? FOR UPDATE";
            int assetId;
            try (PreparedStatement ps = conn.prepareStatement(selectSql)) {
                ps.setInt(1, validAssignmentId);
                try (ResultSet rs = ps.executeQuery()) {
                    if (!rs.next()) {
                        throw new IllegalArgumentException("Assignment record not found.");
                    }
                    if (rs.getDate("return_date") != null) {
                        throw new IllegalStateException("Asset has already been returned for this assignment.");
                    }
                    assetId = rs.getInt("asset_id");
                }
            }

            String closeSql = "UPDATE asset_assignment SET return_date = ? WHERE assignment_id = ?";
            try (PreparedStatement ps = conn.prepareStatement(closeSql)) {
                ps.setDate(1, Date.valueOf(returnDate));
                ps.setInt(2, validAssignmentId);
                ps.executeUpdate();
            }

            updateAssetStatus(conn, assetId, "Available");
            SecurityAuditLogger.logSecurityEvent(actor, "RETURN_ASSET", "SUCCESS", "assignmentId=" + validAssignmentId);
            return null;
        });
    }

    public int recordMaintenance(int assetId, Integer technicianId, String dateIso, String description,
                                 BigDecimal cost, String serviceType, String vendorName, String actor) throws SQLException {
        int validAsset = InputValidator.requirePositiveId(assetId, "Asset ID");
        LocalDate mDate = InputValidator.requireIsoDate(dateIso, "Maintenance");
        String validDesc = InputValidator.requireText(description, "Description", 255);
        BigDecimal validCost = InputValidator.requireNonNegativeCost(cost);
        String validType = InputValidator.requireAllowed(serviceType, InputValidator.SERVICE_TYPES, "Service type");
        String validVendor = InputValidator.requireText(vendorName, "Vendor name", 100);

        return db.executeInTransaction(conn -> {
            String currentStatus = lockAndReadAssetStatus(conn, validAsset);
            if ("Disposed".equals(currentStatus)) {
                throw new IllegalStateException("Cannot log maintenance for a disposed asset.");
            }

            String sql = """
                INSERT INTO maintenance (asset_id, technician_id, maintenance_date, description, cost, service_type, vendor_name)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """;
            int maintId;
            try (PreparedStatement ps = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
                ps.setInt(1, validAsset);
                if (technicianId != null && technicianId > 0) {
                    ps.setInt(2, technicianId);
                } else {
                    ps.setNull(2, Types.INTEGER);
                }
                ps.setDate(3, Date.valueOf(mDate));
                ps.setString(4, validDesc);
                ps.setBigDecimal(5, validCost);
                ps.setString(6, validType);
                ps.setString(7, validVendor);
                ps.executeUpdate();
                try (ResultSet keys = ps.getGeneratedKeys()) {
                    if (!keys.next()) {
                        throw new SQLException("Failed to record maintenance entry.");
                    }
                    maintId = keys.getInt(1);
                }
            }

            updateAssetStatus(conn, validAsset, "Under Maintenance");
            SecurityAuditLogger.logSecurityEvent(actor, "LOG_MAINTENANCE", "SUCCESS", "assetId=" + validAsset + " cost=" + validCost);
            return maintId;
        });
    }

    public int disposeAsset(int assetId, String disposalDateIso, String reason, String disposalType, String remarks, String actor) throws SQLException {
        int validAsset = InputValidator.requirePositiveId(assetId, "Asset ID");
        LocalDate disposalDate = InputValidator.requireIsoDate(disposalDateIso, "Disposal");
        String validReason = InputValidator.requireText(reason, "Disposal reason", 255);
        String validType = InputValidator.requireText(disposalType, "Disposal type", 50);
        String validRemarks = remarks == null ? "" : InputValidator.requireText(remarks, "Remarks", 255);

        return db.executeInTransaction(conn -> {
            String currentStatus = lockAndReadAssetStatus(conn, validAsset);
            if ("Disposed".equals(currentStatus)) {
                throw new IllegalStateException("Asset is already disposed.");
            }
            if ("Assigned".equals(currentStatus)) {
                throw new IllegalStateException("Return the assigned asset before disposing it.");
            }

            String sql = "INSERT INTO asset_disposal (asset_id, disposal_date, reason, disposal_type, remarks) VALUES (?, ?, ?, ?, ?)";
            int disposalId;
            try (PreparedStatement ps = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
                ps.setInt(1, validAsset);
                ps.setDate(2, Date.valueOf(disposalDate));
                ps.setString(3, validReason);
                ps.setString(4, validType);
                ps.setString(5, validRemarks);
                ps.executeUpdate();
                try (ResultSet keys = ps.getGeneratedKeys()) {
                    if (!keys.next()) {
                        throw new SQLException("Failed to record disposal.");
                    }
                    disposalId = keys.getInt(1);
                }
            }

            updateAssetStatus(conn, validAsset, "Disposed");
            SecurityAuditLogger.logSecurityEvent(actor, "DISPOSE_ASSET", "SUCCESS", "assetId=" + validAsset);
            return disposalId;
        });
    }

    private String lockAndReadAssetStatus(Connection conn, int assetId) throws SQLException {
        String sql = "SELECT status FROM asset WHERE asset_id = ? FOR UPDATE";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setInt(1, assetId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    throw new IllegalArgumentException("Asset #" + assetId + " does not exist.");
                }
                return rs.getString("status");
            }
        }
    }

    private void updateAssetStatus(Connection conn, int assetId, String newStatus) throws SQLException {
        String validStatus = InputValidator.requireAllowed(newStatus, InputValidator.ASSET_STATUSES, "Asset status");
        String sql = "UPDATE asset SET status = ? WHERE asset_id = ?";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, validStatus);
            ps.setInt(2, assetId);
            ps.executeUpdate();
        }
    }
}
