package com.techbridge.itops.dao;

import com.techbridge.itops.security.DbConnectionManager;
import com.techbridge.itops.security.InputValidator;
import com.techbridge.itops.security.SecurityAuditLogger;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;

/**
 * Transaction-safe Software License DAO (Module 4: software_license + software_assignment).
 * Prevents seat over-allocation and assigning expired licenses.
 */
public final class SoftwareLicenseDao {
    private final DbConnectionManager db;

    public SoftwareLicenseDao(DbConnectionManager db) {
        this.db = db;
    }

    public int assignSoftwareLicense(int licenseId, int empId, int assetId, String assignDateIso, String actor) throws SQLException {
        int validLic = InputValidator.requirePositiveId(licenseId, "License ID");
        int validEmp = InputValidator.requirePositiveId(empId, "Employee ID");
        int validAsset = InputValidator.requirePositiveId(assetId, "Asset ID");
        LocalDate assignDate = InputValidator.requireIsoDate(assignDateIso, "Assign");

        return db.executeInTransaction(conn -> {
            String licSql = "SELECT total_licenses, expiry_date, status FROM software_license WHERE license_id = ? FOR UPDATE";
            int totalSeats;
            LocalDate expiryDate;
            String licStatus;
            try (PreparedStatement ps = conn.prepareStatement(licSql)) {
                ps.setInt(1, validLic);
                try (ResultSet rs = ps.executeQuery()) {
                    if (!rs.next()) {
                        throw new IllegalArgumentException("Software license not found.");
                    }
                    totalSeats = rs.getInt("total_licenses");
                    expiryDate = rs.getDate("expiry_date").toLocalDate();
                    licStatus = rs.getString("status");
                }
            }

            if (!"Active".equals(licStatus) || expiryDate.isBefore(LocalDate.now())) {
                throw new IllegalStateException("Cannot assign an expired or inactive software license.");
            }

            String countSql = "SELECT COUNT(*) FROM software_assignment WHERE lic_id = ? AND unassign_date IS NULL";
            int activeSeats;
            try (PreparedStatement ps = conn.prepareStatement(countSql)) {
                ps.setInt(1, validLic);
                try (ResultSet rs = ps.executeQuery()) {
                    rs.next();
                    activeSeats = rs.getInt(1);
                }
            }

            if (activeSeats >= totalSeats) {
                throw new IllegalStateException("All " + totalSeats + " license seats are currently allocated.");
            }

            String insertSql = "INSERT INTO software_assignment (lic_id, emp_id, asset_id, assign_date, unassign_date) VALUES (?, ?, ?, ?, NULL)";
            try (PreparedStatement ps = conn.prepareStatement(insertSql, Statement.RETURN_GENERATED_KEYS)) {
                ps.setInt(1, validLic);
                ps.setInt(2, validEmp);
                ps.setInt(3, validAsset);
                ps.setDate(4, Date.valueOf(assignDate));
                ps.executeUpdate();
                try (ResultSet keys = ps.getGeneratedKeys()) {
                    if (!keys.next()) {
                        throw new SQLException("Failed to assign software license.");
                    }
                    int id = keys.getInt(1);
                    SecurityAuditLogger.logSecurityEvent(actor, "ASSIGN_SOFTWARE", "SUCCESS", "licenseId=" + validLic + " assetId=" + validAsset);
                    return id;
                }
            }
        });
    }
}
