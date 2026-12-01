import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, FileText, Zap } from 'lucide-react';
import api, { formatISTBanner, formatINR } from '../api';
import { useAuth } from '../AuthContext';
import {
  Button,
  Input,
  Select,
  StatusChip,
  RiskBadge,
  MiniRoad,
  PageHeader,
  DataTable,
  TableSkeleton,
  EmptyState,
} from '../components/ui';

export const GrievancesListPage: React.FC = () => {
  const { user } = useAuth();
  const [grievances, setGrievances] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [packageFilter, setPackageFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [assignedToMe, setAssignedToMe] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const params: any = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (packageFilter) params.package_id = packageFilter;
      if (categoryFilter) params.category_id = categoryFilter;
      if (assignedToMe) params.assigned_to_me = 'true';

      const res = await api.get('/grievances', { params });
      setGrievances(res.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.all([api.get('/lookups/packages'), api.get('/lookups/categories')])
      .then(([p, c]) => {
        setPackages(p.data);
        setCategories(c.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadData();
  }, [statusFilter, packageFilter, categoryFilter, assignedToMe]);

  const isContractor = user?.role === 'CONTRACTOR';
  const isOfficer = user?.role?.startsWith('OFFICER_');

  const visibleGrievances = levelFilter
    ? grievances.filter((g) => String(g.level) === levelFilter)
    : grievances;

  return (
    <div className="space-y-5">
      <PageHeader
        title={isContractor ? 'My grievances' : 'Grievance inbox'}
        description={
          isOfficer
            ? 'Sorted by SLA urgency so overdue and due-soon items stay at the top'
            : 'Track grievance progress, paused clocks, and resolution deadlines'
        }
        actions={
          isContractor ? (
            <Link to="/grievances/new">
              <Button variant="primary" icon={<Plus className="w-4 h-4" />}>
                Raise grievance
              </Button>
            </Link>
          ) : undefined
        }
      />

      {/* Filter Toolbar */}
      <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-2.5 pointer-events-none" />
          <Input
            aria-label="Search grievances"
            type="text"
            placeholder="Search grievance number, subject, reference..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            className="pl-9"
          />
        </div>

        <div className="w-40">
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {['Submitted', 'Acknowledged', 'UnderReview', 'AwaitingContractor', 'Resolved', 'Closed', 'Breached'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
        </div>

        <div className="w-44">
          <Select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>

        <div className="w-32">
          <Select
            aria-label="Filter by level"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
          >
            <option value="">All levels</option>
            <option value="1">Level 1</option>
            <option value="2">Level 2</option>
            <option value="3">Level 3</option>
          </Select>
        </div>

        <div className="w-36">
          <Select
            aria-label="Filter by package"
            value={packageFilter}
            onChange={(e) => setPackageFilter(e.target.value)}
          >
            <option value="">All packages</option>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>{p.code}</option>
            ))}
          </Select>
        </div>

        {isOfficer && (
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-asphalt)] cursor-pointer px-1">
            <input
              type="checkbox"
              checked={assignedToMe}
              onChange={(e) => setAssignedToMe(e.target.checked)}
              className="rounded border-[var(--color-border)] accent-[var(--color-sign-green)]"
            />
            Assigned to me
          </label>
        )}

        <Button variant="secondary" onClick={loadData}>
          Apply
        </Button>
      </div>

      {error && (
        <div role="alert" className="p-3.5 bg-[var(--color-signal-red-soft)] border border-[#E9B5B2] text-[var(--color-signal-red)] rounded-[var(--radius-control)] text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={6} />
      ) : visibleGrievances.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-8 h-8" />}
          title="No grievances yet"
          description={
            isContractor
              ? 'No grievances yet. Raise one when something is blocking your work.'
              : 'No grievances match the selected filters.'
          }
          action={
            isContractor ? (
              <Link to="/grievances/new">
                <Button variant="primary" icon={<Plus className="w-4 h-4" />}>
                  Raise grievance
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop Dense Table */}
          <div className="hidden md:block">
            <DataTable
              headers={[
                { key: 'grv', label: 'Grievance' },
                { key: 'subject', label: 'Subject & context' },
                { key: 'road', label: 'Progress' },
                { key: 'status', label: 'Status' },
                { key: 'risk', label: 'SLA risk' },
                { key: 'deadline', label: 'Current deadline' },
                { key: 'amount', label: 'Amount', align: 'right' },
              ]}
            >
              {visibleGrievances.map((g) => (
                <tr
                  key={g.id}
                  className="hover:bg-[var(--color-road)]/70 transition-colors focus-within:bg-[var(--color-road)]"
                >
                  <td className="px-3 py-3 whitespace-nowrap align-top">
                    <Link
                      to={`/grievances/${g.id}`}
                      className="font-display font-semibold text-sm text-[var(--color-sign-green)] hover:underline tabular-nums"
                    >
                      {g.grv_number}
                    </Link>
                    {g.skip_l1 && (
                      <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] text-[#6E5000] text-[11px] font-medium">
                        <Zap className="w-3 h-3" /> Fast-tracked
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 max-w-[230px] align-top">
                    <Link
                      to={`/grievances/${g.id}`}
                      className="font-medium text-[var(--color-asphalt)] hover:text-[var(--color-sign-green)] block truncate"
                    >
                      {g.subject}
                    </Link>
                    <div className="text-xs text-[var(--color-muted)] mt-0.5 truncate">
                      {g.package_code} · {g.category_name}
                      {!isContractor && g.company_name ? ` · ${g.company_name}` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-3 align-top">
                    <MiniRoad level={g.level} status={g.status} skipL1={g.skip_l1} />
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap align-top">
                    <StatusChip status={g.status} />
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap align-top">
                    <RiskBadge risk={g.sla_risk} />
                  </td>
                  <td className="px-3 py-3 text-xs text-[var(--color-asphalt)] whitespace-nowrap align-top tabular-nums">
                    <div className="font-medium">{formatISTBanner(g.current_deadline)}</div>
                    {g.original_deadline !== g.current_deadline && (
                      <div className="text-[11px] text-[var(--color-muted)] line-through mt-0.5">
                        Orig: {formatISTBanner(g.original_deadline)}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right font-display font-semibold text-sm text-[var(--color-asphalt)] whitespace-nowrap align-top tabular-nums">
                    {formatINR(g.amount_inr)}
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>

          {/* Mobile Stacked Rows */}
          <div className="md:hidden divide-y divide-[var(--color-border)] bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] overflow-hidden">
            {visibleGrievances.map((g) => (
              <Link
                key={g.id}
                to={`/grievances/${g.id}`}
                className="block p-4 space-y-2.5 hover:bg-[var(--color-road)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold text-sm text-[var(--color-sign-green)] tabular-nums">
                    {g.grv_number}
                  </span>
                  <StatusChip status={g.status} />
                </div>
                <div className="font-medium text-sm text-[var(--color-asphalt)]">{g.subject}</div>
                <div className="text-xs text-[var(--color-muted)]">
                  {g.package_code} · {g.category_name} · {formatINR(g.amount_inr)}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <MiniRoad level={g.level} status={g.status} skipL1={g.skip_l1} />
                  <RiskBadge risk={g.sla_risk} />
                </div>
                <div className="text-xs text-[var(--color-muted)] tabular-nums">
                  Due: {formatISTBanner(g.current_deadline)}
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
