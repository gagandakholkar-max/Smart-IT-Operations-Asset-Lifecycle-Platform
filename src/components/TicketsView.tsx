import { Clock, Plus, Search, UserPlus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '../api';
import type {
  AssetCategory,
  AssetRecord,
  Employee,
  SessionPrincipal,
  Technician,
  TicketHistoryEntry,
  TicketPriority,
  TicketRecord,
  TicketStatus,
} from '../types';
import { StatusTag } from './StatusTag';

interface TicketsViewProps {
  tickets: TicketRecord[];
  employees: Employee[];
  categories: AssetCategory[];
  assets: AssetRecord[];
  technicians: Technician[];
  principal: SessionPrincipal | null;
  onRefresh: () => Promise<void>;
  onRequireAuth: () => void;
}

export function TicketsView({
  tickets,
  employees,
  categories,
  assets,
  technicians,
  principal,
  onRefresh,
  onRequireAuth,
}: TicketsViewProps) {
  const [subTab, setSubTab] = useState<'queue' | 'technicians'>('queue');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');

  const [showCreateTicket, setShowCreateTicket] = useState(false);
  const [empId, setEmpId] = useState<number>(employees[0]?.employee_id || 1);
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.category_id || 1);
  const [assetId, setAssetId] = useState<string>('');
  const [priority, setPriority] = useState<TicketPriority>('Medium');
  const [issueDesc, setIssueDesc] = useState('');
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [selectedTicket, setSelectedTicket] = useState<TicketRecord | null>(null);
  const [history, setHistory] = useState<TicketHistoryEntry[]>([]);
  const [nextStatus, setNextStatus] = useState<TicketStatus>('In Progress');
  const [techAssignId, setTechAssignId] = useState<string>('');
  const [remarks, setRemarks] = useState('');
  const [drawerFeedback, setDrawerFeedback] = useState<string | null>(null);

  const [showCreateTech, setShowCreateTech] = useState(false);
  const [techName, setTechName] = useState('');
  const [techSpec, setTechSpec] = useState('');
  const [techEmail, setTechEmail] = useState('');
  const [techPhone, setTechPhone] = useState('');
  const [techError, setTechError] = useState<string | null>(null);

  async function openTicketDrawer(ticket: TicketRecord) {
    setSelectedTicket(ticket);
    setNextStatus(ticket.status);
    setTechAssignId(ticket.technician_id ? String(ticket.technician_id) : '');
    setRemarks('');
    setDrawerFeedback(null);
    try {
      const res = await apiRequest<{ history: TicketHistoryEntry[] }>(`/api/tickets/${ticket.ticket_id}/history`);
      setHistory(res.history);
    } catch {
      setHistory([]);
    }
  }

  async function handleCreateTicket(e: FormEvent) {
    e.preventDefault();
    setTicketError(null);
    if (!principal) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/tickets', {
        method: 'POST',
        body: JSON.stringify({
          emp_id: empId,
          category_id: categoryId,
          asset_id: assetId ? Number(assetId) : null,
          priority,
          issue_description: issueDesc,
        }),
      });
      setIssueDesc('');
      setShowCreateTicket(false);
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireAuth();
      } else {
        setTicketError(err instanceof Error ? err.message : 'Unable to raise ticket.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateTicket(e: FormEvent) {
    e.preventDefault();
    if (!selectedTicket) return;
    if (!principal) {
      onRequireAuth();
      return;
    }
    setDrawerFeedback(null);
    setSaving(true);
    try {
      await apiRequest(`/api/tickets/${selectedTicket.ticket_id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          technician_id: techAssignId ? Number(techAssignId) : null,
          remarks: remarks.trim() || `Status updated to ${nextStatus}`,
        }),
      });
      setRemarks('');
      await onRefresh();
      const res = await apiRequest<{ history: TicketHistoryEntry[] }>(`/api/tickets/${selectedTicket.ticket_id}/history`);
      setHistory(res.history);
      setSelectedTicket((prev) =>
        prev
          ? {
              ...prev,
              status: nextStatus,
              technician_id: techAssignId ? Number(techAssignId) : prev.technician_id,
              technician_name:
                technicians.find((t) => String(t.technician_id) === techAssignId)?.technician_name ||
                prev.technician_name,
            }
          : null
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireAuth();
      } else {
        setDrawerFeedback(err instanceof Error ? err.message : 'Failed to update ticket.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateTech(e: FormEvent) {
    e.preventDefault();
    setTechError(null);
    if (!principal) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/technicians', {
        method: 'POST',
        body: JSON.stringify({
          technician_name: techName,
          specialization: techSpec,
          email: techEmail,
          phone: techPhone,
        }),
      });
      setTechName('');
      setTechSpec('');
      setTechEmail('');
      setTechPhone('');
      setShowCreateTech(false);
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireAuth();
      } else {
        setTechError(err instanceof Error ? err.message : 'Failed to add technician.');
      }
    } finally {
      setSaving(false);
    }
  }

  const filteredTickets = tickets.filter((tk) => {
    const q = search.toLowerCase();
    const matchesSearch =
      tk.issue_description.toLowerCase().includes(q) ||
      tk.employee_name.toLowerCase().includes(q) ||
      (tk.asset_name || '').toLowerCase().includes(q) ||
      String(tk.ticket_id).includes(q);
    const matchesStatus = statusFilter === 'ALL' || tk.status === statusFilter;
    const matchesPriority = priorityFilter === 'ALL' || tk.priority === priorityFilter;
    return matchesSearch && matchesStatus && matchesPriority;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-md border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setSubTab('queue')}
              className={`rounded px-3 py-1 text-xs font-medium whitespace-nowrap ${
                subTab === 'queue' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ticket Queue ({tickets.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('technicians')}
              className={`rounded px-3 py-1 text-xs font-medium whitespace-nowrap ${
                subTab === 'technicians' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Technicians ({technicians.length})
            </button>
          </div>

          {subTab === 'queue' && (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search issue, employee, or asset..."
                  className="w-60 rounded-md border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter ticket status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="ALL">All Statuses</option>
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
                <option value="Closed">Closed</option>
              </select>
              <select
                aria-label="Filter ticket priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="ALL">All Priorities</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </>
          )}
        </div>

        {subTab === 'queue' ? (
          <button
            type="button"
            onClick={() => {
              if (!principal) {
                onRequireAuth();
                return;
              }
              setShowCreateTicket(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Raise Ticket</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (!principal) {
                onRequireAuth();
                return;
              }
              setShowCreateTech(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Add Technician</span>
          </button>
        )}
      </div>

      {subTab === 'queue' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Issue Summary</th>
                  <th className="px-4 py-3">Reported By</th>
                  <th className="px-4 py-3">Technician</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTickets.map((tk) => (
                  <tr key={tk.ticket_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                      TKT-{String(tk.ticket_id).padStart(3, '0')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{tk.issue_description}</div>
                      <div className="text-xs text-slate-500">
                        {tk.category_name}
                        {tk.asset_name ? ` · ${tk.asset_name}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{tk.employee_name}</div>
                      <div className="text-xs text-slate-500">{tk.department_name}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {tk.technician_name || <span className="text-slate-400">Unassigned</span>}
                    </td>
                    <td className="px-4 py-3">
                      <StatusTag label={tk.priority} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">{tk.create_date}</td>
                    <td className="px-4 py-3">
                      <StatusTag label={tk.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openTicketDrawer(tk)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>History</span>
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredTickets.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-500">
                      No tickets match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Engineer</th>
                  <th className="px-4 py-3">Specialization</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right">Active Tickets</th>
                  <th className="px-4 py-3 text-right">Repairs Logged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {technicians.map((tech) => (
                  <tr key={tech.technician_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                      TECH-{String(tech.technician_id).padStart(2, '0')}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{tech.technician_name}</td>
                    <td className="px-4 py-3 text-slate-600">{tech.specialization}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{tech.email}</div>
                      <div className="font-mono text-slate-500">{tech.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 tabular-nums">
                      {tech.active_tickets || 0}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 tabular-nums">
                      {tech.completed_repairs || 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Raise Ticket Modal */}
      {showCreateTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Raise Support Ticket</h3>
              <button
                type="button"
                onClick={() => setShowCreateTicket(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTicket} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Reporting Employee</label>
                <select
                  value={empId}
                  onChange={(e) => setEmpId(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {employees.map((emp) => (
                    <option key={emp.employee_id} value={emp.employee_id}>
                      {emp.employee_name} · {emp.department_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Category</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(Number(e.target.value))}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.category_id} value={c.category_id}>
                        {c.category_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Affected Asset (Optional)</label>
                <select
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">General / Unlinked</option>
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
                <label className="block text-xs font-medium text-slate-700">Issue Description</label>
                <textarea
                  required
                  rows={3}
                  maxLength={255}
                  value={issueDesc}
                  onChange={(e) => setIssueDesc(e.target.value)}
                  placeholder="Describe symptoms, error messages, or hardware fault..."
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {ticketError && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{ticketError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateTicket(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Submitting...' : 'Submit Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Technician Modal */}
      {showCreateTech && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Add Support Technician</h3>
              <button type="button" onClick={() => setShowCreateTech(false)} className="rounded p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTech} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={techName}
                  onChange={(e) => setTechName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Specialization</label>
                <input
                  type="text"
                  required
                  value={techSpec}
                  onChange={(e) => setTechSpec(e.target.value)}
                  placeholder="e.g. Linux Servers & Network Security"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    required
                    value={techEmail}
                    onChange={(e) => setTechEmail(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Phone</label>
                  <input
                    type="text"
                    required
                    value={techPhone}
                    onChange={(e) => setTechPhone(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {techError && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{techError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateTech(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800">
                  Save Technician
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ticket Resolution & Immutable History Drawer */}
      {selectedTicket && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/35">
          <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <div className="font-mono text-xs text-slate-500">
                  TKT-{String(selectedTicket.ticket_id).padStart(3, '0')} · {selectedTicket.category_name}
                </div>
                <h3 className="mt-0.5 text-base font-semibold text-slate-900">{selectedTicket.issue_description}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                aria-label="Close ticket drawer"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              <form onSubmit={handleUpdateTicket} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold text-slate-800">Assign Technician & Transition Status</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <select
                    value={techAssignId}
                    onChange={(e) => setTechAssignId(e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {technicians.map((t) => (
                      <option key={t.technician_id} value={t.technician_id}>
                        {t.technician_name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as TicketStatus)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Resolution notes or transition remarks..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                {drawerFeedback && (
                  <div className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">{drawerFeedback}</div>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    {saving ? 'Updating...' : 'Record Status Transition'}
                  </button>
                </div>
              </form>

              <div>
                <h4 className="text-xs font-semibold text-slate-700">
                  Ticket Status History ({history.length} entries)
                </h4>
                <div className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200">
                  {history.map((h) => (
                    <div key={h.history_id} className="flex items-start justify-between gap-4 p-3.5 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <StatusTag label={h.status} />
                          <span className="font-medium text-slate-900">{h.changed_by}</span>
                        </div>
                        <p className="mt-1.5 text-slate-600">{h.remarks}</p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                        {h.change_date}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
