import React, { useState } from 'react';
import { Play, RotateCcw, CheckCircle2, XCircle, FastForward } from 'lucide-react';
import api, { formatISTBanner } from '../api';
import { useAuth } from '../AuthContext';
import { Button, Input, PageHeader, DataTable, useToast } from '../components/ui';

export const AdminClockPage: React.FC = () => {
  const { clockState, refreshClock } = useAuth();
  const { showToast } = useToast();
  const [customTime, setCustomTime] = useState('2026-01-02T11:30:00Z');
  const [advDays, setAdvDays] = useState(2);
  const [advHours, setAdvHours] = useState(0);

  // S2 Simulator
  const [simTargetTime, setSimTargetTime] = useState('2026-02-01T12:00:00Z');
  const [simResult, setSimResult] = useState<any>(null);

  // S3 Proof Panel
  const [proofResults, setProofResults] = useState<any[]>([]);
  const [runningProof, setRunningProof] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!clockState?.dev_mode) {
    return (
      <div className="p-8 bg-[var(--color-paper)] rounded-[var(--radius-panel)] border border-[var(--color-border)] text-center text-sm text-[var(--color-muted)]">
        Test clock and proof controls are disabled when DEV_MODE is off.
      </div>
    );
  }

  const handleSetClock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/dev/clock/set', { time: customTime });
      await refreshClock();
      showToast('Test clock updated', 'success');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceClock = async (days: number, hours = 0) => {
    setError('');
    setBusy(true);
    try {
      await api.post('/dev/clock/advance', { days, hours });
      await refreshClock();
      showToast(`Clock advanced by ${days}d ${hours}h`, 'success');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetClock = async () => {
    setError('');
    setBusy(true);
    try {
      await api.post('/dev/clock/reset');
      await refreshClock();
      showToast('Clock reset to live time', 'success');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewSim = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await api.post('/admin/simulate', { grievanceId: 'all', targetTime: simTargetTime });
      setSimResult(res.data);
      showToast('Simulation preview computed (no database writes)', 'info');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleApplySimJump = async () => {
    setError('');
    setBusy(true);
    try {
      await api.post('/dev/clock/set', { time: simTargetTime });
      await refreshClock();
      showToast('Time jump applied to server test clock', 'success');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const runProof = async (testType: 'concurrent_schedulers' | 'simulate_restart' | 'security_self_check') => {
    setRunningProof(true);
    setError('');
    try {
      const res = await api.post('/admin/prove-it', { testType });
      setProofResults((prev) => [res.data, ...prev.filter((p) => p.test !== res.data.test)]);
      showToast(`${res.data.test}: ${res.data.status}`, res.data.status === 'PASS' ? 'success' : 'error');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRunningProof(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Control room · Test clock and proofs"
        description="Persisted server time override, dry-run escalation simulator, and live concurrency/security verification"
      />

      {error && (
        <div role="alert" className="p-3.5 bg-[var(--color-signal-red-soft)] border border-[#E9B5B2] text-[var(--color-signal-red)] rounded-[var(--radius-control)] text-sm">
          {error}
        </div>
      )}

      {/* Control-Room Clock Readout */}
      <section className="bg-[var(--color-asphalt)] text-white rounded-[var(--radius-panel)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-white/65">
              Server clock ({clockState.is_active ? 'Test override active' : 'Following real UTC time'})
            </div>
            <div className="font-display text-[34px] sm:text-[40px] font-bold text-[var(--color-lane-yellow)] tabular-nums leading-tight mt-1">
              {formatISTBanner(clockState.current_time)}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" loading={busy} onClick={() => handleAdvanceClock(1, 0)}>
              +1 day
            </Button>
            <Button variant="secondary" size="sm" loading={busy} onClick={() => handleAdvanceClock(7, 0)}>
              +1 week
            </Button>
            <Button variant="secondary" size="sm" icon={<RotateCcw className="w-3.5 h-3.5" />} loading={busy} onClick={handleResetClock}>
              Reset
            </Button>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 pt-4 border-t border-white/15">
          <form onSubmit={handleSetClock} className="flex flex-wrap gap-2 items-end">
            <div className="flex-1 min-w-[200px]">
              <label htmlFor="exact-iso-time" className="block text-xs text-white/75 mb-1">
                Exact UTC ISO timestamp (Fri 17:00 IST = 2026-01-02T11:30:00Z)
              </label>
              <input
                id="exact-iso-time"
                type="text"
                value={customTime}
                onChange={(e) => setCustomTime(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white/10 text-white border border-white/25 rounded-[var(--radius-control)] tabular-nums"
              />
            </div>
            <Button type="submit" variant="primary" loading={busy}>
              Set clock
            </Button>
          </form>

          <div className="flex flex-wrap gap-2 items-end">
            <div>
              <label htmlFor="adv-days" className="block text-xs text-white/75 mb-1">Days</label>
              <input
                id="adv-days"
                type="number"
                value={advDays}
                onChange={(e) => setAdvDays(Number(e.target.value))}
                className="w-24 px-3 py-2 text-sm bg-white/10 text-white border border-white/25 rounded-[var(--radius-control)] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="adv-hours" className="block text-xs text-white/75 mb-1">Hours</label>
              <input
                id="adv-hours"
                type="number"
                value={advHours}
                onChange={(e) => setAdvHours(Number(e.target.value))}
                className="w-24 px-3 py-2 text-sm bg-white/10 text-white border border-white/25 rounded-[var(--radius-control)] tabular-nums"
              />
            </div>
            <Button
              variant="secondary"
              icon={<FastForward className="w-3.5 h-3.5" />}
              loading={busy}
              onClick={() => handleAdvanceClock(Number(advDays), Number(advHours))}
            >
              Advance
            </Button>
          </div>
        </div>
      </section>

      {/* S2: Escalation Simulator */}
      <section className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-6 space-y-4">
        <div>
          <h2 className="font-display text-[20px] font-semibold text-[var(--color-asphalt)]">
            Escalation simulator (dry run)
          </h2>
          <p className="text-sm text-[var(--color-muted)]">
            Preview which grievances would escalate or breach at a target timestamp with zero database writes.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[240px]">
            <Input
              label="Target UTC ISO time"
              value={simTargetTime}
              onChange={(e) => setSimTargetTime(e.target.value)}
              className="tabular-nums"
            />
          </div>
          <Button variant="secondary" loading={busy} onClick={handlePreviewSim}>
            Preview
          </Button>
          <Button variant="primary" loading={busy} onClick={handleApplySimJump}>
            Apply time jump
          </Button>
        </div>

        {simResult && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-4 text-sm">
              <span>
                Target: <strong className="tabular-nums">{formatISTBanner(simResult.simulation_time)}</strong>
              </span>
              <span className="font-display text-lg font-bold text-[var(--color-sign-green)] tabular-nums">
                {simResult.candidates_count} grievance(s) affected
              </span>
            </div>

            {simResult.simulated_actions.length > 0 && (
              <DataTable
                headers={[
                  { key: 'grv', label: 'Grievance' },
                  { key: 'act', label: 'Simulated transition' },
                  { key: 'lvl', label: 'Level shift' },
                  { key: 'dl', label: 'Simulated new deadline' },
                ]}
              >
                {simResult.simulated_actions.map((a: any) => (
                  <tr key={a.grievance_id}>
                    <td className="px-4 py-2.5 font-display font-semibold tabular-nums">{a.grv_number}</td>
                    <td className="px-4 py-2.5">{a.simulated_action.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-2.5 tabular-nums">L{a.current_level} &rarr; L{a.next_level}</td>
                    <td className="px-4 py-2.5 tabular-nums">
                      {a.simulated_new_deadline ? formatISTBanner(a.simulated_new_deadline) : 'Marked Breached'}
                    </td>
                  </tr>
                ))}
              </DataTable>
            )}
          </div>
        )}
      </section>

      {/* S3: Live Proof Panel */}
      <section className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-6 space-y-4">
        <div>
          <h2 className="font-display text-[20px] font-semibold text-[var(--color-asphalt)]">
            Live proof panel
          </h2>
          <p className="text-sm text-[var(--color-muted)]">
            Run concurrency, restart durability, and canary leak checks directly against PostgreSQL.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button variant="primary" icon={<Play className="w-3.5 h-3.5" />} loading={runningProof} onClick={() => runProof('concurrent_schedulers')}>
            Run 2 schedulers at once
          </Button>
          <Button variant="secondary" icon={<Play className="w-3.5 h-3.5" />} loading={runningProof} onClick={() => runProof('simulate_restart')}>
            Simulate restart
          </Button>
          <Button variant="secondary" icon={<Play className="w-3.5 h-3.5" />} loading={runningProof} onClick={() => runProof('security_self_check')}>
            Security self-check
          </Button>
        </div>

        {proofResults.length > 0 && (
          <DataTable
            headers={[
              { key: 'test', label: 'Verification' },
              { key: 'res', label: 'Outcome' },
              { key: 'counts', label: 'Key counts' },
              { key: 'msg', label: 'Explanation' },
            ]}
          >
            {proofResults.map((r) => {
              const pass = r.status === 'PASS';
              return (
                <tr key={r.test}>
                  <td className="px-4 py-3 font-medium text-[var(--color-asphalt)] whitespace-nowrap">{r.test}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[var(--radius-control)] text-xs font-semibold border ${
                        pass
                          ? 'bg-[var(--color-sign-green-soft)] text-[var(--color-sign-green)] border-[#B7DBCF]'
                          : 'bg-[var(--color-signal-red-soft)] text-[var(--color-signal-red)] border-[#E9B5B2]'
                      }`}
                    >
                      {pass ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-display font-bold text-base tabular-nums whitespace-nowrap">
                    {r.details.escalations_created_count !== undefined && (
                      <span>{r.details.escalations_created_count} escalation · {r.details.duplicate_attempts_rejected} rejected</span>
                    )}
                    {r.details.second_run_escalations !== undefined && (
                      <span>{r.details.second_run_escalations} duplicate on restart</span>
                    )}
                    {r.details.leaked_in_public_comments !== undefined && (
                      <span>{r.details.leaked_in_public_comments + r.details.leaked_in_contractor_notifications + r.details.leaked_in_public_audit} canary leaks</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--color-muted)]">{r.details.message}</td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </section>
    </div>
  );
};
