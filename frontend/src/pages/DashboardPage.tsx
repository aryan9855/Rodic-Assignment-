import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FolderOpen } from 'lucide-react';
import api from '../api';
import { useAuth } from '../AuthContext';
import { Button, PageHeader, StatStrip, Skeleton, EmptyState, DataTable } from '../components/ui';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [grievances, setGrievances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/dashboard'), api.get('/grievances')])
      .then(([dRes, gRes]) => {
        setData(dRes.data);
        setGrievances(gRes.data || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="p-4 bg-[var(--color-signal-red-soft)] text-[var(--color-signal-red)] rounded-[var(--radius-panel)] border border-[#E9B5B2] text-sm">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const dueSoonCount = grievances.filter((g) => g.sla_risk === 'due_within_1_day').length;
  const overdueCount = grievances.filter((g) => g.sla_risk === 'overdue' && g.status !== 'Breached').length;

  const levelEntries = [
    { label: 'Level 1 · Package engineer', count: data.open_by_level?.[1] || 0, color: 'bg-[var(--color-sign-green)]' },
    { label: 'Level 2 · Project director', count: data.open_by_level?.[2] || 0, color: 'bg-[var(--color-lane-yellow)]' },
    { label: 'Level 3 · Chief engineer', count: data.open_by_level?.[3] || 0, color: 'bg-[var(--color-signal-red)]' },
  ];
  const maxLevel = Math.max(1, ...levelEntries.map((l) => l.count));

  const categoryEntries = Object.entries(data.open_by_category || {}).map(([name, count]) => ({
    name,
    count: Number(count),
  }));
  const maxCategory = Math.max(1, ...categoryEntries.map((c) => c.count));

  const bucketKeys = ['0-7', '8-15', '16-30', '30+'];
  const maxBucket = Math.max(1, ...bucketKeys.map((k) => Number(data.ageing_buckets?.[k] || 0)));
  const totalGrievances = Number(data.total_grievances || 0);
  const breachRatePercent = totalGrievances > 0
    ? ((Number(data.breached_count || 0) / totalGrievances) * 100).toFixed(1)
    : '0.0';

  const sortedOfficers = [...(data.officer_performance || [])].sort(
    (a, b) => b.breach_rate_percent - a.breach_rate_percent || b.at_risk_count - a.at_risk_count
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Grievance Dashboard"
        description="Working-day SLA health, ageing distribution, and officer accountability across packages"
        actions={
          <div className="flex gap-2">
            {user?.role === 'CONTRACTOR' && (
              <Link to="/grievances/new">
                <Button variant="primary">Raise grievance</Button>
              </Link>
            )}
            <Link to="/grievances">
              <Button variant={user?.role === 'CONTRACTOR' ? 'secondary' : 'primary'} icon={<ArrowRight className="w-4 h-4" />}>
                {user?.role === 'CONTRACTOR' ? 'My grievances' : 'Open inbox'}
              </Button>
            </Link>
          </div>
        }
      />

      <div
        aria-label="Variants enabled: A, B, C, D"
        className="flex flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-paper)] px-4 py-3"
      >
        <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">Variants Enabled</span>
        {['A', 'B', 'C', 'D'].map((variant) => (
          <span
            key={variant}
            className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[var(--color-sign-green-soft)] px-2 text-xs font-bold text-[var(--color-sign-green)]"
          >
            {variant}
          </span>
        ))}
      </div>

      {/* Single KPI Strip with vertical dividers */}
      <StatStrip
        items={[
          { label: 'Open grievances', value: data.open_count, sublabel: `of ${data.total_grievances} total`, tone: 'default' },
          { label: 'Due within 1 day', value: dueSoonCount, sublabel: 'Requires immediate action', tone: dueSoonCount > 0 ? 'yellow' : 'default' },
          { label: 'Overdue', value: overdueCount, sublabel: 'Pending escalation cycle', tone: overdueCount > 0 ? 'red' : 'default' },
          { label: 'Breach Rate', value: `${breachRatePercent}%`, sublabel: `${data.breached_count} of ${totalGrievances} grievances breached`, tone: data.breached_count > 0 ? 'red' : 'default' },
          { label: 'Avg resolution', value: `${data.avg_resolution_working_days}d`, sublabel: `${data.resolved_count} resolved in working days`, tone: 'green' },
        ]}
      />

      {data.total_grievances === 0 ? (
        <EmptyState
          icon={<FolderOpen className="w-8 h-8" />}
          title="No grievances yet"
          description="No grievances have been recorded in this workspace yet."
        />
      ) : (
        <>
          {/* Level & Category horizontal bar panels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-5 space-y-4">
              <div>
                <h2 className="font-display text-[20px] font-semibold text-[var(--color-asphalt)]">
                  Open by escalation level
                </h2>
                <p className="text-xs text-[var(--color-muted)]">Active grievances currently held at each tier</p>
              </div>
              <div className="space-y-3.5">
                {levelEntries.map((lvl) => (
                  <div key={lvl.label} className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium text-[var(--color-asphalt)]">{lvl.label}</span>
                      <span className="font-display font-bold text-base tabular-nums">{lvl.count}</span>
                    </div>
                    <div className="h-3 w-full bg-[var(--color-road)] rounded-[3px] overflow-hidden">
                      <div
                        className={`h-full ${lvl.color} rounded-[3px]`}
                        style={{ width: `${Math.round((lvl.count / maxLevel) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-5 space-y-4">
              <div>
                <h2 className="font-display text-[20px] font-semibold text-[var(--color-asphalt)]">
                  Open by category
                </h2>
                <p className="text-xs text-[var(--color-muted)]">Distribution across contract issue types</p>
              </div>
              {categoryEntries.length === 0 ? (
                <p className="text-sm text-[var(--color-muted)]">No open grievances across categories.</p>
              ) : (
                <div className="space-y-3">
                  {categoryEntries.map((cat) => (
                    <div key={cat.name} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-[var(--color-asphalt)]">{cat.name}</span>
                        <span className="font-display font-bold text-base tabular-nums">{cat.count}</span>
                      </div>
                      <div className="h-2.5 w-full bg-[var(--color-road)] rounded-[3px] overflow-hidden">
                        <div
                          className="h-full bg-[var(--color-asphalt)] rounded-[3px]"
                          style={{ width: `${Math.round((cat.count / maxCategory) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Ageing buckets and S8 officer risk radar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-5 space-y-4">
              <div>
                <h2 className="font-display text-[20px] font-semibold text-[var(--color-asphalt)]">
                  Ageing buckets (working days)
                </h2>
                <p className="text-xs text-[var(--color-muted)]">Open grievance age excluding weekends and holidays</p>
              </div>

              <div className="h-44 flex items-end justify-around gap-4 pt-6 border-b border-[var(--color-border)] pb-3">
                {bucketKeys.map((bucket) => {
                  const val = Number(data.ageing_buckets?.[bucket] || 0);
                  const heightPct = val > 0 ? Math.max(14, Math.round((val / maxBucket) * 100)) : 4;
                  const barCls =
                    bucket === '30+'
                      ? 'bg-[var(--color-signal-red)]'
                      : bucket === '16-30'
                      ? 'bg-[var(--color-lane-yellow)]'
                      : 'bg-[var(--color-sign-green)]';
                  return (
                    <div key={bucket} className="flex-1 flex flex-col items-center h-full justify-end">
                      <span className="font-display font-bold text-lg text-[var(--color-asphalt)] tabular-nums mb-1.5">
                        {val}
                      </span>
                      <div className="w-full max-w-[56px] bg-[var(--color-road)] rounded-t-[4px] flex items-end h-28 overflow-hidden">
                        <div className={`w-full ${barCls} rounded-t-[4px]`} style={{ height: `${heightPct}%` }} />
                      </div>
                      <span className="text-xs font-medium text-[var(--color-muted)] mt-2 tabular-nums">{bucket}d</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-5 space-y-4">
              <div>
                <h2 className="font-display text-[20px] font-semibold text-[var(--color-asphalt)]">
                  S8 SLA Risk Radar
                </h2>
                <p className="text-xs text-[var(--color-muted)]">Officer breach rates and open grievances at risk, sorted by breach percentage</p>
              </div>

              {sortedOfficers.length === 0 ? (
                <p className="text-sm text-[var(--color-muted)]">No officer metrics available.</p>
              ) : (
                <DataTable
                  headers={[
                    { key: 'officer', label: 'Officer' },
                    { key: 'assigned', label: 'Assigned', align: 'right' },
                    { key: 'risk', label: 'At risk', align: 'right' },
                    { key: 'breached', label: 'Breached', align: 'right' },
                    { key: 'rate', label: 'Breach rate', align: 'right' },
                  ]}
                >
                  {sortedOfficers.map((off) => (
                    <tr key={off.officer_id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--color-asphalt)]">{off.officer_name}</div>
                        <div className="text-xs text-[var(--color-muted)]">{String(off.role).replace(/_/g, ' ')}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{off.total_assigned}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{off.at_risk_count}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{off.breached_count}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{off.breach_rate_percent}%</td>
                    </tr>
                  ))}
                </DataTable>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
};
