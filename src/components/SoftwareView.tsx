import { KeyRound, Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '../api';
import type {
  AssetRecord,
  Employee,
  SessionPrincipal,
  SoftwareAssignment,
  SoftwareLicense,
} from '../types';
import { StatusTag } from './StatusTag';

interface SoftwareViewProps {
  licenses: SoftwareLicense[];
  assignments: SoftwareAssignment[];
  employees: Employee[];
  assets: AssetRecord[];
  principal: SessionPrincipal | null;
  onRefresh: () => Promise<void>;
  onRequireAuth: () => void;
}

export function SoftwareView({
  licenses,
  assignments,
  employees,
  assets,
  principal,
  onRefresh,
  onRequireAuth,
}: SoftwareViewProps) {
  const [showAddLicense, setShowAddLicense] = useState(false);
  const [showAssignSeat, setShowAssignSeat] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [softwareName, setSoftwareName] = useState('');
  const [providerName, setProviderName] = useState('');
  const [licKey, setLicKey] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('2027-12-31');
  const [totalLicenses, setTotalLicenses] = useState('10');

  const [assignLicId, setAssignLicId] = useState<number>(licenses[0]?.license_id || 1);
  const [assignEmpId, setAssignEmpId] = useState<number>(employees[0]?.employee_id || 1);
  const [assignAssetId, setAssignAssetId] = useState<number>(assets[0]?.asset_id || 1);
  const [assignDate, setAssignDate] = useState(new Date().toISOString().slice(0, 10));

  async function handleAddLicense(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!principal) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/licenses', {
        method: 'POST',
        body: JSON.stringify({
          software_name: softwareName,
          provider_name: providerName,
          lic_key: licKey,
          purchase_date: purchaseDate,
          expiry_date: expiryDate,
          total_licenses: Number(totalLicenses),
        }),
      });
      setSoftwareName('');
      setProviderName('');
      setLicKey('');
      setShowAddLicense(false);
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireAuth();
      } else {
        setError(err instanceof Error ? err.message : 'Unable to add software license.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignSeat(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!principal) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/software-assignments', {
        method: 'POST',
        body: JSON.stringify({
          lic_id: assignLicId,
          emp_id: assignEmpId,
          asset_id: assignAssetId,
          assign_date: assignDate,
        }),
      });
      setShowAssignSeat(false);
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireAuth();
      } else {
        setError(err instanceof Error ? err.message : 'Unable to assign license seat.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleRevoke(softAssignmentId: number) {
    if (!principal) {
      onRequireAuth();
      return;
    }
    try {
      await apiRequest(`/api/software-assignments/${softAssignmentId}/unassign`, { method: 'POST' });
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireAuth();
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Software License Inventory</h2>
          <p className="text-xs text-slate-500">
            Track seat allocation, renewal expiry dates, and three-way License + Employee + Asset bindings.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!principal) {
                onRequireAuth();
                return;
              }
              setError(null);
              setShowAssignSeat(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Assign License Seat</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!principal) {
                onRequireAuth();
                return;
              }
              setError(null);
              setShowAddLicense(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add License</span>
          </button>
        </div>
      </div>

      {/* License Inventory Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">Software Product</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">License Key</th>
                <th className="px-4 py-3">Seat Utilization</th>
                <th className="px-4 py-3">Expiry Date</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {licenses.map((lic) => {
                const pct = Math.min(100, Math.round((lic.used_seats / Math.max(lic.total_licenses, 1)) * 100));
                return (
                  <tr key={lic.license_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{lic.software_name}</td>
                    <td className="px-4 py-3 text-slate-600">{lic.provider_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{lic.lic_key}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-blue-700" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="font-mono text-xs text-slate-700 tabular-nums">
                          {lic.used_seats} / {lic.total_licenses}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">{lic.expiry_date}</td>
                    <td className="px-4 py-3">
                      <StatusTag label={lic.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Three-Way Assignments Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Active Three-Way Software Bindings (License · Employee · Asset)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Software</th>
                <th className="px-4 py-2.5">Assigned Employee</th>
                <th className="px-4 py-2.5">Installed Asset</th>
                <th className="px-4 py-2.5">Assigned On</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {assignments.map((sa) => (
                <tr key={sa.soft_assignment_id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{sa.software_name}</td>
                  <td className="px-4 py-3 text-slate-700">{sa.employee_name}</td>
                  <td className="px-4 py-3 text-slate-700">{sa.asset_name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                    {sa.unassign_date ? `Revoked ${sa.unassign_date}` : sa.assign_date}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {sa.unassign_date ? (
                      <span className="text-xs text-slate-400">Revoked</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRevoke(sa.soft_assignment_id)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Revoke Seat
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add License Modal */}
      {showAddLicense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Add Software License</h3>
              <button type="button" onClick={() => setShowAddLicense(false)} className="rounded p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddLicense} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Software Name</label>
                <input
                  type="text"
                  required
                  value={softwareName}
                  onChange={(e) => setSoftwareName(e.target.value)}
                  placeholder="e.g. JetBrains IntelliJ IDEA Ultimate"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Provider</label>
                  <input
                    type="text"
                    required
                    value={providerName}
                    onChange={(e) => setProviderName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Total Seats</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={totalLicenses}
                    onChange={(e) => setTotalLicenses(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">License Key</label>
                <input
                  type="text"
                  required
                  value={licKey}
                  onChange={(e) => setLicKey(e.target.value)}
                  placeholder="JBRN-2026-8812-XY01"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Purchase Date</label>
                  <input
                    type="date"
                    required
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddLicense(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
                  Save License
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign License Seat Modal */}
      {showAssignSeat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Assign Software Seat</h3>
              <button type="button" onClick={() => setShowAssignSeat(false)} className="rounded p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAssignSeat} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Software License</label>
                <select
                  value={assignLicId}
                  onChange={(e) => setAssignLicId(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {licenses.map((l) => (
                    <option key={l.license_id} value={l.license_id}>
                      {l.software_name} ({l.used_seats}/{l.total_licenses} used)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Employee</label>
                <select
                  value={assignEmpId}
                  onChange={(e) => setAssignEmpId(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {employees.map((e) => (
                    <option key={e.employee_id} value={e.employee_id}>
                      {e.employee_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Target Asset</label>
                <select
                  value={assignAssetId}
                  onChange={(e) => setAssignAssetId(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {assets
                    .filter((a) => a.status !== 'Disposed')
                    .map((a) => (
                      <option key={a.asset_id} value={a.asset_id}>
                        AST-{String(a.asset_id).padStart(3, '0')} · {a.asset_name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Assign Date</label>
                <input
                  type="date"
                  required
                  value={assignDate}
                  onChange={(e) => setAssignDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAssignSeat(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
                  Confirm Seat Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
