-- Smart IT Operations & Asset Lifecycle Platform
-- Database Schema: asset_ticket_management (13 Relational Tables across 4 Modules)
-- Compatible with MySQL 8+ and Core Java JDBC PreparedStatements

CREATE DATABASE IF NOT EXISTS asset_ticket_management;
USE asset_ticket_management;

-- ==========================================
-- MODULE 1: CORE MASTER DATA (4 Tables)
-- ==========================================

CREATE TABLE IF NOT EXISTS department (
    department_id INT PRIMARY KEY AUTO_INCREMENT,
    department_name VARCHAR(100) NOT NULL,
    location VARCHAR(100),
    manager_name VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS employee (
    employee_id INT PRIMARY KEY AUTO_INCREMENT,
    employee_name VARCHAR(100) NOT NULL,
    designation VARCHAR(100),
    email_id VARCHAR(100) UNIQUE,
    dept_id INT NOT NULL,
    FOREIGN KEY (dept_id) REFERENCES department(department_id)
);

CREATE TABLE IF NOT EXISTS asset_category (
    category_id INT PRIMARY KEY AUTO_INCREMENT,
    category_name VARCHAR(100) NOT NULL UNIQUE,
    description VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS asset (
    asset_id INT PRIMARY KEY AUTO_INCREMENT,
    asset_name VARCHAR(100) NOT NULL,
    category_id INT NOT NULL,
    purchase_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Available',
    FOREIGN KEY (category_id) REFERENCES asset_category(category_id),
    CONSTRAINT chk_asset_status CHECK (status IN ('Available', 'Assigned', 'Under Maintenance', 'Damaged', 'Disposed'))
);

-- ==========================================
-- MODULE 2: SUPPORT HELPDESK (3 Tables)
-- ==========================================

CREATE TABLE IF NOT EXISTS technician (
    technician_id INT PRIMARY KEY AUTO_INCREMENT,
    technician_name VARCHAR(100) NOT NULL,
    specialization VARCHAR(100),
    email VARCHAR(100) UNIQUE,
    phone VARCHAR(20)
);

CREATE TABLE IF NOT EXISTS ticket (
    ticket_id INT PRIMARY KEY AUTO_INCREMENT,
    emp_id INT NOT NULL,
    category_id INT NOT NULL,
    asset_id INT NULL,
    technician_id INT NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'Medium',
    status VARCHAR(20) NOT NULL DEFAULT 'Open',
    create_date DATE NOT NULL,
    issue_description VARCHAR(255) NOT NULL,
    FOREIGN KEY (emp_id) REFERENCES employee(employee_id),
    FOREIGN KEY (category_id) REFERENCES asset_category(category_id),
    FOREIGN KEY (asset_id) REFERENCES asset(asset_id),
    FOREIGN KEY (technician_id) REFERENCES technician(technician_id),
    CONSTRAINT chk_ticket_priority CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
    CONSTRAINT chk_ticket_status CHECK (status IN ('Open', 'In Progress', 'Resolved', 'Closed'))
);

CREATE TABLE IF NOT EXISTS ticket_status_history (
    history_id INT PRIMARY KEY AUTO_INCREMENT,
    ticket_id INT NOT NULL,
    status VARCHAR(20) NOT NULL,
    change_date DATETIME NOT NULL,
    changed_by VARCHAR(100) NOT NULL,
    remarks VARCHAR(255),
    FOREIGN KEY (ticket_id) REFERENCES ticket(ticket_id)
);

-- ==========================================
-- MODULE 3: ASSET LIFECYCLE (4 Tables)
-- ==========================================

CREATE TABLE IF NOT EXISTS warranty (
    warranty_id INT PRIMARY KEY AUTO_INCREMENT,
    asset_id INT NOT NULL,
    provider_name VARCHAR(100) NOT NULL,
    starting_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    t_c VARCHAR(255),
    FOREIGN KEY (asset_id) REFERENCES asset(asset_id)
);

CREATE TABLE IF NOT EXISTS maintenance (
    maintenance_id INT PRIMARY KEY AUTO_INCREMENT,
    asset_id INT NOT NULL,
    technician_id INT NULL,
    maintenance_date DATE NOT NULL,
    description VARCHAR(255) NOT NULL,
    cost DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    service_type VARCHAR(20) NOT NULL,
    vendor_name VARCHAR(100),
    FOREIGN KEY (asset_id) REFERENCES asset(asset_id),
    FOREIGN KEY (technician_id) REFERENCES technician(technician_id)
);

CREATE TABLE IF NOT EXISTS asset_assignment (
    assignment_id INT PRIMARY KEY AUTO_INCREMENT,
    emp_id INT NOT NULL,
    asset_id INT NOT NULL,
    assign_date DATE NOT NULL,
    return_date DATE NULL,
    FOREIGN KEY (emp_id) REFERENCES employee(employee_id),
    FOREIGN KEY (asset_id) REFERENCES asset(asset_id)
);

CREATE TABLE IF NOT EXISTS asset_disposal (
    disposal_id INT PRIMARY KEY AUTO_INCREMENT,
    asset_id INT NOT NULL UNIQUE,
    disposal_date DATE NOT NULL,
    reason VARCHAR(255) NOT NULL,
    disposal_type VARCHAR(50) NOT NULL DEFAULT 'Retired',
    remarks VARCHAR(255),
    FOREIGN KEY (asset_id) REFERENCES asset(asset_id)
);

-- ==========================================
-- MODULE 4: SOFTWARE LICENSING (2 Tables)
-- ==========================================

CREATE TABLE IF NOT EXISTS software_license (
    license_id INT PRIMARY KEY AUTO_INCREMENT,
    software_name VARCHAR(100) NOT NULL,
    provider_name VARCHAR(100),
    lic_key VARCHAR(100) NOT NULL UNIQUE,
    purchase_date DATE,
    expiry_date DATE NOT NULL,
    total_licenses INT NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'Active'
);

CREATE TABLE IF NOT EXISTS software_assignment (
    soft_assignment_id INT PRIMARY KEY AUTO_INCREMENT,
    lic_id INT NOT NULL,
    emp_id INT NOT NULL,
    asset_id INT NOT NULL,
    assign_date DATE NOT NULL,
    unassign_date DATE NULL,
    FOREIGN KEY (lic_id) REFERENCES software_license(license_id),
    FOREIGN KEY (emp_id) REFERENCES employee(employee_id),
    FOREIGN KEY (asset_id) REFERENCES asset(asset_id)
);

-- ==========================================
-- SECURITY RBAC TABLE (Core Java Execution)
-- ==========================================

CREATE TABLE IF NOT EXISTS platform_user (
    user_id INT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(100) NOT NULL UNIQUE,
    role VARCHAR(20) NOT NULL,
    password_salt VARCHAR(64) NOT NULL,
    password_hash VARCHAR(128) NOT NULL,
    employee_id INT NULL,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (employee_id) REFERENCES employee(employee_id),
    CONSTRAINT chk_user_role CHECK (role IN ('ADMIN', 'TECHNICIAN', 'EMPLOYEE'))
);
