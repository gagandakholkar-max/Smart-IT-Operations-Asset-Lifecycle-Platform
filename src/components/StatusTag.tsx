import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';

const STATUS_STYLES: Record<string, { text: string; bg: string; border: string; icon: 'ok' | 'warn' | 'err' | 'maint' | 'clock' | 'info' }> = {
  Available: { text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', icon: 'ok' },
  Active: { text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', icon: 'ok' },
  Resolved: { text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', icon: 'ok' },
  Assigned: { text: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200', icon: 'info' },
  'In Progress': { text: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200', icon: 'clock' },
  Open: { text: 'text-amber-800', bg: 'bg-amber-50', border: 'border-amber-200', icon: 'warn' },
  'Under Maintenance': { text: 'text-amber-800', bg: 'bg-amber-50', border: 'border-amber-200', icon: 'maint' },
  'Expiring Soon': { text: 'text-amber-800', bg: 'bg-amber-50', border: 'border-amber-200', icon: 'warn' },
  Damaged: { text: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', icon: 'err' },
  Expired: { text: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', icon: 'err' },
  Critical: { text: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', icon: 'err' },
  High: { text: 'text-amber-800', bg: 'bg-amber-50', border: 'border-amber-200', icon: 'warn' },
  Medium: { text: 'text-slate-700', bg: 'bg-slate-100', border: 'border-slate-200', icon: 'clock' },
  Low: { text: 'text-slate-600', bg: 'bg-slate-50', border: 'border-slate-200', icon: 'info' },
  Disposed: { text: 'text-slate-600', bg: 'bg-slate-100', border: 'border-slate-300', icon: 'err' },
  Closed: { text: 'text-slate-600', bg: 'bg-slate-100', border: 'border-slate-300', icon: 'ok' },
};

export function StatusTag({ label }: { label: string }) {
  const style = STATUS_STYLES[label] || {
    text: 'text-slate-700',
    bg: 'bg-slate-50',
    border: 'border-slate-200',
    icon: 'info' as const,
  };

  const IconComp =
    style.icon === 'ok'
      ? CheckCircle2
      : style.icon === 'warn'
        ? AlertCircle
        : style.icon === 'err'
          ? XCircle
          : style.icon === 'maint'
            ? Wrench
            : style.icon === 'clock'
              ? Clock
              : ShieldAlert;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style.bg} ${style.border} ${style.text}`}
    >
      <IconComp className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
