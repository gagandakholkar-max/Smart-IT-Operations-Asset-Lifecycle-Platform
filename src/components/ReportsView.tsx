import { Download } from 'lucide-react';
import type {
  AssetRecord,
  MaintenanceRecord,
  OverviewData,
  SoftwareLicense,
  TicketRecord,
} from '../types';
import { StatusTag } from './StatusTag';

interface ReportsViewProps {
  overview: OverviewData | null;
  assets: AssetRecord[];
  tickets: TicketRecord[];
  maintenance: MaintenanceRecord[];
  licenses: SoftwareLicense[];
}

function escapeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ReportsView({ overview, assets, tickets, maintenance, licenses }: ReportsViewProps) {
  const repairVsReplace = [...assets]
    .sort((a, b) => Number(b.total_maintenance_cost || 0) - Number(a.total_maintenance_cost || 0))
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {/* One-Click CSV Audit Exports */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Audit & Compliance Exports</h2>
            <p className="text-xs text-slate-500">
              Generate clean CSV reports from the centralized relational schema for finance and IT audits.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'it_assets_inventory.csv',
                  ['Asset ID', 'Asset Name', 'Category', 'Purchase Date', 'Status', 'Assigned To', 'Maintenance Spend'],
                  assets.map((a) => [
                    `AST-${String(a.asset_id).padStart(3, '0')}`,
                    a.asset_name,
                    a.category_name,
                    a.purchase_date,
                    a.status,
                    a.assigned_employee_name || 'Unassigned',
                    Number(a.total_maintenance_cost || 0).toFixed(2),
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Assets ({assets.length})</span>
            </button>

            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'support_tickets_report.csv',
                  ['Ticket ID', 'Reported By', 'Department', 'Category', 'Asset', 'Priority', 'Status', 'Created', 'Issue'],
                  tickets.map((t) => [
                    `TKT-${String(t.ticket_id).padStart(3, '0')}`,
                    t.employee_name,
                    t.department_name || '',
                    t.category_name,
                    t.asset_name || 'General',
                    t.priority,
                    t.status,
                    t.create_date,
                    t.issue_description,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Tickets ({tickets.length})</span>
            </button>

            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'maintenance_cost_ledger.csv',
                  ['Maintenance ID', 'Asset', 'Date', 'Service Type', 'Vendor', 'Technician', 'Cost', 'Description'],
                  maintenance.map((m) => [
                    `MNT-${String(m.maintenance_id).padStart(3, '0')}`,
                    m.asset_name || m.asset_id,
                    m.maintenance_date,
                    m.service_type,
                    m.vendor_name,
                    m.technician_name || 'External Vendor',
                    Number(m.cost).toFixed(2),
                    m.description,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Maintenance ({maintenance.length})</span>
            </button>

            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'software_license_compliance.csv',
                  ['License ID', 'Software', 'Provider', 'Expiry Date', 'Used Seats', 'Total Seats', 'Status'],
                  licenses.map((l) => [
                    `LIC-${String(l.license_id).padStart(3, '0')}`,
                    l.software_name,
                    l.provider_name,
                    l.expiry_date,
                    l.used_seats,
                    l.total_licenses,
                    l.status,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Licenses ({licenses.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Repair vs Replace Decision Support */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Repair vs. Replace Decision Matrix</h2>
          <p className="text-xs text-slate-500">
            Assets ranked by cumulative repair spend and support ticket incidence
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3">Asset</th>
                <th className="px-6 py-3">Category</th>
                <th className="px-6 py-3">Purchased</th>
                <th className="px-6 py-3 text-right">Tickets</th>
                <th className="px-6 py-3 text-right">Total Repair Cost</th>
                <th className="px-6 py-3">Current Status</th>
                <th className="px-6 py-3">Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {repairVsReplace.map((asset) => {
                const cost = Number(asset.total_maintenance_cost || 0);
                const rec =
                  asset.status === 'Disposed'
                    ? 'Retired'
                    : asset.status === 'Damaged' || cost >= 120
                      ? 'Evaluate Replacement'
                      : 'Retain & Service';
                return (
                  <tr key={asset.asset_id} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-medium text-slate-900">{asset.asset_name}</td>
                    <td className="px-6 py-3 text-slate-600">{asset.category_name}</td>
                    <td className="px-6 py-3 font-mono text-xs text-slate-600 tabular-nums">{asset.purchase_date}</td>
                    <td className="px-6 py-3 text-right font-mono text-slate-700 tabular-nums">{asset.total_tickets}</td>
                    <td className="px-6 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      ${cost.toFixed(2)}
                    </td>
                    <td className="px-6 py-3">
                      <StatusTag label={asset.status} />
                    </td>
                    <td className="px-6 py-3 text-xs font-medium text-slate-700">{rec}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Maintenance Ledger */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Complete Maintenance Cost Ledger</h2>
          <p className="text-xs text-slate-500">
            Total tracked expenditure: $
            {(overview?.kpis.totalMaintenanceCost || 0).toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-2.5">Date</th>
                <th className="px-6 py-2.5">Asset</th>
                <th className="px-6 py-2.5">Service Type</th>
                <th className="px-6 py-2.5">Vendor / Tech</th>
                <th className="px-6 py-2.5">Description</th>
                <th className="px-6 py-2.5 text-right">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {maintenance.map((m) => (
                <tr key={m.maintenance_id} className="hover:bg-slate-50">
                  <td className="px-6 py-3 font-mono text-xs text-slate-600 tabular-nums">{m.maintenance_date}</td>
                  <td className="px-6 py-3 font-medium text-slate-900">{m.asset_name}</td>
                  <td className="px-6 py-3 text-slate-700">{m.service_type}</td>
                  <td className="px-6 py-3 text-xs text-slate-600">
                    {m.vendor_name}
                    {m.technician_name ? ` · ${m.technician_name}` : ''}
                  </td>
                  <td className="px-6 py-3 text-slate-600">{m.description}</td>
                  <td className="px-6 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                    ${Number(m.cost).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
