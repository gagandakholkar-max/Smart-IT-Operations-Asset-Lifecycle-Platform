package com.techbridge.itops.dao;

import com.techbridge.itops.security.DbConnectionManager;
import com.techbridge.itops.security.InputValidator;
import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Parameterized JDBC DAO for Module 1 (department, employee, asset_category, asset)
 * and technician master records. Zero string concatenation in SQL statements.
 */
public final class CoreMasterDao {
    private final DbConnectionManager db;

    public CoreMasterDao(DbConnectionManager db) {
        this.db = db;
    }

    public int createDepartment(String name, String location, String managerName) throws SQLException {
        String validName = InputValidator.requireName(name, "Department name");
        String validLoc = InputValidator.requireText(location, "Location", 100);
        String validMgr = InputValidator.requireName(managerName, "Manager name");

        String sql = "INSERT INTO department (department_name, location, manager_name) VALUES (?, ?, ?)";
        try (Connection conn = db.openConnection();
             PreparedStatement ps = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            ps.setString(1, validName);
            ps.setString(2, validLoc);
            ps.setString(3, validMgr);
            ps.executeUpdate();
            try (ResultSet keys = ps.getGeneratedKeys()) {
                if (keys.next()) {
                    return keys.getInt(1);
                }
                throw new SQLException("Failed to retrieve generated department_id.");
            }
        }
    }

    public int createEmployee(String name, String designation, String email, int deptId) throws SQLException {
        String validName = InputValidator.requireName(name, "Employee name");
        String validDesig = InputValidator.requireText(designation, "Designation", 100);
        String validEmail = InputValidator.requireEmail(email);
        int validDeptId = InputValidator.requirePositiveId(deptId, "Department ID");

        String sql = "INSERT INTO employee (employee_name, designation, email_id, dept_id) VALUES (?, ?, ?, ?)";
        try (Connection conn = db.openConnection();
             PreparedStatement ps = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            ps.setString(1, validName);
            ps.setString(2, validDesig);
            ps.setString(3, validEmail);
            ps.setInt(4, validDeptId);
            ps.executeUpdate();
            try (ResultSet keys = ps.getGeneratedKeys()) {
                if (keys.next()) {
                    return keys.getInt(1);
                }
                throw new SQLException("Failed to retrieve generated employee_id.");
            }
        }
    }

    public int registerAsset(String assetName, int categoryId, String purchaseDateIso) throws SQLException {
        String validName = InputValidator.requireName(assetName, "Asset name");
        int validCatId = InputValidator.requirePositiveId(categoryId, "Category ID");
        LocalDate purchaseDate = InputValidator.requireIsoDate(purchaseDateIso, "Purchase");

        String sql = "INSERT INTO asset (asset_name, category_id, purchase_date, status) VALUES (?, ?, ?, ?)";
        try (Connection conn = db.openConnection();
             PreparedStatement ps = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            ps.setString(1, validName);
            ps.setInt(2, validCatId);
            ps.setDate(3, Date.valueOf(purchaseDate));
            ps.setString(4, "Available");
            ps.executeUpdate();
            try (ResultSet keys = ps.getGeneratedKeys()) {
                if (keys.next()) {
                    return keys.getInt(1);
                }
                throw new SQLException("Failed to retrieve generated asset_id.");
            }
        }
    }

    public List<Map<String, Object>> listAssetsWithCategory() throws SQLException {
        String sql = """
            SELECT a.asset_id, a.asset_name, a.purchase_date, a.status,
                   c.category_id, c.category_name
            FROM asset a
            INNER JOIN asset_category c ON a.category_id = c.category_id
            ORDER BY a.asset_id DESC
            """;
        List<Map<String, Object>> rows = new ArrayList<>();
        try (Connection conn = db.openConnection();
             PreparedStatement ps = conn.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("assetId", rs.getInt("asset_id"));
                row.put("assetName", rs.getString("asset_name"));
                row.put("purchaseDate", rs.getDate("purchase_date").toString());
                row.put("status", rs.getString("status"));
                row.put("categoryId", rs.getInt("category_id"));
                row.put("categoryName", rs.getString("category_name"));
                rows.add(row);
            }
        }
        return rows;
    }
}
