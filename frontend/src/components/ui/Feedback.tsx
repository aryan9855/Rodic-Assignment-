import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';

/* ---------------- PageHeader ---------------- */
export const PageHeader: React.FC<{
  title: string;
  description?: string;
  actions?: React.ReactNode;
}> = ({ title, description, actions }) => (
  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
    <div>
      <h1 className="font-display text-[28px] font-bold leading-tight text-[var(--color-asphalt)]">
        {title}
      </h1>
      {description && (
        <p className="text-sm text-[var(--color-muted)] mt-1">{description}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/* ---------------- StatStrip ---------------- */
export interface StatItem {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: 'default' | 'green' | 'yellow' | 'red';
}

export const StatStrip: React.FC<{ items: StatItem[] }> = ({ items }) => {
  const toneColor: Record<string, string> = {
    default: 'text-[var(--color-asphalt)]',
    green: 'text-[var(--color-sign-green)]',
    yellow: 'text-[#8F6800]',
    red: 'text-[var(--color-signal-red)]',
  };

  return (
    <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-border)]">
      {items.map((item, idx) => (
        <div key={idx} className="p-4 sm:p-5">
          <div className="text-xs font-medium text-[var(--color-muted)]">{item.label}</div>
          <div className={`font-display text-[28px] font-bold leading-tight mt-1 tabular-nums ${toneColor[item.tone || 'default']}`}>
            {item.value}
          </div>
          {item.sublabel && (
            <div className="text-xs text-[var(--color-muted)] mt-1 tabular-nums">{item.sublabel}</div>
          )}
        </div>
      ))}
    </div>
  );
};

/* ---------------- Tabs ---------------- */
export interface TabOption {
  id: string;
  label: string;
  badge?: string | number;
  highlight?: boolean;
  icon?: React.ReactNode;
}

export const Tabs: React.FC<{
  tabs: TabOption[];
  activeId: string;
  onChange: (id: string) => void;
}> = ({ tabs, activeId, onChange }) => (
  <div role="tablist" className="flex flex-wrap border-b border-[var(--color-border)] bg-[var(--color-paper)] px-2">
    {tabs.map((t) => {
      const active = t.id === activeId;
      return (
        <button
          key={t.id}
          role="tab"
          aria-selected={active}
          onClick={() => onChange(t.id)}
          className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            active
              ? t.highlight
                ? 'border-[var(--color-lane-yellow)] text-[var(--color-asphalt)]'
                : 'border-[var(--color-sign-green)] text-[var(--color-sign-green)]'
              : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-asphalt)]'
          }`}
        >
          {t.icon}
          <span>{t.label}</span>
          {t.badge !== undefined && (
            <span className="px-1.5 py-0.5 text-xs rounded-[var(--radius-control)] bg-[var(--color-road)] text-[var(--color-asphalt)] tabular-nums">
              {t.badge}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

/* ---------------- Dialog ---------------- */
export const Dialog: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}> = ({ open, title, onClose, children, footer }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#22282D]/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div
        className="w-full max-w-xl bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] overflow-hidden"
        style={{ boxShadow: 'var(--shadow-overlay)' }}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
          <h2 id="dialog-title" className="font-display text-[20px] font-semibold text-[var(--color-asphalt)]">
            {title}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:bg-[var(--color-road)] hover:text-[var(--color-asphalt)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 max-h-[70vh] overflow-y-auto">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 bg-[var(--color-road)] border-t border-[var(--color-border)] flex justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- Toast ---------------- */
interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

const ToastContext = createContext<{ showToast: (text: string, tone?: 'success' | 'error' | 'info') => void } | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div aria-live="polite" className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => {
          const icon =
            t.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[var(--color-sign-green)] shrink-0" />
            ) : t.tone === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-[var(--color-signal-red)] shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-[var(--color-asphalt)] shrink-0" />
            );
          const border =
            t.tone === 'success'
              ? 'border-l-4 border-l-[var(--color-sign-green)]'
              : t.tone === 'error'
              ? 'border-l-4 border-l-[var(--color-signal-red)]'
              : 'border-l-4 border-l-[var(--color-lane-yellow)]';
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-control)] text-sm text-[var(--color-asphalt)] ${border}`}
              style={{ boxShadow: 'var(--shadow-overlay)' }}
            >
              <div className="flex items-center gap-2.5">
                {icon}
                <span>{t.text}</span>
              </div>
              <button
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-[var(--color-muted)] hover:text-[var(--color-asphalt)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) return { showToast: () => {} };
  return ctx;
}

/* ---------------- EmptyState ---------------- */
export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}> = ({ title, description, action, icon }) => (
  <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-10 text-center">
    {icon && <div className="mx-auto mb-3 text-[var(--color-muted)] flex justify-center">{icon}</div>}
    <h3 className="font-display text-[16px] font-semibold text-[var(--color-asphalt)]">{title}</h3>
    {description && <p className="text-sm text-[var(--color-muted)] mt-1 mx-auto">{description}</p>}
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

/* ---------------- Skeleton ---------------- */
export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div className={`animate-pulse bg-[#E2E6E9] rounded-[var(--radius-control)] ${className}`} aria-hidden="true" />
);

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 6 }) => (
  <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] overflow-hidden divide-y divide-[var(--color-border)]">
    <div className="px-4 py-3 bg-[var(--color-road)] flex gap-4">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-4 w-32" />
    </div>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="px-4 py-4 flex items-center gap-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 flex-1" />
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-4 w-28" />
      </div>
    ))}
  </div>
);

/* ---------------- Table ---------------- */
export const DataTable: React.FC<{
  headers: { key: string; label: string; align?: 'left' | 'right' }[];
  children: React.ReactNode;
}> = ({ headers, children }) => (
  <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left border-collapse">
        <thead className="bg-[var(--color-road)] border-b border-[var(--color-border)] sticky top-0 z-10">
          <tr>
            {headers.map((h) => (
              <th
                key={h.key}
                scope="col"
                className={`px-4 py-3 text-xs font-semibold text-[var(--color-muted)] whitespace-nowrap ${
                  h.align === 'right' ? 'text-right' : 'text-left'
                }`}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border)]">{children}</tbody>
      </table>
    </div>
  </div>
);
