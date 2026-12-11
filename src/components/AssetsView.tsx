import { History, Plus, Search, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '../api';
import type {
  AssetCategory,
  AssetLifecycleDetail,
  AssetRecord,
  Employee,
  SessionPrincipal,
  Technician,
} from '../types';
import { StatusTag } from './StatusTag';

interface AssetsViewProps {
  assets: AssetRecord[];
  categories: AssetCategory[];
  employees: Employee[];
  technicians: Technician[];
  principal: SessionPrincipal | null;
  initialStatusFilter?: string;
  openCreateRequested?: boolean;
  onConsumeCreateRequest?: () => void;
  onRefresh: () => Promise<void>;
  onRequireAuth: () => void;
}

export function AssetsView({
  assets,
  categories,
  employees,
  technicians,
  principal,
  initialStatusFilter = 'ALL',
  openCreateRequested,
  onConsumeCreateRequest,
  onRefresh,
  onRequireAuth,
}: AssetsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  const [selectedAssetId, setSelectedAssetId] = useState<number | null>(null);
  const [lifecycle, setLifecycle] = useState<AssetLifecycleDetail | null>(null);
  const [loadingLifecycle, setLoadingLifecycle] = useState(false);
  const [actionTab, setActionTab] = useState<'assign' | 'warranty' | 'maintenance' | 'dispose'>('assign');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  useEffect(() => {
    if (openCreateRequested) {
      setShowRegisterModal(true);
      onConsumeCreateRequest?.();
    }
  }, [openCreateRequested, onConsumeCreateRequest]);

  async function loadLifecycle(assetId: number) {
    setSelectedAssetId(assetId);
    setLoadingLifecycle(true);
    setFeedback(null);
    try {
      const detail = await apiRequest<AssetLifecycleDetail>(`/api/assets/${assetId}/lifecycle`);
      setLifecycle(detail);
      if (detail.asset.status === 'Available') {
        setActionTab('assign');
      } else if (detail.asset.status === 'Under Maintenance') {
        setActionTab('maintenance');
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load lifecycle.' });
    } finally {
      setLoadingLifecycle(false);
    }
  }

  const filteredAssets = assets.filter((a) => {
    const matchesSearch =
      a.asset_name.toLowerCase().includes(search.toLowerCase()) ||
      String(a.asset_id).includes(search) ||
      (a.assigned_employee_name || '').toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || a.status === statusFilter;
    const matchesCategory = categoryFilter === 'ALL' || String(a.category_id) === categoryFilter;
    return matchesSearch && matchesStatus && matchesCategory;
  });

  // Form states for Register Asset
  const [newAssetName, setNewAssetName] = useState('');
  const [newCategoryId, setNewCategoryId] = useState<number>(categories[0]?.category_id || 1);
  const [newPurchaseDate, setNewPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [regError, setRegError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states for Lifecycle Drawer Actions
  const [assignEmpId, setAssignEmpId] = useState<number>(employees[0]?.employee_id || 1);
  const [assignDate, setAssignDate] = useState(new Date().toISOString().slice(0, 10));
  const [warrantyProvider, setWarrantyProvider] = useState('');
  const [warrantyStart, setWarrantyStart] = useState(new Date().toISOString().slice(0, 10));
  const [warrantyEnd, setWarrantyEnd] = useState('2028-12-31');
  const [warrantyTc, setWarrantyTc] = useState('');
  const [maintTechId, setMaintTechId] = useState<string>(String(technicians[0]?.technician_id || ''));
  const [maintDate, setMaintDate] = useState(new Date().toISOString().slice(0, 10));
  const [maintDesc, setMaintDesc] = useState('');
  const [maintCost, setMaintCost] = useState('0.00');
  const [maintType, setMaintType] = useState<'Corrective' | 'Preventive' | 'Warranty' | 'Upgrade'>('Corrective');
  const [maintVendor, setMaintVendor] = useState('');
  const [disposalDate, setDisposalDate] = useState(new Date().toISOString().slice(0, 10));
  const [disposalReason, setDisposalReason] = useState('');
  const [disposalType, setDisposalType] = useState('Certified E-Waste Recycle');
  const [disposalRemarks, setDisposalRemarks] = useState('');

  async function handleRegisterAsset(e: FormEvent) {
    e.preventDefault();
    setRegError(null);
    if (!principal) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/assets', {
        method: 'POST',
        body: JSON.stringify({
          asset_name: newAssetName,
          category_id: newCategoryId,
          purchase_date: newPurchaseDate,
          status: 'Available',
        }),
      });
      setNewAssetName('');
      setShowRegisterModal(false);
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireAuth();
      } else {
        setRegError(err instanceof Error ? err.message : 'Failed to register asset.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function runDrawerMutation(fn: () => Promise<void>, successMessage: string) {
    if (!principal) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await fn();
      setFeedback({ type: 'ok', text: successMessage });
      await onRefresh();
      if (selectedAssetId) {
        const detail = await apiRequest<AssetLifecycleDetail>(`/api/assets/${selectedAssetId}/lifecycle`);
        setLifecycle(detail);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireAuth();
      } else {
        setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Operation failed.' });
      }
    } finally {
      setSaving(false);
    }
  }

  const statuses = ['ALL', 'Available', 'Assigned', 'Under Maintenance', 'Damaged', 'Disposed'];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search asset ID, device, or assignee..."
              className="w-64 rounded-md border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c.category_id} value={String(c.category_id)}>
                {c.category_name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
            {statuses.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!principal) {
              onRequireAuth();
              return;
            }
            setShowRegisterModal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Register Asset</span>
        </button>
      </div>

      {/* Assets Data Grid */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Asset Device</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Assigned Employee</th>
                <th className="px-4 py-3">Purchased</th>
                <th className="px-4 py-3 text-right">Repair Cost</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredAssets.map((asset) => (
                <tr key={asset.asset_id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                    AST-{String(asset.asset_id).padStart(3, '0')}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{asset.asset_name}</td>
                  <td className="px-4 py-3 text-slate-600">{asset.category_name}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {asset.assigned_employee_name ? (
                      <div>
                        <div>{asset.assigned_employee_name}</div>
                        <div className="text-xs text-slate-500">{asset.assigned_department_name}</div>
                      </div>
                    ) : (
                      <span className="text-slate-400">Unassigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">{asset.purchase_date}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                    ${Number(asset.total_maintenance_cost || 0).toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusTag label={asset.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => loadLifecycle(asset.asset_id)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>Lifecycle</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filteredAssets.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-500">
                    No assets match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Register Asset Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Register New IT Asset</h3>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRegisterAsset} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Device / Model Name</label>
                <input
                  type="text"
                  required
                  value={newAssetName}
                  onChange={(e) => setNewAssetName(e.target.value)}
                  placeholder="e.g. ThinkPad T14 Gen 5 #LP-109"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Asset Category</label>
                <select
                  value={newCategoryId}
                  onChange={(e) => setNewCategoryId(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {categories.map((c) => (
                    <option key={c.category_id} value={c.category_id}>
                      {c.category_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Purchase Date</label>
                <input
                  type="date"
                  required
                  value={newPurchaseDate}
                  onChange={(e) => setNewPurchaseDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              {regError && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{regError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7-Stage Lifecycle Drawer */}
      {selectedAssetId !== null && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/35">
          <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  AST-{String(selectedAssetId).padStart(3, '0')} · {lifecycle?.asset.category_name || 'Loading...'}
                </div>
                <h3 className="mt-0.5 text-lg font-semibold text-slate-900">
                  {lifecycle?.asset.asset_name || 'Loading Asset Lifecycle...'}
                </h3>
              </div>
              <div className="flex items-center gap-3">
                {lifecycle && <StatusTag label={lifecycle.asset.status} />}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAssetId(null);
                    setLifecycle(null);
                  }}
                  aria-label="Close lifecycle drawer"
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {loadingLifecycle || !lifecycle ? (
                <div className="py-12 text-center text-sm text-slate-500">Loading 7-stage lifecycle records...</div>
              ) : (
                <>
                  {feedback && (
                    <div
                      className={`rounded-md border px-3.5 py-2.5 text-xs ${
                        feedback.type === 'ok'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {feedback.text}
                    </div>
                  )}

                  {/* Visual 7-Stage Lifecycle Tracker */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="text-xs font-semibold text-slate-700">Asset Lifecycle Progress</div>
                    <div className="mt-3 grid grid-cols-7 gap-1.5">
                      {(
                        [
                          { label: 'Purchased', active: true },
                          { label: 'Assigned', active: lifecycle.assignments.length > 0 },
                          { label: 'In Use', active: lifecycle.asset.status === 'Assigned' },
                          { label: 'Issues', active: lifecycle.tickets.length > 0 },
                          { label: 'Maint.', active: lifecycle.maintenance.length > 0 },
                          { label: 'Reassign', active: lifecycle.assignments.length > 1 },
                          { label: 'Disposed', active: Boolean(lifecycle.disposal) },
                        ] as const
                      ).map((step, idx) => (
                        <div key={step.label} className="text-center">
                          <div
                            className={`h-1.5 w-full rounded-full ${
                              step.active ? 'bg-blue-700' : 'bg-slate-200'
                            }`}
                          />
                          <div className="mt-1.5 truncate text-[11px] font-medium text-slate-600">
                            {idx + 1}. {step.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Lifecycle Action Console */}
                  {lifecycle.asset.status !== 'Disposed' && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                        <span className="text-xs font-semibold text-slate-800">Lifecycle Operations</span>
                        <div className="flex flex-wrap gap-1">
                          {(
                            [
                              ['assign', 'Assign / Return'],
                              ['warranty', 'Add Warranty'],
                              ['maintenance', 'Log Maintenance'],
                              ['dispose', 'Dispose'],
                            ] as const
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setActionTab(key)}
                              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                                actionTab === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {actionTab === 'assign' && (
                        <div className="mt-3">
                          {lifecycle.asset.status === 'Available' ? (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              <select
                                value={assignEmpId}
                                onChange={(e) => setAssignEmpId(Number(e.target.value))}
                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              >
                                {employees.map((emp) => (
                                  <option key={emp.employee_id} value={emp.employee_id}>
                                    {emp.employee_name} ({emp.department_name})
                                  </option>
                                ))}
                              </select>
                              <input
                                type="date"
                                value={assignDate}
                                onChange={(e) => setAssignDate(e.target.value)}
                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  runDrawerMutation(
                                    () =>
                                      apiRequest(`/api/assets/${lifecycle.asset.asset_id}/assign`, {
                                        method: 'POST',
                                        body: JSON.stringify({ emp_id: assignEmpId, assign_date: assignDate }),
                                      }),
                                    'Asset assigned to employee.'
                                  )
                                }
                                className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                              >
                                Assign Asset
                              </button>
                            </div>
                          ) : lifecycle.asset.status === 'Assigned' ? (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <span className="text-xs text-slate-600">
                                Currently held by{' '}
                                <strong className="text-slate-900">
                                  {lifecycle.assignments.find((a) => !a.return_date)?.employee_name || 'Employee'}
                                </strong>
                              </span>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => {
                                  const active = lifecycle.assignments.find((a) => !a.return_date);
                                  if (!active) return;
                                  runDrawerMutation(
                                    () =>
                                      apiRequest(`/api/assignments/${active.assignment_id}/return`, {
                                        method: 'POST',
                                        body: JSON.stringify({ return_date: new Date().toISOString().slice(0, 10) }),
                                      }),
                                    'Asset returned to available pool.'
                                  );
                                }}
                                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                              >
                                Record Return Today
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                              <span>Asset status is {lifecycle.asset.status}. Complete maintenance before reassigning.</span>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  runDrawerMutation(
                                    () =>
                                      apiRequest(`/api/assets/${lifecycle.asset.asset_id}/complete-maintenance`, {
                                        method: 'POST',
                                        body: JSON.stringify({ status: 'Available' }),
                                      }),
                                    'Asset marked Available.'
                                  )
                                }
                                className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                              >
                                Mark Available
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {actionTab === 'warranty' && (
                        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <input
                            type="text"
                            placeholder="Warranty Provider (e.g. Dell ProSupport)"
                            value={warrantyProvider}
                            onChange={(e) => setWarrantyProvider(e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Coverage Terms (e.g. On-site parts & labor)"
                            value={warrantyTc}
                            onChange={(e) => setWarrantyTc(e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="date"
                            value={warrantyStart}
                            onChange={(e) => setWarrantyStart(e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <div className="flex gap-2">
                            <input
                              type="date"
                              value={warrantyEnd}
                              onChange={(e) => setWarrantyEnd(e.target.value)}
                              className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                runDrawerMutation(
                                  () =>
                                    apiRequest('/api/warranties', {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        asset_id: lifecycle.asset.asset_id,
                                        provider_name: warrantyProvider,
                                        starting_date: warrantyStart,
                                        end_date: warrantyEnd,
                                        t_c: warrantyTc,
                                      }),
                                    }),
                                  'Warranty record added.'
                                )
                              }
                              className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                            >
                              Save Warranty
                            </button>
                          </div>
                        </div>
                      )}

                      {actionTab === 'maintenance' && (
                        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <input
                            type="text"
                            placeholder="Repair description..."
                            value={maintDesc}
                            onChange={(e) => setMaintDesc(e.target.value)}
                            className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <select
                            value={maintType}
                            onChange={(e) => setMaintType(e.target.value as typeof maintType)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="Corrective">Corrective</option>
                            <option value="Preventive">Preventive</option>
                            <option value="Warranty">Warranty</option>
                            <option value="Upgrade">Upgrade</option>
                          </select>
                          <select
                            value={maintTechId}
                            onChange={(e) => setMaintTechId(e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="">External Vendor Only</option>
                            {technicians.map((t) => (
                              <option key={t.technician_id} value={t.technician_id}>
                                {t.technician_name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder="Vendor Name"
                            value={maintVendor}
                            onChange={(e) => setMaintVendor(e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <div className="flex gap-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="Cost"
                              value={maintCost}
                              onChange={(e) => setMaintCost(e.target.value)}
                              className="w-24 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                            />
                            <input
                              type="date"
                              value={maintDate}
                              onChange={(e) => setMaintDate(e.target.value)}
                              className="flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                            />
                          </div>
                          <div className="sm:col-span-2 flex justify-end">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                runDrawerMutation(
                                  () =>
                                    apiRequest('/api/maintenance', {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        asset_id: lifecycle.asset.asset_id,
                                        technician_id: maintTechId ? Number(maintTechId) : null,
                                        maintenance_date: maintDate,
                                        description: maintDesc,
                                        cost: Number(maintCost),
                                        service_type: maintType,
                                        vendor_name: maintVendor,
                                      }),
                                    }),
                                  'Maintenance record logged.'
                                )
                              }
                              className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                            >
                              Log Maintenance
                            </button>
                          </div>
                        </div>
                      )}

                      {actionTab === 'dispose' && (
                        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <input
                            type="text"
                            placeholder="Disposal reason (e.g. End of life / Motherboard fault)"
                            value={disposalReason}
                            onChange={(e) => setDisposalReason(e.target.value)}
                            className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Disposal type"
                            value={disposalType}
                            onChange={(e) => setDisposalType(e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="date"
                            value={disposalDate}
                            onChange={(e) => setDisposalDate(e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Data wipe / compliance remarks"
                            value={disposalRemarks}
                            onChange={(e) => setDisposalRemarks(e.target.value)}
                            className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <div className="sm:col-span-2 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">
                              Assigned assets must be returned before disposal.
                            </span>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                runDrawerMutation(
                                  () =>
                                    apiRequest(`/api/assets/${lifecycle.asset.asset_id}/dispose`, {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        disposal_date: disposalDate,
                                        reason: disposalReason,
                                        disposal_type: disposalType,
                                        remarks: disposalRemarks,
                                      }),
                                    }),
                                  'Asset retired and disposal note saved.'
                                )
                              }
                              className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                            >
                              Retire & Dispose
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Timeline Sections */}
                  <div className="space-y-5 divide-y divide-slate-200">
                    <section className="pt-1">
                      <h4 className="text-xs font-semibold text-slate-700">Assignment History ({lifecycle.assignments.length})</h4>
                      {lifecycle.assignments.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">No employee assignments recorded.</p>
                      ) : (
                        <div className="mt-2 space-y-2">
                          {lifecycle.assignments.map((a) => (
                            <div key={a.assignment_id} className="flex items-center justify-between text-xs">
                              <div>
                                <span className="font-medium text-slate-900">{a.employee_name}</span>
                                <span className="mx-1.5 text-slate-300">·</span>
                                <span className="text-slate-500">{a.department_name}</span>
                              </div>
                              <div className="font-mono text-slate-600 tabular-nums">
                                {a.assign_date} → {a.return_date || 'In Use'}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="pt-4">
                      <h4 className="text-xs font-semibold text-slate-700">Warranty Records ({lifecycle.warranties.length})</h4>
                      {lifecycle.warranties.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">No warranty registered for this asset.</p>
                      ) : (
                        <div className="mt-2 space-y-2">
                          {lifecycle.warranties.map((w) => (
                            <div key={w.warranty_id} className="flex items-center justify-between gap-4 text-xs">
                              <div>
                                <span className="font-medium text-slate-900">{w.provider_name}</span>
                                <div className="text-slate-500">{w.t_c}</div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono text-slate-600 tabular-nums">
                                  {w.starting_date} to {w.end_date}
                                </span>
                                <StatusTag label={w.status} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="pt-4">
                      <h4 className="text-xs font-semibold text-slate-700">Maintenance & Repair Ledger ({lifecycle.maintenance.length})</h4>
                      {lifecycle.maintenance.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">No maintenance events logged.</p>
                      ) : (
                        <div className="mt-2 space-y-2.5">
                          {lifecycle.maintenance.map((m) => (
                            <div key={m.maintenance_id} className="flex items-start justify-between gap-4 text-xs">
                              <div>
                                <div className="font-medium text-slate-900">{m.description}</div>
                                <div className="text-slate-500">
                                  {m.service_type} · {m.vendor_name}
                                  {m.technician_name ? ` · Tech: ${m.technician_name}` : ''}
                                </div>
                              </div>
                              <div className="text-right font-mono shrink-0 tabular-nums">
                                <div className="font-medium text-slate-900">${Number(m.cost).toFixed(2)}</div>
                                <div className="text-slate-500">{m.maintenance_date}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="pt-4">
                      <h4 className="text-xs font-semibold text-slate-700">Installed Software ({lifecycle.software.length})</h4>
                      {lifecycle.software.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">No software licenses assigned to this asset.</p>
                      ) : (
                        <div className="mt-2 space-y-2">
                          {lifecycle.software.map((s) => (
                            <div key={s.soft_assignment_id} className="flex items-center justify-between text-xs">
                              <div>
                                <span className="font-medium text-slate-900">{s.software_name}</span>
                                <span className="mx-1.5 text-slate-300">·</span>
                                <span className="text-slate-500">{s.employee_name}</span>
                              </div>
                              <span className="font-mono text-slate-600 tabular-nums">
                                {s.unassign_date ? `Revoked ${s.unassign_date}` : `Assigned ${s.assign_date}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {lifecycle.disposal && (
                      <section className="pt-4">
                        <h4 className="text-xs font-semibold text-red-700">Disposal Record</h4>
                        <div className="mt-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                          <div className="font-medium text-slate-900">
                            {lifecycle.disposal.disposal_type} · <span className="font-mono">{lifecycle.disposal.disposal_date}</span>
                          </div>
                          <div className="mt-1 text-slate-700">Reason: {lifecycle.disposal.reason}</div>
                          {lifecycle.disposal.remarks && (
                            <div className="mt-0.5 text-slate-500">Remarks: {lifecycle.disposal.remarks}</div>
                          )}
                        </div>
                      </section>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
