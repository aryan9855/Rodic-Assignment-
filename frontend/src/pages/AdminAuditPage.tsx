import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';
import api, { formatISTBanner } from '../api';
import { Button, Input, Select, PageHeader, DataTable, TableSkeleton, useToast } from '../components/ui';

export const AdminAuditPage: React.FC = () => {
  const { showToast } = useToast();
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [verifyResult, setVerifyResult] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);

  const [entityFilter, setEntityFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');

  useEffect(() => {
    api
      .get('/admin/audit?limit=150')
      .then((res) => {
        setLogs(res.data.data);
        setTotal(res.data.total);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const res = await api.get('/admin/audit/verify');
      setVerifyResult(res.data);
      showToast(
        res.data.valid ? 'Audit chain verified' : `Tamper detected at row #${res.data.brokenRowId}`,
        res.data.valid ? 'success' : 'error'
      );
    } finally {
      setVerifying(false);
    }
  };

  const formatVal = (val: any) => {
    if (!val) return '-';
    const obj = typeof val === 'string' ? (() => { try { return JSON.parse(val); } catch { return val; } })() : val;
    if (typeof obj !== 'object') return String(obj);
    return Object.entries(obj)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(' · ');
  };

  const filtered = logs.filter((r) => {
    if (entityFilter && r.entity_type !== entityFilter) return false;
    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      return (
        r.action?.toLowerCase().includes(q) ||
        r.performer_name?.toLowerCase().includes(q) ||
        String(r.entity_id || '').includes(q)
      );
    }
    return true;
  });

  const entityTypes = Array.from(new Set(logs.map((l) => l.entity_type)));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tamper-evident audit trail"
        description={`Append-only SHA-256 hash-chained log (${total} total events)`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {verifyResult && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold border ${
                  verifyResult.valid
                    ? 'bg-[var(--color-sign-green-soft)] text-[var(--color-sign-green)] border-[#B7DBCF]'
                    : 'bg-[var(--color-signal-red-soft)] text-[var(--color-signal-red)] border-[#E9B5B2]'
                }`}
              >
                {verifyResult.valid ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                {verifyResult.valid ? 'Integrity: verified' : `Broken at #${verifyResult.brokenRowId}`}
              </span>
            )}
            <Button variant="primary" icon={<ShieldCheck className="w-4 h-4" />} loading={verifying} onClick={handleVerify}>
              Verify now
            </Button>
          </div>
        }
      />

      {verifyResult && !verifyResult.valid && (
        <div role="alert" className="p-4 rounded-[var(--radius-control)] bg-[var(--color-signal-red-soft)] border border-[#E9B5B2] text-sm text-[var(--color-signal-red)]">
          {verifyResult.reason}
        </div>
      )}

      {/* Filter toolbar */}
      <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-4 flex flex-wrap gap-3">
        <div className="flex-1 min-w-[200px]">
          <Input
            aria-label="Search audit events"
            placeholder="Filter by action, performer, or entity ID..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
          />
        </div>
        <Select aria-label="Filter by entity type" value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)} className="w-48">
          <option value="">All entity types</option>
          {entityTypes.map((et) => (
            <option key={et} value={et}>{et}</option>
          ))}
        </Select>
      </div>

      {loading ? (
        <TableSkeleton rows={8} />
      ) : (
        <DataTable
          headers={[
            { key: 'id', label: 'Seq' },
            { key: 'who', label: 'Who' },
            { key: 'what', label: 'What' },
            { key: 'diff', label: 'Old to new' },
            { key: 'when', label: 'When (IST)' },
          ]}
        >
          {filtered.map((row) => (
            <tr key={row.id} className="hover:bg-[var(--color-road)]/60 align-top">
              <td className="px-4 py-3 font-display font-semibold tabular-nums whitespace-nowrap">
                #{row.id}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <div className="font-medium text-[var(--color-asphalt)]">{row.performer_name || 'System scheduler'}</div>
                {row.is_internal && (
                  <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-[var(--color-lane-yellow-soft)] text-[#6E5000] text-[11px] font-medium">
                    Internal only
                  </span>
                )}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <div className="font-medium text-[var(--color-asphalt)]">{row.action.replace(/_/g, ' ')}</div>
                <div className="text-xs text-[var(--color-muted)] tabular-nums">
                  {row.entity_type} {row.entity_id ? `#${row.entity_id}` : ''}
                </div>
              </td>
              <td className="px-4 py-3 text-xs text-[var(--color-muted)] max-w-md">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="line-through">{formatVal(row.old_value)}</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                  <span className="text-[var(--color-asphalt)] font-medium">{formatVal(row.new_value)}</span>
                </div>
              </td>
              <td className="px-4 py-3 text-xs text-[var(--color-muted)] whitespace-nowrap tabular-nums">
                {formatISTBanner(row.performed_at)}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
};
