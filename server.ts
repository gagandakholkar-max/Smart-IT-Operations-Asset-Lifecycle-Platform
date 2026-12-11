import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  type AuthenticatedRequest,
  hashPassword,
  issueSessionToken,
  requireAuth,
  verifyPassword,
  verifyPlaintextConstantTime,
  verifySessionToken,
} from './server/auth.ts';
import { getDb, logAudit, runInTransaction } from './server/db.ts';
import {
  ASSET_STATUSES,
  SERVICE_TYPES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  USER_ROLES,
  ValidationError,
  optionalPositiveInt,
  optionalText,
  requireEmail,
  requireEnum,
  requireIsoDate,
  requireLicenseKey,
  requireNonNegativeAmount,
  requirePhone,
  requirePositiveInt,
  requireSafeName,
  requireText,
} from './server/validators.ts';

const PORT = Number(process.env.PORT) || 3000;
const JAVA_CORE_DIR = path.resolve(process.cwd(), 'java-core');

function parsePositiveIntParam(raw: string | string[] | undefined, field: string): number {
  const str = Array.isArray(raw) ? raw[0] : raw;
  return requirePositiveInt(Number(str), field);
}

function collectJavaFiles(dir: string, baseDir: string): Array<{ path: string; size: number }> {
  const results: Array<{ path: string; size: number }> = [];
  if (!fs.existsSync(dir)) {
    return results;
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.resolve(dir, entry.name);
    if (!full.startsWith(baseDir + path.sep)) {
      continue;
    }
    if (entry.isDirectory()) {
      results.push(...collectJavaFiles(full, baseDir));
    } else if (entry.isFile() && /\.(java|sql|md)$/i.test(entry.name)) {
      const stat = fs.statSync(full);
      results.push({
        path: path.relative(baseDir, full).replace(/\\/g, '/'),
        size: stat.size,
      });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

async function startServer(): Promise<void> {
  const db = getDb();
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ==========================================
  // AUTHENTICATION & RBAC ROUTES
  // ==========================================

  app.get('/api/auth/status', (req: Request, res: Response) => {
    const adminRow = db.prepare("SELECT user_id, username FROM platform_user WHERE role = 'ADMIN' LIMIT 1").get() as
      | { user_id: number; username: string }
      | undefined;
    const envPasscodeActive = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const usersCount = (db.prepare('SELECT COUNT(*) AS cnt FROM platform_user').get() as { cnt: number }).cnt;

    let currentPrincipal = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      currentPrincipal = verifySessionToken(authHeader.slice(7).trim());
    }

    res.json({
      adminClaimed: Boolean(adminRow),
      envPasscodeActive,
      userCount: usersCount,
      principal: currentPrincipal,
    });
  });

  app.post('/api/auth/claim-admin', (req: Request, res: Response) => {
    try {
      const envPasscode = process.env.ADMIN_PASSCODE?.trim();
      if (envPasscode) {
        res.status(409).json({ error: 'Admin passcode is managed via server environment configuration.' });
        return;
      }

      const username = requireSafeName(req.body?.username || 'admin', 'Username').toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (password.length < 8 || password.length > 128) {
        throw new ValidationError('Admin password must be between 8 and 128 characters.');
      }

      const { saltHex, hashHex } = hashPassword(password);

      const created = runInTransaction(db, () => {
        const existingAdmin = db.prepare("SELECT user_id FROM platform_user WHERE role = 'ADMIN' LIMIT 1").get();
        if (existingAdmin) {
          throw new ConflictError('An Admin account has already been claimed. Please sign in.');
        }

        const result = db
          .prepare(
            'INSERT INTO platform_user (username, role, password_salt, password_hash, employee_id, created_at) VALUES (?, ?, ?, ?, NULL, ?)'
          )
          .run(username, 'ADMIN', saltHex, hashHex, new Date().toISOString());

        logAudit(db, username, 'CLAIM_ADMIN', 'SUCCESS', 'Initial Admin credential claimed');
        return Number(result.lastInsertRowid);
      });

      const token = issueSessionToken({ userId: created, username, role: 'ADMIN', employeeId: null });
      res.status(201).json({
        token,
        principal: { userId: created, username, role: 'ADMIN', employeeId: null },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    try {
      const username = requireText(req.body?.username, 'Username', 100).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!password) {
        throw new ValidationError('Password is required.');
      }

      const envPasscode = process.env.ADMIN_PASSCODE?.trim();
      if (envPasscode && username === 'admin' && verifyPlaintextConstantTime(password, envPasscode)) {
        const token = issueSessionToken({ userId: 0, username: 'admin', role: 'ADMIN', employeeId: null });
        logAudit(db, 'admin', 'LOGIN', 'SUCCESS', 'Authenticated via server ADMIN_PASSCODE');
        res.json({
          token,
          principal: { userId: 0, username: 'admin', role: 'ADMIN', employeeId: null },
        });
        return;
      }

      const user = db
        .prepare('SELECT user_id, username, role, password_salt, password_hash, employee_id FROM platform_user WHERE username = ?')
        .get(username) as
        | {
            user_id: number;
            username: string;
            role: 'ADMIN' | 'TECHNICIAN' | 'EMPLOYEE';
            password_salt: string;
            password_hash: string;
            employee_id: number | null;
          }
        | undefined;

      if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) {
        logAudit(db, username, 'LOGIN', 'DENIED', 'Invalid credentials');
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      const token = issueSessionToken({
        userId: user.user_id,
        username: user.username,
        role: user.role,
        employeeId: user.employee_id,
      });
      logAudit(db, user.username, 'LOGIN', 'SUCCESS', `Signed in as ${user.role}`);
      res.json({
        token,
        principal: {
          userId: user.user_id,
          username: user.username,
          role: user.role,
          employeeId: user.employee_id,
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/auth/users', requireAuth(['ADMIN']), (_req: AuthenticatedRequest, res: Response) => {
    const users = db
      .prepare(
        `SELECT u.user_id, u.username, u.role, u.employee_id, u.created_at, e.employee_name
         FROM platform_user u
         LEFT JOIN employee e ON u.employee_id = e.employee_id
         ORDER BY u.user_id ASC`
      )
      .all();
    res.json({ users });
  });

  app.post('/api/auth/users', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const username = requireSafeName(req.body?.username, 'Username').toLowerCase();
      const role = requireEnum(req.body?.role, USER_ROLES, 'Role');
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const employeeId = optionalPositiveInt(req.body?.employeeId, 'Employee ID');
      if (password.length < 8 || password.length > 128) {
        throw new ValidationError('Password must be between 8 and 128 characters.');
      }

      const { saltHex, hashHex } = hashPassword(password);
      const result = db
        .prepare(
          'INSERT INTO platform_user (username, role, password_salt, password_hash, employee_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(username, role, saltHex, hashHex, employeeId, new Date().toISOString());

      logAudit(db, req.principal!.username, 'PROVISION_USER', 'SUCCESS', `username=${username} role=${role}`);
      res.status(201).json({ userId: Number(result.lastInsertRowid), username, role });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ==========================================
  // OVERVIEW & ANALYTICS READ ROUTES
  // ==========================================

  app.get('/api/overview', (_req: Request, res: Response) => {
    const assetCounts = db
      .prepare('SELECT status, COUNT(*) AS count FROM asset GROUP BY status')
      .all() as Array<{ status: string; count: number }>;

    const ticketCounts = db
      .prepare('SELECT status, COUNT(*) AS count FROM ticket GROUP BY status')
      .all() as Array<{ status: string; count: number }>;

    const totalAssets = assetCounts.reduce((acc, r) => acc + r.count, 0);
    const totalMaintenanceCostRow = db
      .prepare('SELECT COALESCE(SUM(cost), 0) AS totalCost, COUNT(*) AS count FROM maintenance')
      .get() as { totalCost: number; count: number };

    const activeLicensesRow = db
      .prepare('SELECT COUNT(*) AS count, COALESCE(SUM(total_licenses), 0) AS seats FROM software_license')
      .get() as { count: number; seats: number };

    const usedSeatsRow = db
      .prepare('SELECT COUNT(*) AS usedSeats FROM software_assignment WHERE unassign_date IS NULL')
      .get() as { usedSeats: number };

    const costByDepartment = db
      .prepare(
        `SELECT d.department_id, d.department_name,
                COUNT(DISTINCT aa.asset_id) AS assigned_assets,
                COALESCE(SUM(m.cost), 0) AS maintenance_cost
         FROM department d
         LEFT JOIN employee e ON e.dept_id = d.department_id
         LEFT JOIN asset_assignment aa ON aa.emp_id = e.employee_id AND aa.return_date IS NULL
         LEFT JOIN maintenance m ON m.asset_id = aa.asset_id
         GROUP BY d.department_id, d.department_name
         ORDER BY maintenance_cost DESC, d.department_name ASC`
      )
      .all();

    const failingCategories = db
      .prepare(
        `SELECT c.category_name,
                COUNT(DISTINCT t.ticket_id) AS ticket_count,
                COALESCE(SUM(m.cost), 0) AS repair_cost
         FROM asset_category c
         LEFT JOIN ticket t ON t.category_id = c.category_id
         LEFT JOIN asset a ON a.category_id = c.category_id
         LEFT JOIN maintenance m ON m.asset_id = a.asset_id
         GROUP BY c.category_id, c.category_name
         ORDER BY ticket_count DESC, repair_cost DESC`
      )
      .all();

    const expiringWarranties = db
      .prepare(
        `SELECT w.warranty_id, w.asset_id, a.asset_name, w.provider_name, w.end_date, w.status
         FROM warranty w
         INNER JOIN asset a ON w.asset_id = a.asset_id
         WHERE w.status IN ('Expiring Soon', 'Expired')
            OR date(w.end_date) <= date('now', '+60 days')
         ORDER BY w.end_date ASC
         LIMIT 6`
      )
      .all();

    const expiringLicenses = db
      .prepare(
        `SELECT l.license_id, l.software_name, l.provider_name, l.expiry_date, l.status, l.total_licenses,
                (SELECT COUNT(*) FROM software_assignment sa WHERE sa.lic_id = l.license_id AND sa.unassign_date IS NULL) AS assigned_seats
         FROM software_license l
         WHERE l.status IN ('Expiring Soon', 'Expired')
            OR date(l.expiry_date) <= date('now', '+60 days')
         ORDER BY l.expiry_date ASC
         LIMIT 6`
      )
      .all();

    const recentAudit = db
      .prepare('SELECT audit_id, actor, action, outcome, detail, created_at FROM security_audit_log ORDER BY audit_id DESC LIMIT 12')
      .all();

    res.json({
      kpis: {
        totalAssets,
        assetCounts,
        ticketCounts,
        totalMaintenanceCost: Number(totalMaintenanceCostRow.totalCost.toFixed(2)),
        maintenanceCount: totalMaintenanceCostRow.count,
        licenseCount: activeLicensesRow.count,
        totalSeats: activeLicensesRow.seats,
        usedSeats: usedSeatsRow.usedSeats,
      },
      costByDepartment,
      failingCategories,
      expiringWarranties,
      expiringLicenses,
      recentAudit,
    });
  });

  // ==========================================
  // CORE MODULE: DEPARTMENTS, EMPLOYEES, CATEGORIES, ASSETS
  // ==========================================

  app.get('/api/master', (_req: Request, res: Response) => {
    const departments = db
      .prepare(
        `SELECT d.*, COUNT(e.employee_id) AS employee_count
         FROM department d
         LEFT JOIN employee e ON e.dept_id = d.department_id
         GROUP BY d.department_id
         ORDER BY d.department_id ASC`
      )
      .all();

    const employees = db
      .prepare(
        `SELECT e.*, d.department_name, d.location,
                (SELECT COUNT(*) FROM asset_assignment aa WHERE aa.emp_id = e.employee_id AND aa.return_date IS NULL) AS active_assets,
                (SELECT COUNT(*) FROM ticket t WHERE t.emp_id = e.employee_id AND t.status IN ('Open', 'In Progress')) AS open_tickets
         FROM employee e
         INNER JOIN department d ON e.dept_id = d.department_id
         ORDER BY e.employee_id ASC`
      )
      .all();

    const categories = db
      .prepare(
        `SELECT c.*, COUNT(a.asset_id) AS asset_count
         FROM asset_category c
         LEFT JOIN asset a ON a.category_id = c.category_id
         GROUP BY c.category_id
         ORDER BY c.category_id ASC`
      )
      .all();

    const technicians = db
      .prepare(
        `SELECT t.*,
                (SELECT COUNT(*) FROM ticket tk WHERE tk.technician_id = t.technician_id AND tk.status IN ('Open', 'In Progress')) AS active_tickets,
                (SELECT COUNT(*) FROM maintenance m WHERE m.technician_id = t.technician_id) AS completed_repairs
         FROM technician t
         ORDER BY t.technician_id ASC`
      )
      .all();

    res.json({ departments, employees, categories, technicians });
  });

  app.post('/api/departments', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const name = requireSafeName(req.body?.department_name, 'Department name');
      const location = requireText(req.body?.location, 'Location', 100);
      const managerName = requireSafeName(req.body?.manager_name, 'Manager name');

      const result = db
        .prepare('INSERT INTO department (department_name, location, manager_name) VALUES (?, ?, ?)')
        .run(name, location, managerName);

      logAudit(db, req.principal!.username, 'CREATE_DEPARTMENT', 'SUCCESS', `department=${name}`);
      res.status(201).json({ department_id: Number(result.lastInsertRowid) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/employees', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const name = requireSafeName(req.body?.employee_name, 'Employee name');
      const designation = requireText(req.body?.designation, 'Designation', 100);
      const email = requireEmail(req.body?.email_id);
      const deptId = requirePositiveInt(req.body?.dept_id, 'Department');

      const dept = db.prepare('SELECT department_id FROM department WHERE department_id = ?').get(deptId);
      if (!dept) {
        throw new ValidationError('Selected department does not exist.');
      }

      const result = db
        .prepare('INSERT INTO employee (employee_name, designation, email_id, dept_id) VALUES (?, ?, ?, ?)')
        .run(name, designation, email, deptId);

      logAudit(db, req.principal!.username, 'CREATE_EMPLOYEE', 'SUCCESS', `employee=${name}`);
      res.status(201).json({ employee_id: Number(result.lastInsertRowid) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/technicians', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const name = requireSafeName(req.body?.technician_name, 'Technician name');
      const specialization = requireText(req.body?.specialization, 'Specialization', 100);
      const email = requireEmail(req.body?.email);
      const phone = requirePhone(req.body?.phone);

      const result = db
        .prepare('INSERT INTO technician (technician_name, specialization, email, phone) VALUES (?, ?, ?, ?)')
        .run(name, specialization, email, phone);

      logAudit(db, req.principal!.username, 'CREATE_TECHNICIAN', 'SUCCESS', `technician=${name}`);
      res.status(201).json({ technician_id: Number(result.lastInsertRowid) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/assets', (_req: Request, res: Response) => {
    const assets = db
      .prepare(
        `SELECT a.*, c.category_name,
                aa.assignment_id AS active_assignment_id,
                aa.assign_date AS assigned_date,
                e.employee_id AS assigned_employee_id,
                e.employee_name AS assigned_employee_name,
                d.department_name AS assigned_department_name,
                (SELECT COALESCE(SUM(m.cost), 0) FROM maintenance m WHERE m.asset_id = a.asset_id) AS total_maintenance_cost,
                (SELECT COUNT(*) FROM ticket t WHERE t.asset_id = a.asset_id) AS total_tickets,
                (SELECT w.status FROM warranty w WHERE w.asset_id = a.asset_id ORDER BY w.end_date DESC LIMIT 1) AS warranty_status,
                (SELECT w.end_date FROM warranty w WHERE w.asset_id = a.asset_id ORDER BY w.end_date DESC LIMIT 1) AS warranty_end_date
         FROM asset a
         INNER JOIN asset_category c ON a.category_id = c.category_id
         LEFT JOIN asset_assignment aa ON aa.asset_id = a.asset_id AND aa.return_date IS NULL
         LEFT JOIN employee e ON aa.emp_id = e.employee_id
         LEFT JOIN department d ON e.dept_id = d.department_id
         ORDER BY a.asset_id DESC`
      )
      .all();

    res.json({ assets });
  });

  app.get('/api/assets/:id/lifecycle', (req: Request, res: Response) => {
    try {
      const assetId = parsePositiveIntParam(req.params.id, 'Asset ID');
      const asset = db
        .prepare(
          `SELECT a.*, c.category_name
           FROM asset a
           INNER JOIN asset_category c ON a.category_id = c.category_id
           WHERE a.asset_id = ?`
        )
        .get(assetId);

      if (!asset) {
        res.status(404).json({ error: `Asset #${assetId} not found.` });
        return;
      }

      const assignments = db
        .prepare(
          `SELECT aa.*, e.employee_name, e.designation, d.department_name
           FROM asset_assignment aa
           INNER JOIN employee e ON aa.emp_id = e.employee_id
           INNER JOIN department d ON e.dept_id = d.department_id
           WHERE aa.asset_id = ?
           ORDER BY aa.assign_date DESC, aa.assignment_id DESC`
        )
        .all(assetId);

      const warranties = db
        .prepare('SELECT * FROM warranty WHERE asset_id = ? ORDER BY end_date DESC')
        .all(assetId);

      const maintenance = db
        .prepare(
          `SELECT m.*, t.technician_name
           FROM maintenance m
           LEFT JOIN technician t ON m.technician_id = t.technician_id
           WHERE m.asset_id = ?
           ORDER BY m.maintenance_date DESC, m.maintenance_id DESC`
        )
        .all(assetId);

      const tickets = db
        .prepare(
          `SELECT tk.*, e.employee_name, t.technician_name
           FROM ticket tk
           INNER JOIN employee e ON tk.emp_id = e.employee_id
           LEFT JOIN technician t ON tk.technician_id = t.technician_id
           WHERE tk.asset_id = ?
           ORDER BY tk.create_date DESC, tk.ticket_id DESC`
        )
        .all(assetId);

      const software = db
        .prepare(
          `SELECT sa.*, l.software_name, l.expiry_date, e.employee_name
           FROM software_assignment sa
           INNER JOIN software_license l ON sa.lic_id = l.license_id
           INNER JOIN employee e ON sa.emp_id = e.employee_id
           WHERE sa.asset_id = ?
           ORDER BY sa.assign_date DESC`
        )
        .all(assetId);

      const disposal = db.prepare('SELECT * FROM asset_disposal WHERE asset_id = ?').get(assetId) || null;

      res.json({ asset, assignments, warranties, maintenance, tickets, software, disposal });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/assets', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const assetName = requireSafeName(req.body?.asset_name, 'Asset name');
      const categoryId = requirePositiveInt(req.body?.category_id, 'Category');
      const purchaseDate = requireIsoDate(req.body?.purchase_date, 'Purchase');
      const status = req.body?.status
        ? requireEnum(req.body.status, ASSET_STATUSES, 'Asset status')
        : 'Available';

      const cat = db.prepare('SELECT category_id FROM asset_category WHERE category_id = ?').get(categoryId);
      if (!cat) {
        throw new ValidationError('Selected asset category does not exist.');
      }

      const result = db
        .prepare('INSERT INTO asset (asset_name, category_id, purchase_date, status) VALUES (?, ?, ?, ?)')
        .run(assetName, categoryId, purchaseDate, status);

      const assetId = Number(result.lastInsertRowid);
      logAudit(db, req.principal!.username, 'REGISTER_ASSET', 'SUCCESS', `assetId=${assetId} name=${assetName}`);
      res.status(201).json({ asset_id: assetId });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ==========================================
  // LIFECYCLE MODULE: ASSIGN, RETURN, WARRANTY, MAINTENANCE, DISPOSAL
  // ==========================================

  app.post('/api/assets/:id/assign', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const assetId = parsePositiveIntParam(req.params.id, 'Asset ID');
      const empId = requirePositiveInt(req.body?.emp_id, 'Employee');
      const assignDate = requireIsoDate(req.body?.assign_date, 'Assign');

      const assignmentId = runInTransaction(db, () => {
        const asset = db.prepare('SELECT asset_id, status FROM asset WHERE asset_id = ?').get(assetId) as
          | { asset_id: number; status: string }
          | undefined;
        if (!asset) {
          throw new NotFoundError(`Asset #${assetId} not found.`);
        }
        if (asset.status !== 'Available') {
          throw new ConflictError(`Asset #${assetId} cannot be assigned while status is "${asset.status}".`);
        }

        const emp = db.prepare('SELECT employee_id FROM employee WHERE employee_id = ?').get(empId);
        if (!emp) {
          throw new ValidationError('Selected employee does not exist.');
        }

        const ins = db
          .prepare('INSERT INTO asset_assignment (emp_id, asset_id, assign_date, return_date) VALUES (?, ?, ?, NULL)')
          .run(empId, assetId, assignDate);

        db.prepare("UPDATE asset SET status = 'Assigned' WHERE asset_id = ?").run(assetId);
        logAudit(db, req.principal!.username, 'ASSIGN_ASSET', 'SUCCESS', `assetId=${assetId} empId=${empId}`);
        return Number(ins.lastInsertRowid);
      });

      res.status(201).json({ assignment_id: assignmentId });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/assignments/:id/return', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const assignmentId = parsePositiveIntParam(req.params.id, 'Assignment ID');
      const returnDate = requireIsoDate(req.body?.return_date, 'Return');

      runInTransaction(db, () => {
        const assign = db
          .prepare('SELECT assignment_id, asset_id, return_date FROM asset_assignment WHERE assignment_id = ?')
          .get(assignmentId) as { assignment_id: number; asset_id: number; return_date: string | null } | undefined;

        if (!assign) {
          throw new NotFoundError('Assignment record not found.');
        }
        if (assign.return_date !== null) {
          throw new ConflictError('Asset was already returned on this assignment.');
        }

        db.prepare('UPDATE asset_assignment SET return_date = ? WHERE assignment_id = ?').run(returnDate, assignmentId);
        db.prepare("UPDATE asset SET status = 'Available' WHERE asset_id = ?").run(assign.asset_id);
        logAudit(db, req.principal!.username, 'RETURN_ASSET', 'SUCCESS', `assignmentId=${assignmentId}`);
      });

      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/warranties', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const assetId = requirePositiveInt(req.body?.asset_id, 'Asset');
      const providerName = requireSafeName(req.body?.provider_name, 'Provider name');
      const startingDate = requireIsoDate(req.body?.starting_date, 'Start');
      const endDate = requireIsoDate(req.body?.end_date, 'End');
      const tc = optionalText(req.body?.t_c, 'Terms & conditions', 255);

      if (endDate < startingDate) {
        throw new ValidationError('Warranty end date cannot precede start date.');
      }

      const today = new Date().toISOString().slice(0, 10);
      const status = endDate < today ? 'Expired' : 'Active';

      const result = db
        .prepare(
          'INSERT INTO warranty (asset_id, provider_name, starting_date, end_date, status, t_c) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(assetId, providerName, startingDate, endDate, status, tc);

      logAudit(db, req.principal!.username, 'ADD_WARRANTY', 'SUCCESS', `assetId=${assetId} provider=${providerName}`);
      res.status(201).json({ warranty_id: Number(result.lastInsertRowid) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/maintenance', (_req: Request, res: Response) => {
    const records = db
      .prepare(
        `SELECT m.*, a.asset_name, a.status AS asset_status, t.technician_name
         FROM maintenance m
         INNER JOIN asset a ON m.asset_id = a.asset_id
         LEFT JOIN technician t ON m.technician_id = t.technician_id
         ORDER BY m.maintenance_date DESC, m.maintenance_id DESC`
      )
      .all();
    res.json({ records });
  });

  app.post('/api/maintenance', requireAuth(['ADMIN', 'TECHNICIAN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const assetId = requirePositiveInt(req.body?.asset_id, 'Asset');
      const technicianId = optionalPositiveInt(req.body?.technician_id, 'Technician');
      const maintenanceDate = requireIsoDate(req.body?.maintenance_date, 'Maintenance');
      const description = requireText(req.body?.description, 'Description', 255);
      const cost = requireNonNegativeAmount(req.body?.cost, 'Maintenance cost');
      const serviceType = requireEnum(req.body?.service_type, SERVICE_TYPES, 'Service type');
      const vendorName = requireText(req.body?.vendor_name, 'Vendor name', 100);
      const nextAssetStatus = req.body?.mark_available ? 'Available' : 'Under Maintenance';

      const maintenanceId = runInTransaction(db, () => {
        const asset = db.prepare('SELECT asset_id, status FROM asset WHERE asset_id = ?').get(assetId) as
          | { asset_id: number; status: string }
          | undefined;
        if (!asset) {
          throw new NotFoundError(`Asset #${assetId} not found.`);
        }
        if (asset.status === 'Disposed') {
          throw new ConflictError('Cannot log maintenance for a disposed asset.');
        }

        const ins = db
          .prepare(
            'INSERT INTO maintenance (asset_id, technician_id, maintenance_date, description, cost, service_type, vendor_name) VALUES (?, ?, ?, ?, ?, ?, ?)'
          )
          .run(assetId, technicianId, maintenanceDate, description, cost, serviceType, vendorName);

        db.prepare('UPDATE asset SET status = ? WHERE asset_id = ?').run(nextAssetStatus, assetId);
        logAudit(db, req.principal!.username, 'LOG_MAINTENANCE', 'SUCCESS', `assetId=${assetId} cost=${cost}`);
        return Number(ins.lastInsertRowid);
      });

      res.status(201).json({ maintenance_id: maintenanceId });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/assets/:id/complete-maintenance', requireAuth(['ADMIN', 'TECHNICIAN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const assetId = parsePositiveIntParam(req.params.id, 'Asset ID');
      const targetStatus = req.body?.status === 'Damaged' ? 'Damaged' : 'Available';

      runInTransaction(db, () => {
        const asset = db.prepare('SELECT asset_id, status FROM asset WHERE asset_id = ?').get(assetId) as
          | { asset_id: number; status: string }
          | undefined;
        if (!asset) {
          throw new NotFoundError(`Asset #${assetId} not found.`);
        }
        if (asset.status === 'Disposed') {
          throw new ConflictError('Disposed assets cannot change status.');
        }
        db.prepare('UPDATE asset SET status = ? WHERE asset_id = ?').run(targetStatus, assetId);
        logAudit(db, req.principal!.username, 'COMPLETE_MAINTENANCE', 'SUCCESS', `assetId=${assetId} status=${targetStatus}`);
      });

      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/assets/:id/dispose', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const assetId = parsePositiveIntParam(req.params.id, 'Asset ID');
      const disposalDate = requireIsoDate(req.body?.disposal_date, 'Disposal');
      const reason = requireText(req.body?.reason, 'Disposal reason', 255);
      const disposalType = requireText(req.body?.disposal_type || 'Retired', 'Disposal type', 50);
      const remarks = optionalText(req.body?.remarks, 'Remarks', 255);

      const disposalId = runInTransaction(db, () => {
        const asset = db.prepare('SELECT asset_id, status FROM asset WHERE asset_id = ?').get(assetId) as
          | { asset_id: number; status: string }
          | undefined;
        if (!asset) {
          throw new NotFoundError(`Asset #${assetId} not found.`);
        }
        if (asset.status === 'Disposed') {
          throw new ConflictError('Asset is already disposed.');
        }
        if (asset.status === 'Assigned') {
          throw new ConflictError('Asset must be returned before disposal.');
        }

        const ins = db
          .prepare(
            'INSERT INTO asset_disposal (asset_id, disposal_date, reason, disposal_type, remarks) VALUES (?, ?, ?, ?, ?)'
          )
          .run(assetId, disposalDate, reason, disposalType, remarks);

        db.prepare("UPDATE asset SET status = 'Disposed' WHERE asset_id = ?").run(assetId);
        logAudit(db, req.principal!.username, 'DISPOSE_ASSET', 'SUCCESS', `assetId=${assetId}`);
        return Number(ins.lastInsertRowid);
      });

      res.status(201).json({ disposal_id: disposalId });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ==========================================
  // SUPPORT MODULE: TICKETS & STATUS HISTORY
  // ==========================================

  app.get('/api/tickets', (_req: Request, res: Response) => {
    const tickets = db
      .prepare(
        `SELECT tk.*, e.employee_name, e.email_id, d.department_name,
                c.category_name, a.asset_name, t.technician_name
         FROM ticket tk
         INNER JOIN employee e ON tk.emp_id = e.employee_id
         INNER JOIN department d ON e.dept_id = d.department_id
         INNER JOIN asset_category c ON tk.category_id = c.category_id
         LEFT JOIN asset a ON tk.asset_id = a.asset_id
         LEFT JOIN technician t ON tk.technician_id = t.technician_id
         ORDER BY tk.ticket_id DESC`
      )
      .all();

    res.json({ tickets });
  });

  app.get('/api/tickets/:id/history', (req: Request, res: Response) => {
    try {
      const ticketId = parsePositiveIntParam(req.params.id, 'Ticket ID');
      const history = db
        .prepare('SELECT * FROM ticket_status_history WHERE ticket_id = ? ORDER BY change_date ASC, history_id ASC')
        .all(ticketId);
      res.json({ history });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/tickets', requireAuth(['ADMIN', 'TECHNICIAN', 'EMPLOYEE']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const empId = requirePositiveInt(req.body?.emp_id, 'Employee');
      const categoryId = requirePositiveInt(req.body?.category_id, 'Category');
      const assetId = optionalPositiveInt(req.body?.asset_id, 'Asset');
      const priority = requireEnum(req.body?.priority, TICKET_PRIORITIES, 'Priority');
      const issueDescription = requireText(req.body?.issue_description, 'Issue description', 255);
      const createDate = new Date().toISOString().slice(0, 10);

      const ticketId = runInTransaction(db, () => {
        const ins = db
          .prepare(
            "INSERT INTO ticket (emp_id, category_id, asset_id, technician_id, priority, status, create_date, issue_description) VALUES (?, ?, ?, NULL, ?, 'Open', ?, ?)"
          )
          .run(empId, categoryId, assetId, priority, createDate, issueDescription);

        const newId = Number(ins.lastInsertRowid);
        db.prepare(
          "INSERT INTO ticket_status_history (ticket_id, status, change_date, changed_by, remarks) VALUES (?, 'Open', ?, ?, ?)"
        ).run(newId, new Date().toISOString().replace('T', ' ').slice(0, 19), req.principal!.username, 'Ticket submitted via IT Operations portal');

        logAudit(db, req.principal!.username, 'RAISE_TICKET', 'SUCCESS', `ticketId=${newId} priority=${priority}`);
        return newId;
      });

      res.status(201).json({ ticket_id: ticketId });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/tickets/:id/status', requireAuth(['ADMIN', 'TECHNICIAN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const ticketId = parsePositiveIntParam(req.params.id, 'Ticket ID');
      const nextStatus = requireEnum(req.body?.status, TICKET_STATUSES, 'Ticket status');
      const technicianId = optionalPositiveInt(req.body?.technician_id, 'Technician');
      const remarks = requireText(req.body?.remarks || `Status changed to ${nextStatus}`, 'Remarks', 255);

      runInTransaction(db, () => {
        const existing = db.prepare('SELECT ticket_id, technician_id FROM ticket WHERE ticket_id = ?').get(ticketId) as
          | { ticket_id: number; technician_id: number | null }
          | undefined;
        if (!existing) {
          throw new NotFoundError(`Ticket #${ticketId} not found.`);
        }

        const resolvedTechId = technicianId ?? existing.technician_id;
        db.prepare('UPDATE ticket SET status = ?, technician_id = ? WHERE ticket_id = ?').run(nextStatus, resolvedTechId, ticketId);

        db.prepare(
          'INSERT INTO ticket_status_history (ticket_id, status, change_date, changed_by, remarks) VALUES (?, ?, ?, ?, ?)'
        ).run(ticketId, nextStatus, new Date().toISOString().replace('T', ' ').slice(0, 19), req.principal!.username, remarks);

        logAudit(db, req.principal!.username, 'UPDATE_TICKET', 'SUCCESS', `ticketId=${ticketId} status=${nextStatus}`);
      });

      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ==========================================
  // SOFTWARE MODULE: LICENSES & 3-WAY ASSIGNMENTS
  // ==========================================

  app.get('/api/licenses', (_req: Request, res: Response) => {
    const licenses = db
      .prepare(
        `SELECT l.*,
                (SELECT COUNT(*) FROM software_assignment sa WHERE sa.lic_id = l.license_id AND sa.unassign_date IS NULL) AS used_seats
         FROM software_license l
         ORDER BY l.license_id DESC`
      )
      .all();

    const assignments = db
      .prepare(
        `SELECT sa.*, l.software_name, l.expiry_date, e.employee_name, a.asset_name
         FROM software_assignment sa
         INNER JOIN software_license l ON sa.lic_id = l.license_id
         INNER JOIN employee e ON sa.emp_id = e.employee_id
         INNER JOIN asset a ON sa.asset_id = a.asset_id
         ORDER BY sa.soft_assignment_id DESC`
      )
      .all();

    res.json({ licenses, assignments });
  });

  app.post('/api/licenses', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const softwareName = requireSafeName(req.body?.software_name, 'Software name');
      const providerName = requireSafeName(req.body?.provider_name, 'Provider name');
      const licKey = requireLicenseKey(req.body?.lic_key);
      const purchaseDate = requireIsoDate(req.body?.purchase_date, 'Purchase');
      const expiryDate = requireIsoDate(req.body?.expiry_date, 'Expiry');
      const totalLicenses = requirePositiveInt(req.body?.total_licenses, 'Total seats');

      if (expiryDate < purchaseDate) {
        throw new ValidationError('Expiry date cannot precede purchase date.');
      }

      const result = db
        .prepare(
          "INSERT INTO software_license (software_name, provider_name, lic_key, purchase_date, expiry_date, total_licenses, status) VALUES (?, ?, ?, ?, ?, ?, 'Active')"
        )
        .run(softwareName, providerName, licKey, purchaseDate, expiryDate, totalLicenses);

      logAudit(db, req.principal!.username, 'ADD_LICENSE', 'SUCCESS', `software=${softwareName}`);
      res.status(201).json({ license_id: Number(result.lastInsertRowid) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/software-assignments', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const licId = requirePositiveInt(req.body?.lic_id, 'Software license');
      const empId = requirePositiveInt(req.body?.emp_id, 'Employee');
      const assetId = requirePositiveInt(req.body?.asset_id, 'Asset');
      const assignDate = requireIsoDate(req.body?.assign_date, 'Assign');

      const assignmentId = runInTransaction(db, () => {
        const lic = db
          .prepare('SELECT license_id, total_licenses, expiry_date, status FROM software_license WHERE license_id = ?')
          .get(licId) as { license_id: number; total_licenses: number; expiry_date: string; status: string } | undefined;

        if (!lic) {
          throw new NotFoundError('Software license not found.');
        }
        const today = new Date().toISOString().slice(0, 10);
        if (lic.status === 'Expired' || lic.expiry_date < today) {
          throw new ConflictError('Cannot assign an expired software license.');
        }

        const used = (
          db.prepare('SELECT COUNT(*) AS cnt FROM software_assignment WHERE lic_id = ? AND unassign_date IS NULL').get(licId) as {
            cnt: number;
          }
        ).cnt;

        if (used >= lic.total_licenses) {
          throw new ConflictError(`All ${lic.total_licenses} license seats are currently allocated.`);
        }

        const asset = db.prepare('SELECT status FROM asset WHERE asset_id = ?').get(assetId) as { status: string } | undefined;
        if (!asset || asset.status === 'Disposed') {
          throw new ConflictError('Cannot install software onto a disposed or missing asset.');
        }

        const ins = db
          .prepare(
            'INSERT INTO software_assignment (lic_id, emp_id, asset_id, assign_date, unassign_date) VALUES (?, ?, ?, ?, NULL)'
          )
          .run(licId, empId, assetId, assignDate);

        logAudit(db, req.principal!.username, 'ASSIGN_SOFTWARE', 'SUCCESS', `licId=${licId} assetId=${assetId}`);
        return Number(ins.lastInsertRowid);
      });

      res.status(201).json({ soft_assignment_id: assignmentId });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/software-assignments/:id/unassign', requireAuth(['ADMIN']), (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parsePositiveIntParam(req.params.id, 'Software assignment ID');
      const unassignDate = new Date().toISOString().slice(0, 10);
      const result = db
        .prepare('UPDATE software_assignment SET unassign_date = ? WHERE soft_assignment_id = ? AND unassign_date IS NULL')
        .run(unassignDate, id);

      if (result.changes === 0) {
        throw new NotFoundError('Active software assignment not found.');
      }

      logAudit(db, req.principal!.username, 'REVOKE_SOFTWARE', 'SUCCESS', `softAssignmentId=${id}`);
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ==========================================
  // CORE JAVA & SQL SOURCE INSPECTOR ROUTES
  // ==========================================

  app.get('/api/java-sources', (_req: Request, res: Response) => {
    const files = collectJavaFiles(JAVA_CORE_DIR, JAVA_CORE_DIR);
    res.json({ files });
  });

  app.get('/api/java-sources/file', (req: Request, res: Response) => {
    const relPath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!relPath) {
      res.status(400).json({ error: 'Missing file path parameter.' });
      return;
    }
    const resolved = path.resolve(JAVA_CORE_DIR, relPath);
    if (!resolved.startsWith(JAVA_CORE_DIR + path.sep) || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.status(404).json({ error: 'Source file not found.' });
      return;
    }
    const content = fs.readFileSync(resolved, 'utf8');
    res.json({ path: relPath, content });
  });

  // ==========================================
  // VITE DEV MIDDLEWARE / PRODUCTION STATIC
  // ==========================================

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err.message);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IT Operations & Asset Lifecycle server running on http://0.0.0.0:${PORT}`);
  });
}

class NotFoundError extends Error {}
class ConflictError extends Error {}

function handleRouteError(res: Response, err: unknown): void {
  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (err instanceof NotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }
  if (err instanceof ConflictError) {
    res.status(409).json({ error: err.message });
    return;
  }
  if (err instanceof Error && /UNIQUE constraint failed/i.test(err.message)) {
    res.status(409).json({ error: 'A record with that unique identifier already exists.' });
    return;
  }
  if (err instanceof Error && /FOREIGN KEY constraint failed/i.test(err.message)) {
    res.status(400).json({ error: 'Referenced relational record does not exist.' });
    return;
  }
  console.error('Route failure:', err);
  res.status(500).json({ error: 'Unable to complete operation.' });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
