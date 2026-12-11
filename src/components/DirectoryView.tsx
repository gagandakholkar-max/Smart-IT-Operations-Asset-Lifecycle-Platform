import { Building2, Shield, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '../api';
import type { Department, Employee, SessionPrincipal, UserRole } from '../types';

interface DirectoryViewProps {
  departments: Department[];
  employees: Employee[];
  principal: SessionPrincipal | null;
  onRefresh: () => Promise<void>;
  onRequireAuth: () => void;
}

interface PlatformAccount {
  user_id: number;
  username: string;
  role: UserRole;
  employee_name: string | null;
  created_at: string;
}

export function DirectoryView({
  departments,
  employees,
  principal,
  onRefresh,
  onRequireAuth,
}: DirectoryViewProps) {
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deptName, setDeptName] = useState('');
  const [deptLoc, setDeptLoc] = useState('');
  const [deptMgr, setDeptMgr] = useState('');

  const [empName, setEmpName] = useState('');
  const [empDesig, setEmpDesig] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empDeptId, setEmpDeptId] = useState<number>(departments[0]?.department_id || 1);

  const [accounts, setAccounts] = useState<PlatformAccount[]>([]);
  const [acctUsername, setAcctUsername] = useState('');
  const [acctRole, setAcctRole] = useState<UserRole>('TECHNICIAN');
  const [acctPassword, setAcctPassword] = useState('');
  const [acctEmpId, setAcctEmpId] = useState<string>('');

  useEffect(() => {
    if (principal?.role === 'ADMIN') {
      apiRequest<{ users: PlatformAccount[] }>('/api/auth/users')
        .then((res) => setAccounts(res.users))
        .catch(() => setAccounts([]));
    } else {
      setAccounts([]);
    }
  }, [principal]);

  async function handleAddDept(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!principal) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/departments', {
        method: 'POST',
        body: JSON.stringify({
          department_name: deptName,
          location: deptLoc,
          manager_name: deptMgr,
        }),
      });
      setDeptName('');
      setDeptLoc('');
      setDeptMgr('');
      setShowDeptModal(false);
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onRequireAuth();
      else setError(err instanceof Error ? err.message : 'Unable to add department.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddEmp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!principal) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/employees', {
        method: 'POST',
        body: JSON.stringify({
          employee_name: empName,
          designation: empDesig,
          email_id: empEmail,
          dept_id: empDeptId,
        }),
      });
      setEmpName('');
      setEmpDesig('');
      setEmpEmail('');
      setShowEmpModal(false);
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onRequireAuth();
      else setError(err instanceof Error ? err.message : 'Unable to add employee.');
    } finally {
      setSaving(false);
    }
  }

  async function handleProvisionAccount(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!principal) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify({
          username: acctUsername,
          role: acctRole,
          password: acctPassword,
          employeeId: acctEmpId ? Number(acctEmpId) : null,
        }),
      });
      setAcctUsername('');
      setAcctPassword('');
      setShowAccountModal(false);
      const res = await apiRequest<{ users: PlatformAccount[] }>('/api/auth/users');
      setAccounts(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to provision account.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Departments */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Departments ({departments.length})</h2>
            <p className="text-xs text-slate-500">Organizational units linked to employees via department_id</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!principal) {
                onRequireAuth();
                return;
              }
              setError(null);
              setShowDeptModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Add Department</span>
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-2.5">ID</th>
                <th className="px-6 py-2.5">Department</th>
                <th className="px-6 py-2.5">Location</th>
                <th className="px-6 py-2.5">Manager</th>
                <th className="px-6 py-2.5 text-right">Employees</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {departments.map((d) => (
                <tr key={d.department_id} className="hover:bg-slate-50">
                  <td className="px-6 py-3 font-mono text-xs text-slate-500 tabular-nums">
                    DEP-{String(d.department_id).padStart(2, '0')}
                  </td>
                  <td className="px-6 py-3 font-medium text-slate-900">{d.department_name}</td>
                  <td className="px-6 py-3 text-slate-600">{d.location}</td>
                  <td className="px-6 py-3 text-slate-700">{d.manager_name}</td>
                  <td className="px-6 py-3 text-right font-mono text-slate-800 tabular-nums">
                    {d.employee_count || 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Employees */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Employee Directory ({employees.length})</h2>
            <p className="text-xs text-slate-500">Staff authorized to hold IT assets, software licenses, and raise tickets</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!principal) {
                onRequireAuth();
                return;
              }
              setError(null);
              setShowEmpModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Add Employee</span>
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-2.5">ID</th>
                <th className="px-6 py-2.5">Employee</th>
                <th className="px-6 py-2.5">Designation</th>
                <th className="px-6 py-2.5">Department</th>
                <th className="px-6 py-2.5 text-right">Assigned Assets</th>
                <th className="px-6 py-2.5 text-right">Open Tickets</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {employees.map((e) => (
                <tr key={e.employee_id} className="hover:bg-slate-50">
                  <td className="px-6 py-3 font-mono text-xs text-slate-500 tabular-nums">
                    EMP-{String(e.employee_id).padStart(3, '0')}
                  </td>
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 font-mono text-xs font-semibold text-white">
                        {e.employee_name
                          .split(' ')
                          .map((part) => part[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase()}
                      </div>
                      <div>
                        <div className="font-medium text-slate-900">{e.employee_name}</div>
                        <div className="text-xs text-slate-500">{e.email_id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-3 text-slate-700">{e.designation}</td>
                  <td className="px-6 py-3 text-slate-600">{e.department_name}</td>
                  <td className="px-6 py-3 text-right font-mono text-slate-900 tabular-nums">
                    {e.active_assets || 0}
                  </td>
                  <td className="px-6 py-3 text-right font-mono text-slate-900 tabular-nums">
                    {e.open_tickets || 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Role-Based Access Accounts (Admin View) */}
      {principal?.role === 'ADMIN' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Role-Based Access Accounts</h2>
              <p className="text-xs text-slate-500">
                Server-hashed scrypt credentials for Admin, Technician, and Employee sessions
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowAccountModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>Provision Account</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-2.5">Username</th>
                  <th className="px-6 py-2.5">Role</th>
                  <th className="px-6 py-2.5">Linked Employee</th>
                  <th className="px-6 py-2.5 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {accounts.map((acc) => (
                  <tr key={acc.user_id} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900">{acc.username}</td>
                    <td className="px-6 py-3 font-mono text-xs text-slate-700">{acc.role}</td>
                    <td className="px-6 py-3 text-slate-600">{acc.employee_name || 'System Operator'}</td>
                    <td className="px-6 py-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {acc.created_at.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add Department Modal */}
      {showDeptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Add Department</h3>
              <button type="button" onClick={() => setShowDeptModal(false)} className="rounded p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddDept} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Department Name</label>
                <input
                  type="text"
                  required
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Location</label>
                <input
                  type="text"
                  required
                  value={deptLoc}
                  onChange={(e) => setDeptLoc(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Manager Name</label>
                <input
                  type="text"
                  required
                  value={deptMgr}
                  onChange={(e) => setDeptMgr(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowDeptModal(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
                  Save Department
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Employee Modal */}
      {showEmpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Add Employee</h3>
              <button type="button" onClick={() => setShowEmpModal(false)} className="rounded p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddEmp} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Designation</label>
                <input
                  type="text"
                  required
                  value={empDesig}
                  onChange={(e) => setEmpDesig(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  required
                  value={empEmail}
                  onChange={(e) => setEmpEmail(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Department</label>
                <select
                  value={empDeptId}
                  onChange={(e) => setEmpDeptId(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.department_name}
                    </option>
                  ))}
                </select>
              </div>
              {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowEmpModal(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
                  Save Employee
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Provision Account Modal */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Provision Operator Account</h3>
              <button type="button" onClick={() => setShowAccountModal(false)} className="rounded p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleProvisionAccount} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Username</label>
                <input
                  type="text"
                  required
                  value={acctUsername}
                  onChange={(e) => setAcctUsername(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Role</label>
                <select
                  value={acctRole}
                  onChange={(e) => setAcctRole(e.target.value as UserRole)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="TECHNICIAN">TECHNICIAN</option>
                  <option value="EMPLOYEE">EMPLOYEE</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Linked Employee (Optional)</label>
                <select
                  value={acctEmpId}
                  onChange={(e) => setAcctEmpId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">None</option>
                  {employees.map((emp) => (
                    <option key={emp.employee_id} value={emp.employee_id}>
                      {emp.employee_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Password (8+ characters)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={acctPassword}
                  onChange={(e) => setAcctPassword(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAccountModal(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
