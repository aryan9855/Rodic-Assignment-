import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  PauseCircle,
  Clock,
  Send,
  Eye,
  RotateCcw,
  Check,
  Calendar,
} from 'lucide-react';
import { formatISTBanner } from '../../api';

export function formatWorkingHours(hours: number | undefined): string {
  if (!hours || hours <= 0) return '0h 0m';
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${h}h ${m}m`;
}

export const StatusChip: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
    Submitted: {
      label: 'Submitted',
      cls: 'bg-[var(--color-road)] text-[var(--color-asphalt)] border-[var(--color-border)]',
      icon: <Send className="w-3 h-3" />,
    },
    Acknowledged: {
      label: 'Acknowledged',
      cls: 'bg-[var(--color-sign-green-soft)] text-[var(--color-sign-green)] border-[#B7DBCF]',
      icon: <Check className="w-3 h-3" />,
    },
    UnderReview: {
      label: 'Under review',
      cls: 'bg-[var(--color-sign-green-soft)] text-[var(--color-sign-green)] border-[#B7DBCF]',
      icon: <Eye className="w-3 h-3" />,
    },
    AwaitingContractor: {
      label: 'Awaiting contractor',
      cls: 'bg-[var(--color-lane-yellow-soft)] text-[#7A5900] border-[#E8CF7C]',
      icon: <PauseCircle className="w-3 h-3" />,
    },
    Resolved: {
      label: 'Resolved',
      cls: 'bg-[var(--color-sign-green)] text-white border-[var(--color-sign-green)]',
      icon: <CheckCircle2 className="w-3 h-3" />,
    },
    Closed: {
      label: 'Closed',
      cls: 'bg-[#E5E9EC] text-[var(--color-asphalt)] border-[var(--color-border)]',
      icon: <CheckCircle2 className="w-3 h-3" />,
    },
    Reopened: {
      label: 'Reopened',
      cls: 'bg-[var(--color-lane-yellow-soft)] text-[#7A5900] border-[#E8CF7C]',
      icon: <RotateCcw className="w-3 h-3" />,
    },
    Breached: {
      label: 'Breached',
      cls: 'bg-[var(--color-signal-red)] text-white border-[var(--color-signal-red)]',
      icon: <XCircle className="w-3 h-3" />,
    },
  };

  const cfg = map[status] || map.Submitted;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[var(--radius-control)] text-xs font-medium border whitespace-nowrap ${cfg.cls}`}>
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const RiskBadge: React.FC<{ risk?: string; workingHoursLeft?: number; showHours?: boolean }> = ({
  risk,
  workingHoursLeft,
  showHours = false,
}) => {
  const configs: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
    on_track: {
      label: 'On track',
      cls: 'bg-[var(--color-sign-green-soft)] text-[var(--color-sign-green)] border-[#B7DBCF]',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    due_within_1_day: {
      label: 'Due within 1 day',
      cls: 'bg-[var(--color-lane-yellow-soft)] text-[#7A5900] border-[#E8CF7C]',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    overdue: {
      label: 'Overdue',
      cls: 'bg-[var(--color-signal-red-soft)] text-[var(--color-signal-red)] border-[#E9B5B2]',
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
    paused: {
      label: 'Clock paused',
      cls: 'bg-[var(--color-lane-yellow-soft)] text-[#7A5900] border-[#E8CF7C]',
      icon: <PauseCircle className="w-3.5 h-3.5" />,
    },
    resolved: {
      label: 'Completed',
      cls: 'bg-[var(--color-road)] text-[var(--color-muted)] border-[var(--color-border)]',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
  };

  const cfg = configs[risk || 'on_track'] || configs.on_track;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[var(--radius-control)] text-xs font-medium border whitespace-nowrap ${cfg.cls}`}>
        {cfg.icon}
        <span>{cfg.label}</span>
      </span>
      {showHours && workingHoursLeft !== undefined && workingHoursLeft > 0 && risk !== 'paused' && risk !== 'resolved' && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-control)] text-xs font-medium bg-[var(--color-road)] text-[var(--color-asphalt)] border border-[var(--color-border)] tabular-nums">
          <Clock className="w-3 h-3 text-[var(--color-muted)]" />
          {formatWorkingHours(workingHoursLeft)} left
        </span>
      )}
    </div>
  );
};

export const DateChip: React.FC<{ date?: string | null; label?: string }> = ({ date, label }) => (
  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-asphalt)] tabular-nums">
    <Calendar className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0" />
    {label && <span className="text-[var(--color-muted)]">{label}:</span>}
    <span className="font-medium">{formatISTBanner(date)}</span>
  </span>
);

export const Tooltip: React.FC<{ text: string; children: React.ReactNode }> = ({ text, children }) => (
  <span className="relative group inline-flex items-center">
    {children}
    <span
      role="tooltip"
      className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-asphalt)] text-white text-xs whitespace-nowrap z-30"
      style={{ boxShadow: 'var(--shadow-overlay)' }}
    >
      {text}
    </span>
  </span>
);
