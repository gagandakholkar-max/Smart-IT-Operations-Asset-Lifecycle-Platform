import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'asset_ticket_management.sqlite');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  initializeSchema(db);
  seedInitialDataIfEmpty(db);

  dbInstance = db;
  return db;
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback errors
    }
    throw err;
  }
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS department (
      department_id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_name TEXT NOT NULL,
      location TEXT,
      manager_name TEXT
    );

    CREATE TABLE IF NOT EXISTS employee (
      employee_id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_name TEXT NOT NULL,
      designation TEXT,
      email_id TEXT UNIQUE,
      dept_id INTEGER NOT NULL,
      FOREIGN KEY (dept_id) REFERENCES department(department_id)
    );

    CREATE TABLE IF NOT EXISTS asset_category (
      category_id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_name TEXT NOT NULL UNIQUE,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS asset (
      asset_id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_name TEXT NOT NULL,
      category_id INTEGER NOT NULL,
      purchase_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Available'
        CHECK (status IN ('Available', 'Assigned', 'Under Maintenance', 'Damaged', 'Disposed')),
      FOREIGN KEY (category_id) REFERENCES asset_category(category_id)
    );

    CREATE TABLE IF NOT EXISTS technician (
      technician_id INTEGER PRIMARY KEY AUTOINCREMENT,
      technician_name TEXT NOT NULL,
      specialization TEXT,
      email TEXT UNIQUE,
      phone TEXT
    );

    CREATE TABLE IF NOT EXISTS ticket (
      ticket_id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      asset_id INTEGER NULL,
      technician_id INTEGER NULL,
      priority TEXT NOT NULL DEFAULT 'Medium'
        CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
      status TEXT NOT NULL DEFAULT 'Open'
        CHECK (status IN ('Open', 'In Progress', 'Resolved', 'Closed')),
      create_date TEXT NOT NULL,
      issue_description TEXT NOT NULL,
      FOREIGN KEY (emp_id) REFERENCES employee(employee_id),
      FOREIGN KEY (category_id) REFERENCES asset_category(category_id),
      FOREIGN KEY (asset_id) REFERENCES asset(asset_id),
      FOREIGN KEY (technician_id) REFERENCES technician(technician_id)
    );

    CREATE TABLE IF NOT EXISTS ticket_status_history (
      history_id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      change_date TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      remarks TEXT,
      FOREIGN KEY (ticket_id) REFERENCES ticket(ticket_id)
    );

    CREATE TABLE IF NOT EXISTS warranty (
      warranty_id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER NOT NULL,
      provider_name TEXT NOT NULL,
      starting_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      t_c TEXT,
      FOREIGN KEY (asset_id) REFERENCES asset(asset_id)
    );

    CREATE TABLE IF NOT EXISTS maintenance (
      maintenance_id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER NOT NULL,
      technician_id INTEGER NULL,
      maintenance_date TEXT NOT NULL,
      description TEXT NOT NULL,
      cost REAL NOT NULL DEFAULT 0.00,
      service_type TEXT NOT NULL,
      vendor_name TEXT,
      FOREIGN KEY (asset_id) REFERENCES asset(asset_id),
      FOREIGN KEY (technician_id) REFERENCES technician(technician_id)
    );

    CREATE TABLE IF NOT EXISTS asset_assignment (
      assignment_id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_id INTEGER NOT NULL,
      asset_id INTEGER NOT NULL,
      assign_date TEXT NOT NULL,
      return_date TEXT NULL,
      FOREIGN KEY (emp_id) REFERENCES employee(employee_id),
      FOREIGN KEY (asset_id) REFERENCES asset(asset_id)
    );

    CREATE TABLE IF NOT EXISTS asset_disposal (
      disposal_id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER NOT NULL UNIQUE,
      disposal_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      disposal_type TEXT NOT NULL DEFAULT 'Retired',
      remarks TEXT,
      FOREIGN KEY (asset_id) REFERENCES asset(asset_id)
    );

    CREATE TABLE IF NOT EXISTS software_license (
      license_id INTEGER PRIMARY KEY AUTOINCREMENT,
      software_name TEXT NOT NULL,
      provider_name TEXT,
      lic_key TEXT NOT NULL UNIQUE,
      purchase_date TEXT,
      expiry_date TEXT NOT NULL,
      total_licenses INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Active'
    );

    CREATE TABLE IF NOT EXISTS software_assignment (
      soft_assignment_id INTEGER PRIMARY KEY AUTOINCREMENT,
      lic_id INTEGER NOT NULL,
      emp_id INTEGER NOT NULL,
      asset_id INTEGER NOT NULL,
      assign_date TEXT NOT NULL,
      unassign_date TEXT NULL,
      FOREIGN KEY (lic_id) REFERENCES software_license(license_id),
      FOREIGN KEY (emp_id) REFERENCES employee(employee_id),
      FOREIGN KEY (asset_id) REFERENCES asset(asset_id)
    );

    CREATE TABLE IF NOT EXISTS platform_user (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('ADMIN', 'TECHNICIAN', 'EMPLOYEE')),
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      employee_id INTEGER NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (employee_id) REFERENCES employee(employee_id)
    );

    CREATE TABLE IF NOT EXISTS security_audit_log (
      audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      outcome TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

function seedInitialDataIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM department').get() as { cnt: number };
  if (row.cnt > 0) {
    return;
  }

  runInTransaction(db, () => {
    const insDept = db.prepare('INSERT INTO department (department_name, location, manager_name) VALUES (?, ?, ?)');
    insDept.run('Platform Engineering', 'Pune HQ · Floor 4', 'Digambar Mane');
    insDept.run('IT Infrastructure & Ops', 'Pune HQ · Floor 2', 'Yash Patil');
    insDept.run('Product Design & QA', 'Bengaluru Hub', 'Amarja Bulbule');
    insDept.run('Finance & Compliance', 'Mumbai Office', 'Poonam Gade');

    const insEmp = db.prepare('INSERT INTO employee (employee_name, designation, email_id, dept_id) VALUES (?, ?, ?, ?)');
    insEmp.run('Gagan Dakholkar', 'Systems Architect', 'gagan.dakholkar@techbridge.io', 1);
    insEmp.run('Digambar Mane', 'Engineering Lead', 'digambar.mane@techbridge.io', 1);
    insEmp.run('Yash Patil', 'Infrastructure Manager', 'yash.patil@techbridge.io', 2);
    insEmp.run('Amarja Bulbule', 'QA Specialist', 'amarja.bulbule@techbridge.io', 3);
    insEmp.run('Poonam Gade', 'Operations Analyst', 'poonam.gade@techbridge.io', 4);
    insEmp.run('Rohan Kulkarni', 'Backend Developer', 'rohan.kulkarni@techbridge.io', 1);

    const insCat = db.prepare('INSERT INTO asset_category (category_name, description) VALUES (?, ?)');
    insCat.run('Laptop', 'Portable business workstations and developer ultrabooks');
    insCat.run('Desktop', 'High-compute tower workstations and engineering nodes');
    insCat.run('Network Router', 'Enterprise managed switches, firewalls, and Wi-Fi routers');
    insCat.run('Printer', 'Departmental multifunction laser printers and scanners');
    insCat.run('Mobile Device', 'Corporate testing smartphones and tablets');

    const insAsset = db.prepare('INSERT INTO asset (asset_name, category_id, purchase_date, status) VALUES (?, ?, ?, ?)');
    insAsset.run('ThinkPad X1 Carbon Gen 11 #LP-101', 1, '2024-03-14', 'Assigned');
    insAsset.run('MacBook Pro 14 M3 #LP-102', 1, '2024-06-20', 'Assigned');
    insAsset.run('Dell Precision 3660 Tower #DT-201', 2, '2023-11-05', 'Under Maintenance');
    insAsset.run('Cisco Catalyst 9200 Switch #NR-301', 3, '2024-01-19', 'Assigned');
    insAsset.run('HP LaserJet Enterprise M507 #PR-401', 4, '2022-08-11', 'Damaged');
    insAsset.run('Dell Latitude 7440 #LP-103', 1, '2025-02-02', 'Available');
    insAsset.run('Lenovo ThinkCentre M90q #DT-202', 2, '2021-04-10', 'Disposed');
    insAsset.run('Samsung Galaxy Tab S9 #MB-501', 5, '2025-01-12', 'Available');

    const insTech = db.prepare('INSERT INTO technician (technician_name, specialization, email, phone) VALUES (?, ?, ?, ?)');
    insTech.run('Vikram Joshi', 'Workstation Hardware & Thermal', 'vikram.joshi@techbridge.io', '+91 98220 44110');
    insTech.run('Sneha Deshmukh', 'Enterprise Networking & VPN', 'sneha.deshmukh@techbridge.io', '+91 98220 55221');
    insTech.run('Arjun Nair', 'Peripherals & OS Imaging', 'arjun.nair@techbridge.io', '+91 98220 66332');

    const insAssign = db.prepare('INSERT INTO asset_assignment (emp_id, asset_id, assign_date, return_date) VALUES (?, ?, ?, ?)');
    insAssign.run(1, 1, '2024-03-20', null);
    insAssign.run(2, 2, '2024-06-25', null);
    insAssign.run(3, 4, '2024-01-22', null);
    insAssign.run(4, 6, '2024-05-10', '2025-01-15');
    insAssign.run(6, 7, '2021-04-18', '2024-12-01');

    const insWarranty = db.prepare(
      'INSERT INTO warranty (asset_id, provider_name, starting_date, end_date, status, t_c) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insWarranty.run(1, 'Lenovo Premier Support', '2024-03-14', '2027-03-14', 'Active', 'On-site next business day parts & labor');
    insWarranty.run(2, 'AppleCare+ Enterprise', '2024-06-20', '2027-06-20', 'Active', 'Accidental damage + battery coverage');
    insWarranty.run(3, 'Dell ProSupport', '2023-11-05', '2026-12-28', 'Expiring Soon', 'Covers motherboard, PSU, and ECC RAM');
    insWarranty.run(4, 'Cisco SmartNet', '2024-01-19', '2027-01-19', 'Active', '24x7 hardware advance replacement');
    insWarranty.run(5, 'HP Care Pack', '2022-08-11', '2025-08-11', 'Expired', 'Standard fuser & roller kit excluded');

    const insMaint = db.prepare(
      'INSERT INTO maintenance (asset_id, technician_id, maintenance_date, description, cost, service_type, vendor_name) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insMaint.run(3, 1, '2026-11-28', 'Workstation NVMe controller diagnostic & thermal paste replacement', 145.5, 'Corrective', 'Dell ProSupport Center');
    insMaint.run(5, 3, '2026-10-14', 'Fuser assembly failure evaluation; awaiting replacement decision', 85.0, 'Corrective', 'PrintCare Authorized');
    insMaint.run(1, 1, '2026-09-04', 'Annual BIOS firmware audit and battery health check', 0.0, 'Warranty', 'Lenovo Premier Support');
    insMaint.run(4, 2, '2026-08-18', 'Switch SFP+ uplink module inspection & IOS security patch', 60.0, 'Preventive', 'NetOps Internal');

    const insDisposal = db.prepare(
      'INSERT INTO asset_disposal (asset_id, disposal_date, reason, disposal_type, remarks) VALUES (?, ?, ?, ?, ?)'
    );
    insDisposal.run(7, '2025-02-10', 'End of 4-year depreciation cycle; motherboard fault', 'Certified E-Waste Recycle', 'Data wiped per NIST 800-88 standard');

    const insTicket = db.prepare(
      'INSERT INTO ticket (emp_id, category_id, asset_id, technician_id, priority, status, create_date, issue_description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insTicket.run(1, 2, 3, 1, 'High', 'In Progress', '2026-11-27', 'Build workstation reboots under heavy container compilation load');
    insTicket.run(5, 4, 5, 3, 'Medium', 'Open', '2026-12-03', 'Finance laser printer jamming on duplex tray 2');
    insTicket.run(2, 1, 2, 1, 'Low', 'Resolved', '2026-11-18', 'USB-C dock external display flickering at 60Hz');
    insTicket.run(3, 3, 4, 2, 'Critical', 'Closed', '2026-10-29', 'Core switch VLAN trunk port packet drops on Floor 2');

    const insHist = db.prepare(
      'INSERT INTO ticket_status_history (ticket_id, status, change_date, changed_by, remarks) VALUES (?, ?, ?, ?, ?)'
    );
    insHist.run(1, 'Open', '2026-11-27 09:15:00', 'Gagan Dakholkar', 'Submitted via IT Operations portal');
    insHist.run(1, 'In Progress', '2026-11-27 10:02:00', 'Vikram Joshi', 'Assigned to thermal & workstation bench');
    insHist.run(2, 'Open', '2026-12-03 14:20:00', 'Poonam Gade', 'Paper feed roller inspection requested');
    insHist.run(3, 'Open', '2026-11-18 11:10:00', 'Digambar Mane', 'Display output issue reported');
    insHist.run(3, 'In Progress', '2026-11-18 11:45:00', 'Vikram Joshi', 'Replaced Thunderbolt cable and updated firmware');
    insHist.run(3, 'Resolved', '2026-11-18 15:30:00', 'Vikram Joshi', 'Verified 4K 60Hz stability');
    insHist.run(4, 'Open', '2026-10-29 08:05:00', 'Yash Patil', 'Packet loss spike detected');
    insHist.run(4, 'In Progress', '2026-10-29 08:12:00', 'Sneha Deshmukh', 'Swapped SFP+ optic transceiver');
    insHist.run(4, 'Resolved', '2026-10-29 09:10:00', 'Sneha Deshmukh', 'Zero packet loss over 45m soak test');
    insHist.run(4, 'Closed', '2026-10-30 10:00:00', 'Yash Patil', 'Confirmed stable and closed');

    const insLic = db.prepare(
      'INSERT INTO software_license (software_name, provider_name, lic_key, purchase_date, expiry_date, total_licenses, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insLic.run('Microsoft Office 365 E3', 'Microsoft', 'MS365-ENT-8842-XK91', '2026-01-15', '2027-01-15', 25, 'Active');
    insLic.run('Adobe Photoshop Creative Cloud', 'Adobe', 'ADBE-CCPS-4410-ZQ22', '2026-02-01', '2027-02-01', 6, 'Active');
    insLic.run('Antivirus Total Security', 'Bitdefender GravityZone', 'BDGZ-SEC-9920-LM77', '2026-01-01', '2026-12-30', 50, 'Expiring Soon');
    insLic.run('Zoom Pro Enterprise', 'Zoom Video', 'ZOOM-PRO-3319-VN04', '2026-04-10', '2027-04-10', 15, 'Active');

    const insSoftAssign = db.prepare(
      'INSERT INTO software_assignment (lic_id, emp_id, asset_id, assign_date, unassign_date) VALUES (?, ?, ?, ?, ?)'
    );
    insSoftAssign.run(1, 1, 1, '2026-01-20', null);
    insSoftAssign.run(1, 2, 2, '2026-01-20', null);
    insSoftAssign.run(2, 4, 6, '2026-02-10', null);
    insSoftAssign.run(3, 1, 1, '2026-01-05', null);
    insSoftAssign.run(3, 2, 2, '2026-01-05', null);
    insSoftAssign.run(4, 5, 1, '2026-04-12', null);
  });
}

export function logAudit(db: DatabaseSync, actor: string, action: string, outcome: string, detail: string): void {
  const clean = (s: string) => s.replace(/[\r\n\t]+/g, ' ').slice(0, 255);
  db.prepare(
    'INSERT INTO security_audit_log (actor, action, outcome, detail, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(clean(actor), clean(action), clean(outcome), clean(detail), new Date().toISOString());
}
