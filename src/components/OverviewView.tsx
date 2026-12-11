import {
  ArrowRight,
  CalendarClock,
  ChevronRight,
  IndianRupee,
  KeyRound,
  Laptop,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { useState } from 'react';
import type { OverviewData } from '../types';
import { StatusTag } from './StatusTag';

interface OverviewViewProps {
  data: OverviewData | null;
  loading: boolean;
  onNavigate: (tab: 'assets' | 'tickets' | 'software' | 'reports' | 'java', filterStatus?: string) => void;
}

const FLEET_COLORS: Array<{ status: string; color: string; dot: string }> = [
  { status: 'Assigned', color: '#3B82F6', dot: 'bg-blue-500' },
  { status: 'Available', color: '#10B981', dot: 'bg-emerald-500' },
  { status: 'Under Maintenance', color: '#F59E0B', dot: 'bg-amber-500' },
  { status: 'Damaged', color: '#EF4444', dot: 'bg-red-500' },
  { status: 'Disposed', color: '#64748B', dot: 'bg-slate-500' },
];

export function OverviewView({ data, loading, onNavigate }: OverviewViewProps) {
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="h-52 rounded-xl border border-slate-200 bg-slate-900/90 p-8" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
        <div className="h-56 rounded-xl border border-slate-200 bg-white p-6" />
      </div>
    );
  }

  const statusMap = new Map(data.kpis.assetCounts.map((r) => [r.status, r.count]));
  const ticketMap = new Map(data.kpis.ticketCounts.map((r) => [r.status, r.count]));
  const openTickets = (ticketMap.get('Open') || 0) + (ticketMap.get('In Progress') || 0);
  const resolvedTickets = (ticketMap.get('Resolved') || 0) + (ticketMap.get('Closed') || 0);
  const totalTickets = data.kpis.ticketCounts.reduce((acc, r) => acc + r.count, 0);

  const totalAssets = Math.max(data.kpis.totalAssets, 1);
  const utilizationPct = Math.round(((statusMap.get('Assigned') || 0) / totalAssets) * 100);
  const seatPct = Math.round((data.kpis.usedSeats / Math.max(data.kpis.totalSeats, 1)) * 100);

  const lifecycleStages = [
    { step: '01', name: 'Purchase', table: 'asset', count: data.kpis.totalAssets, filter: 'ALL', accent: 'bg-slate-900' },
    { step: '02', name: 'Available Pool', table: 'asset.status', count: statusMap.get('Available') || 0, filter: 'Available', accent: 'bg-emerald-600' },
    { step: '03', name: 'Assigned', table: 'asset_assignment', count: statusMap.get('Assigned') || 0, filter: 'Assigned', accent: 'bg-blue-600' },
    { step: '04', name: 'Open Issues', table: 'ticket', count: openTickets, filter: 'TICKETS', accent: 'bg-amber-600' },
    { step: '05', name: 'Maintenance', table: 'maintenance', count: statusMap.get('Under Maintenance') || 0, filter: 'Under Maintenance', accent: 'bg-orange-600' },
    { step: '06', name: 'Damaged', table: 'asset.status', count: statusMap.get('Damaged') || 0, filter: 'Damaged', accent: 'bg-red-600' },
    { step: '07', name: 'Disposed', table: 'asset_disposal', count: statusMap.get('Disposed') || 0, filter: 'Disposed', accent: 'bg-slate-500' },
  ];

  // SVG Donut Geometry
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;
  const donutSegments = FLEET_COLORS.map((item) => {
    const count = statusMap.get(item.status) || 0;
    const fraction = count / totalAssets;
    const length = fraction * circumference;
    const seg = {
      ...item,
      count,
      length,
      offset: runningOffset,
    };
    runningOffset += length;
    return seg;
  });

  const activeSegment = donutSegments.find((s) => s.status === hoveredSegment);
  const maxDeptCost = Math.max(...data.costByDepartment.map((d) => d.maintenance_cost), 1);

  return (
    <div className="space-y-6">
      {/* Executive Command Summary Hero */}
      <section className="relative overflow-hidden rounded-xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 p-6 text-white shadow-sm lg:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-blue-600/15 blur-3xl"
        />
        <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-300">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Centralized Relational Asset & Helpdesk Registry</span>
            </div>
            <h2 className="max-w-2xl text-2xl font-bold tracking-tight text-white text-balance sm:text-3xl">
              From purchase bill to disposal note — complete custody across every device.
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-slate-300">
              Monitor hardware assignments, technician repair ledgers, warranty coverage, and software seat compliance inside one unified operational workspace.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('assets', 'ALL')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
              >
                <span>Explore Asset Fleet</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tickets')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <span>Review Support Queue</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('java')}
                className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
              >
                <span>Inspect Core Java Security</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive SVG Fleet Composition Ring */}
          <div className="flex flex-col items-center gap-5 rounded-xl border border-slate-800 bg-slate-900/65 p-5 sm:flex-row lg:col-span-5">
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" role="img" aria-label="Asset fleet distribution">
                <circle cx="70" cy="70" r={radius} fill="none" stroke="#1E293B" strokeWidth="14" />
                {donutSegments.map((seg) =>
                  seg.count > 0 ? (
                    <circle
                      key={seg.status}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={hoveredSegment === seg.status ? 17 : 14}
                      strokeDasharray={`${seg.length} ${circumference - seg.length}`}
                      strokeDashoffset={-seg.offset}
                      className="cursor-pointer transition-all duration-150"
                      onMouseEnter={() => setHoveredSegment(seg.status)}
                      onMouseLeave={() => setHoveredSegment(null)}
                      onClick={() => onNavigate('assets', seg.status)}
                    />
                  ) : null
                )}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-2xl font-bold text-white tabular-nums">
                  {activeSegment ? activeSegment.count : `${utilizationPct}%`}
                </span>
                <span className="max-w-[76px] truncate text-[11px] font-medium text-slate-400">
                  {activeSegment ? activeSegment.status : 'Deployed'}
                </span>
              </div>
            </div>

            <div className="w-full space-y-2">
              <div className="text-xs font-semibold text-slate-200">Fleet Breakdown</div>
              {donutSegments.map((seg) => (
                <button
                  key={seg.status}
                  type="button"
                  onMouseEnter={() => setHoveredSegment(seg.status)}
                  onMouseLeave={() => setHoveredSegment(null)}
                  onClick={() => onNavigate('assets', seg.status)}
                  className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-0.5 text-left text-xs text-slate-300 hover:bg-slate-800/80 transition-colors"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className={`h-2 w-2 shrink-0 rounded-xs ${seg.dot}`} />
                    <span className="truncate">{seg.status}</span>
                  </span>
                  <span className="font-mono font-medium text-white tabular-nums">{seg.count}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Refined KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-slate-300 hover:shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Tracked Assets</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Laptop className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {data.kpis.totalAssets}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {statusMap.get('Assigned') || 0} assigned · {statusMap.get('Available') || 0} ready in pool
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-slate-300 hover:shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Active Support Tickets</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Ticket className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {openTickets}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {resolvedTickets} resolved out of {totalTickets} logged
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-slate-300 hover:shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Maintenance Expenditure</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <IndianRupee className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            ${data.kpis.totalMaintenanceCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Across {data.kpis.maintenanceCount} recorded repair interventions
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-slate-300 hover:shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">License Seat Utilization</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {data.kpis.usedSeats} / {data.kpis.totalSeats}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-indigo-600" style={{ width: `${seatPct}%` }} />
          </div>
        </div>
      </div>

      {/* 7-Stage Asset Lifecycle Pipeline */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Seven-Stage Asset Lifecycle Pipeline</h2>
            <p className="text-xs text-slate-500">
              Click any operational stage to inspect matching devices or support tickets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('assets', 'ALL')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            <span>Open Asset Registry</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 sm:grid-cols-4 lg:grid-cols-7 lg:divide-y-0">
          {lifecycleStages.map((stage) => (
            <button
              key={stage.step}
              type="button"
              onClick={() =>
                stage.filter === 'TICKETS'
                  ? onNavigate('tickets')
                  : onNavigate('assets', stage.filter)
              }
              className="group relative flex flex-col items-start justify-between p-4 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
            >
              <div className={`h-1 w-8 rounded-full ${stage.accent} transition-all duration-150 group-hover:w-12`} />
              <div className="mt-3 w-full">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-mono font-medium">Stage {stage.step}</span>
                  <span className="font-mono">{stage.table}</span>
                </div>
                <div className="mt-1.5 text-sm font-semibold text-slate-900">{stage.name}</div>
              </div>
              <div className="mt-4 flex w-full items-baseline justify-between">
                <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {stage.count}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Two-Column Analytics & Compliance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Department Cost */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Department Maintenance Allocation</h2>
              <p className="text-xs text-slate-500">Active assigned assets and cumulative repair expenditure</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Full Reports
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {data.costByDepartment.map((dept) => {
              const pct = Math.min(100, Math.round((dept.maintenance_cost / maxDeptCost) * 100));
              return (
                <div key={dept.department_id} className="px-6 py-4">
                  <div className="flex items-center justify-between gap-4 text-sm">
                    <span className="font-semibold text-slate-900">{dept.department_name}</span>
                    <span className="font-mono text-xs text-slate-700 tabular-nums">
                      ${dept.maintenance_cost.toFixed(2)} · {dept.assigned_assets} assets
                    </span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 to-blue-700 transition-all"
                      style={{ width: `${Math.max(pct, dept.maintenance_cost > 0 ? 6 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Expiring Warranties & Software Licenses */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Warranty & License Renewals</h2>
                <p className="text-xs text-slate-500">Upcoming expirations requiring renewal review</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('software')}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Manage Licenses
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {data.expiringWarranties.map((w) => (
              <div key={`w-${w.warranty_id}`} className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-slate-50">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">{w.asset_name}</div>
                  <div className="text-xs text-slate-500">
                    Hardware Warranty · {w.provider_name} · Ends <span className="font-mono tabular-nums">{w.end_date}</span>
                  </div>
                </div>
                <StatusTag label={w.status} />
              </div>
            ))}
            {data.expiringLicenses.map((lic) => (
              <div key={`l-${lic.license_id}`} className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-slate-50">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">{lic.software_name}</div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    Software License · {lic.assigned_seats}/{lic.total_licenses} seats · Expires{' '}
                    <span className="font-mono">{lic.expiry_date}</span>
                  </div>
                </div>
                <StatusTag label={lic.status} />
              </div>
            ))}
            {data.expiringWarranties.length === 0 && data.expiringLicenses.length === 0 && (
              <div className="px-6 py-8 text-center text-sm text-slate-500">
                All tracked hardware warranties and software licenses are within valid coverage dates.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Category Reliability & Security Audit Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">Ticket & Repair Incidence by Category</h2>
            <p className="text-xs text-slate-500">Aggregated across asset_category, ticket, and maintenance tables</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-2.5">Category</th>
                  <th className="px-6 py-2.5 text-right">Tickets</th>
                  <th className="px-6 py-2.5 text-right">Repair Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.failingCategories.map((cat) => (
                  <tr key={cat.category_name} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-medium text-slate-900">{cat.category_name}</td>
                    <td className="px-6 py-3 text-right font-mono text-slate-700 tabular-nums">{cat.ticket_count}</td>
                    <td className="px-6 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      ${cat.repair_cost.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Operations Audit Trail</h2>
              <p className="text-xs text-slate-500">Authenticated mutations and RBAC security events</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('java')}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Inspect Core Java
            </button>
          </div>
          {data.recentAudit.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              No authenticated mutations logged in this session yet. Sign in to record operations.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {data.recentAudit.slice(0, 6).map((evt) => (
                <div key={evt.audit_id} className="flex items-center justify-between gap-4 px-6 py-3 text-xs hover:bg-slate-50">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-slate-900">{evt.action}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="text-slate-600">{evt.actor}</span>
                    <div className="truncate text-slate-500">{evt.detail}</div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                    {evt.created_at.slice(0, 19).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
