import { Check, Copy, Database, FileCode2, Network, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import type { JavaSourceFile } from '../types';

const SCHEMA_MODULES = [
  {
    module: '01. Core Master Data',
    tables: [
      { name: 'department', pk: 'department_id', fks: '—', summary: 'Organizational units, locations, and managers' },
      { name: 'employee', pk: 'employee_id', fks: 'dept_id → department', summary: 'Staff eligible for asset allocation & tickets' },
      { name: 'asset_category', pk: 'category_id', fks: '—', summary: 'Hardware taxonomy (Laptop, Desktop, Router, Printer)' },
      { name: 'asset', pk: 'asset_id', fks: 'category_id → asset_category', summary: 'Central hardware registry referenced across lifecycle' },
    ],
  },
  {
    module: '02. Support Helpdesk',
    tables: [
      { name: 'technician', pk: 'technician_id', fks: '—', summary: 'Support engineers & repair specializations' },
      { name: 'ticket', pk: 'ticket_id', fks: 'emp_id, category_id, asset_id, technician_id', summary: 'Reported IT incidents & priority routing' },
      { name: 'ticket_status_history', pk: 'history_id', fks: 'ticket_id → ticket', summary: 'Immutable transition audit log (Open → Closed)' },
    ],
  },
  {
    module: '03. Asset Lifecycle',
    tables: [
      { name: 'warranty', pk: 'warranty_id', fks: 'asset_id → asset', summary: 'Coverage window & free vs. chargeable repair eligibility' },
      { name: 'maintenance', pk: 'maintenance_id', fks: 'asset_id, technician_id', summary: 'Preventive/corrective repair log & DECIMAL(10,2) cost' },
      { name: 'asset_assignment', pk: 'assignment_id', fks: 'emp_id, asset_id', summary: 'Custody tracking with assign_date & return_date' },
      { name: 'asset_disposal', pk: 'disposal_id', fks: 'asset_id → asset', summary: 'End-of-life retirement & NIST data wipe remarks' },
    ],
  },
  {
    module: '04. Software Licensing',
    tables: [
      { name: 'software_license', pk: 'license_id', fks: '—', summary: 'License keys, seat limits & renewal expiry dates' },
      { name: 'software_assignment', pk: 'soft_assignment_id', fks: 'lic_id, emp_id, asset_id', summary: 'Three-way software + employee + device binding' },
    ],
  },
];

const ER_NODES: Array<{
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  fill: string;
  stroke: string;
  module: string;
  columns: string[];
}> = [
  { id: 'department', label: 'Department', x: 30, y: 28, w: 140, fill: '#EEF2FF', stroke: '#6366F1', module: 'Core', columns: ['PK department_id', 'department_name', 'location', 'manager_name'] },
  { id: 'employee', label: 'Employee', x: 230, y: 28, w: 145, fill: '#EFF6FF', stroke: '#2563EB', module: 'Core', columns: ['PK employee_id', 'FK dept_id', 'employee_name', 'designation', 'email_id'] },
  { id: 'ticket', label: 'Ticket', x: 440, y: 28, w: 140, fill: '#FFF1F2', stroke: '#E11D48', module: 'Support', columns: ['PK ticket_id', 'FK emp_id', 'FK asset_id', 'FK technician_id', 'priority', 'status'] },
  { id: 'ticket_status_history', label: 'Ticket_Status_History', x: 645, y: 28, w: 185, fill: '#ECFDF5', stroke: '#059669', module: 'Support', columns: ['PK history_id', 'FK ticket_id', 'status', 'change_date', 'changed_by'] },

  { id: 'technician', label: 'Technician', x: 30, y: 155, w: 140, fill: '#F0FDFA', stroke: '#0D9488', module: 'Support', columns: ['PK technician_id', 'technician_name', 'specialization', 'email', 'phone'] },
  { id: 'asset_assignment', label: 'Asset_Assignment', x: 230, y: 155, w: 155, fill: '#FFFBEB', stroke: '#D97706', module: 'Lifecycle', columns: ['PK assignment_id', 'FK emp_id', 'FK asset_id', 'assign_date', 'return_date'] },
  { id: 'asset', label: 'Asset', x: 445, y: 155, w: 135, fill: '#EFF6FF', stroke: '#1D4ED8', module: 'Core', columns: ['PK asset_id', 'FK category_id', 'asset_name', 'purchase_date', 'status'] },
  { id: 'asset_category', label: 'Asset_Category', x: 655, y: 155, w: 165, fill: '#F8FAFC', stroke: '#475569', module: 'Core', columns: ['PK category_id', 'category_name', 'description'] },

  { id: 'asset_disposal', label: 'Asset_Disposal', x: 60, y: 282, w: 150, fill: '#F1F5F9', stroke: '#64748B', module: 'Lifecycle', columns: ['PK disposal_id', 'FK asset_id', 'disposal_date', 'reason', 'disposal_type'] },
  { id: 'warranty', label: 'Warranty', x: 250, y: 282, w: 130, fill: '#ECFDF5', stroke: '#10B981', module: 'Lifecycle', columns: ['PK warranty_id', 'FK asset_id', 'provider_name', 'end_date', 'status'] },
  { id: 'maintenance', label: 'Maintenance', x: 440, y: 282, w: 145, fill: '#FEF3C7', stroke: '#B45309', module: 'Lifecycle', columns: ['PK maintenance_id', 'FK asset_id', 'FK technician_id', 'cost DECIMAL(10,2)'] },
  { id: 'software_assignment', label: 'Software_Assignment', x: 645, y: 282, w: 185, fill: '#EFF6FF', stroke: '#3B82F6', module: 'Software', columns: ['PK soft_assignment_id', 'FK lic_id', 'FK emp_id', 'FK asset_id'] },
  { id: 'software_license', label: 'Software_License', x: 645, y: 365, w: 185, fill: '#EEF2FF', stroke: '#4F46E5', module: 'Software', columns: ['PK license_id', 'software_name', 'lic_key', 'expiry_date', 'total_licenses'] },
];

const ER_EDGES: Array<{ from: string; to: string; card: string }> = [
  { from: 'department', to: 'employee', card: '1 : M' },
  { from: 'employee', to: 'ticket', card: '1 : M' },
  { from: 'ticket', to: 'ticket_status_history', card: '1 : M' },
  { from: 'employee', to: 'asset_assignment', card: '1 : M' },
  { from: 'asset', to: 'asset_assignment', card: '1 : M' },
  { from: 'asset_category', to: 'asset', card: '1 : M' },
  { from: 'asset', to: 'maintenance', card: '1 : M' },
  { from: 'technician', to: 'maintenance', card: '1 : M' },
  { from: 'asset', to: 'warranty', card: '1 : M' },
  { from: 'asset', to: 'asset_disposal', card: '1 : 1' },
  { from: 'asset', to: 'software_assignment', card: '1 : M' },
  { from: 'software_license', to: 'software_assignment', card: '1 : M' },
];

const SECURITY_CONTROLS = [
  {
    title: 'Parameterized JDBC PreparedStatements',
    detail: 'All SQL statements in CoreMasterDao, LifecycleDao, SupportTicketDao, and SoftwareLicenseDao use ? bind parameters.',
  },
  {
    title: 'PBKDF2WithHmacSHA256 & Constant-Time Verify',
    detail: 'PasswordHasher derives 256-bit keys over 120,000 iterations with 16-byte SecureRandom salts and MessageDigest.isEqual.',
  },
  {
    title: 'ACID Lifecycle Transactions',
    detail: 'DbConnectionManager disables auto-commit, locks asset state via FOR UPDATE, and rolls back automatically on failure.',
  },
  {
    title: 'Stateless HMAC-SHA256 Bearer RBAC',
    detail: 'SessionTokenManager & SecureHttpServer (com.sun.net.httpserver) enforce ADMIN, TECHNICIAN, and EMPLOYEE roles.',
  },
];

export function JavaArchitectureView() {
  const [files, setFiles] = useState<JavaSourceFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [sourceContent, setSourceContent] = useState<string>('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedEntity, setSelectedEntity] = useState<string>('asset');

  useEffect(() => {
    apiRequest<{ files: JavaSourceFile[] }>('/api/java-sources')
      .then((res) => {
        setFiles(res.files);
        const preferred =
          res.files.find((f) => f.path.endsWith('LifecycleDao.java'))?.path || res.files[0]?.path || '';
        if (preferred) {
          selectFile(preferred);
        }
      })
      .catch(() => setFiles([]));
  }, []);

  async function selectFile(filePath: string) {
    setSelectedPath(filePath);
    setLoadingFile(true);
    try {
      const res = await apiRequest<{ path: string; content: string }>(
        `/api/java-sources/file?path=${encodeURIComponent(filePath)}`
      );
      setSourceContent(res.content);
    } catch {
      setSourceContent('Unable to read source file.');
    } finally {
      setLoadingFile(false);
    }
  }

  async function handleCopy() {
    if (!sourceContent) return;
    await navigator.clipboard.writeText(sourceContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const activeNode = ER_NODES.find((n) => n.id === selectedEntity) || ER_NODES[0];
  const nodeMap = new Map(ER_NODES.map((n) => [n.id, n]));

  return (
    <div className="space-y-6">
      {/* Security Safeguards Strip */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-6 py-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Core Java Secure Execution Architecture</h2>
            <p className="text-xs text-slate-500">
              Pure JDK 17+ implementation in java-core/ with zero external frameworks (no Spring or Hibernate)
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x lg:grid-cols-4 lg:divide-y-0">
          {SECURITY_CONTROLS.map((ctrl) => (
            <div key={ctrl.title} className="p-5">
              <div className="text-sm font-semibold text-slate-900">{ctrl.title}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{ctrl.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive SVG Entity-Relationship Diagram */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Network className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Interactive Relational ER Diagram</h2>
              <p className="text-xs text-slate-500">Click any entity table to inspect its keys, columns, and foreign-key links</p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-500">13 Tables · 4 Modules</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="overflow-x-auto bg-slate-50/70 p-4 lg:col-span-9">
            <svg viewBox="0 0 860 425" className="min-w-[680px] w-full" role="img" aria-label="13-table entity relationship diagram">
              {ER_EDGES.map((edge, idx) => {
                const a = nodeMap.get(edge.from);
                const b = nodeMap.get(edge.to);
                if (!a || !b) return null;
                const x1 = a.x + a.w / 2;
                const y1 = a.y + 22;
                const x2 = b.x + b.w / 2;
                const y2 = b.y + 22;
                const isHighlighted = edge.from === selectedEntity || edge.to === selectedEntity;
                return (
                  <g key={idx}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={isHighlighted ? '#1D4ED8' : '#CBD5E1'}
                      strokeWidth={isHighlighted ? 2.2 : 1.25}
                      strokeDasharray={isHighlighted ? undefined : '4 3'}
                    />
                  </g>
                );
              })}

              {ER_NODES.map((node) => {
                const isSelected = node.id === selectedEntity;
                const isConnected = ER_EDGES.some(
                  (e) => (e.from === selectedEntity && e.to === node.id) || (e.to === selectedEntity && e.from === node.id)
                );
                return (
                  <g
                    key={node.id}
                    onClick={() => setSelectedEntity(node.id)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={node.x}
                      y={node.y}
                      width={node.w}
                      height={44}
                      rx={8}
                      fill={isSelected ? '#1E3A8A' : node.fill}
                      stroke={isSelected ? '#1E40AF' : isConnected ? '#2563EB' : node.stroke}
                      strokeWidth={isSelected || isConnected ? 2 : 1.25}
                    />
                    <text
                      x={node.x + node.w / 2}
                      y={node.y + 21}
                      textAnchor="middle"
                      fill={isSelected ? '#FFFFFF' : '#0F172A'}
                      fontSize="11.5"
                      fontWeight="600"
                    >
                      {node.label}
                    </text>
                    <text
                      x={node.x + node.w / 2}
                      y={node.y + 35}
                      textAnchor="middle"
                      fill={isSelected ? '#BFDBFE' : '#64748B'}
                      fontSize="9.5"
                    >
                      {node.module}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="border-t border-slate-200 bg-white p-5 lg:col-span-3 lg:border-l lg:border-t-0">
            <div className="text-xs font-medium text-slate-400">Selected Table</div>
            <div className="mt-1 font-mono text-base font-bold text-blue-700">{activeNode.id}</div>
            <div className="mt-0.5 text-xs text-slate-500">Module: {activeNode.module}</div>
            <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3">
              {activeNode.columns.map((col) => (
                <div key={col} className="rounded bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-800">
                  {col}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Core Java & SQL Source Code Browser */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <FileCode2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Core Java & MySQL Source Explorer</h2>
              <p className="font-mono text-xs text-slate-500">{selectedPath || 'java-core/'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Source'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <aside className="border-b border-slate-200 bg-slate-50 p-3 lg:col-span-4 lg:border-b-0 lg:border-r">
            <div className="space-y-1">
              {files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => selectFile(f.path)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs transition-colors ${
                    selectedPath === f.path
                      ? 'bg-white font-semibold text-blue-700 shadow-xs'
                      : 'text-slate-700 hover:bg-white/70'
                  }`}
                >
                  <span className="truncate font-mono">{f.path}</span>
                  <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                    {(f.size / 1024).toFixed(1)} KB
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <div className="lg:col-span-8">
            <pre className="max-h-[540px] overflow-auto bg-slate-950 p-5 font-mono text-xs leading-relaxed text-slate-100">
              <code>{loadingFile ? 'Loading file...' : sourceContent}</code>
            </pre>
          </div>
        </div>
      </section>

      {/* 13 Relational Tables across 4 Modules */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-6 py-4">
          <Database className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Relational Schema Dictionary — asset_ticket_management
            </h2>
            <p className="text-xs text-slate-500">
              Primary keys and foreign key constraints enforced identically in MySQL and SQLite
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-2 lg:divide-x">
          {SCHEMA_MODULES.map((mod) => (
            <div key={mod.module} className="p-6">
              <h3 className="text-sm font-semibold text-slate-900">{mod.module}</h3>
              <div className="mt-3 divide-y divide-slate-100">
                {mod.tables.map((t) => (
                  <div key={t.name} className="py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-blue-700">{t.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        PK: {t.pk} · FK: {t.fks}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">{t.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
