import React from 'react';
import { Check, MapPin, OctagonAlert, PauseCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { formatISTBanner } from '../../api';

export interface ExplainerDay {
  date: string;
  type: 'start' | 'counted' | 'skipped' | 'paused';
  reason?: string;
  workingDayNumber?: number;
}

/* ---------------- MiniRoad (for Grievance List rows) ---------------- */
export const MiniRoad: React.FC<{
  level: number;
  status: string;
  skipL1?: boolean;
}> = ({ level, status, skipL1 }) => {
  const isBreached = status === 'Breached';
  const isDone = status === 'Closed' || status === 'Resolved';
  const isPaused = status === 'AwaitingContractor';

  return (
    <div className="w-28" aria-label={`Level ${level} of 3, status ${status}`}>
      <div className="relative h-3 bg-[var(--color-asphalt)] rounded-[3px] flex items-center justify-between px-2">
        {/* dashed center line */}
        <div
          className="absolute inset-x-1 top-1/2 -translate-y-1/2 h-[1px] opacity-60"
          style={{
            backgroundImage: 'repeating-linear-gradient(to right, #fff 0 4px, transparent 4px 8px)',
          }}
        />
        {[1, 2, 3].map((step) => {
          const skipped = step === 1 && skipL1;
          const completed = isDone || step < level;
          const active = !isDone && step === level;

          let dotCls = 'bg-[#5C666D] border-white/40';
          if (skipped) dotCls = 'bg-transparent border-dashed border-[#9AA3A9]';
          else if (active && isBreached) dotCls = 'bg-[var(--color-signal-red)] border-white';
          else if (active && isPaused) dotCls = 'bg-[var(--color-lane-yellow)] border-white';
          else if (active) dotCls = 'bg-[var(--color-lane-yellow)] border-[var(--color-asphalt)]';
          else if (completed) dotCls = 'bg-[var(--color-sign-green)] border-white';

          return (
            <span
              key={step}
              title={`L${step}${skipped ? ' (Skipped)' : active ? ' (Current)' : completed ? ' (Done)' : ''}`}
              className={`relative z-10 w-2.5 h-2.5 rounded-full border ${dotCls}`}
            />
          );
        })}
      </div>
      <div className="flex justify-between text-[10px] text-[var(--color-muted)] mt-0.5 px-1 tabular-nums">
        <span>L1</span>
        <span>L2</span>
        <span>L3</span>
      </div>
    </div>
  );
};

/* ---------------- DayStrip (S1 Day-by-Day Explainer) ---------------- */
export const DayStrip: React.FC<{
  days: ExplainerDay[];
  originalDeadline?: string | null;
  currentDeadline?: string | null;
}> = ({ days }) => {
  return (
    <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-medium text-[var(--color-asphalt)]">
          Day-by-day SLA calendar (Day 0 = effective start, deadline = 23:59 IST on target working day)
        </div>
        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-[#E5E9EC] border border-[var(--color-border)]" /> Start (Day 0)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-[var(--color-sign-green-soft)] border border-[#96C7B7]" /> Counted working day
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-[var(--color-road)] border border-[var(--color-border)]" /> Weekend / holiday
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-[var(--color-lane-yellow-soft)] border border-[#E2BA3B]" /> Paused
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9 gap-1.5">
        {days.map((d, i) => {
          let cls = 'bg-[var(--color-paper)] border-[var(--color-border)] text-[var(--color-asphalt)]';
          if (d.type === 'start') {
            cls = 'bg-[#E5E9EC] border-[#BFC7CD] text-[var(--color-asphalt)]';
          } else if (d.type === 'counted') {
            cls = 'bg-[var(--color-sign-green-soft)] border-[#96C7B7] text-[#0A4E3B]';
          } else if (d.type === 'paused') {
            cls = 'bg-[var(--color-lane-yellow-soft)] border-[#E2BA3B] text-[#6E5000]';
          } else if (d.type === 'skipped') {
            const isHol = d.reason?.startsWith('Holiday');
            cls = isHol
              ? 'bg-[var(--color-lane-yellow-soft)] border-[#E2BA3B] text-[#6E5000]'
              : 'bg-[var(--color-road)] border-[var(--color-border)] text-[var(--color-muted)]';
          }

          return (
            <div
              key={`${d.date}-${i}`}
              title={`${d.date}: ${d.reason || `Working day ${d.workingDayNumber}`}`}
              className={`px-2 py-1.5 rounded-[var(--radius-control)] border text-xs tabular-nums ${cls}`}
            >
              <div className="font-display font-semibold text-[13px]">{d.date.slice(5)}</div>
              <div className="text-[11px] truncate leading-tight mt-0.5">
                {d.type === 'counted' ? `Day ${d.workingDayNumber}` : d.type === 'start' ? 'Start (0)' : d.reason}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- RoadTimeline (Hero on Grievance Detail) ---------------- */
export const RoadTimeline: React.FC<{
  grievance: any;
  displayLevel: number;
  displayStatus: string;
  displayDeadline: string;
  explainerDays?: ExplainerDay[];
  explainerOpen: boolean;
  onToggleExplainer: () => void;
}> = ({
  grievance,
  displayLevel,
  displayStatus,
  displayDeadline,
  explainerDays = [],
  explainerOpen,
  onToggleExplainer,
}) => {
  const isBreached = displayStatus === 'Breached';
  const isCompleted = displayStatus === 'Resolved' || displayStatus === 'Closed';
  const isPaused = displayStatus === 'AwaitingContractor';

  // Calculate total paused working days from pause_ledger
  const pauseRows: any[] = grievance.pauses || [];
  const totalPausedDays = pauseRows.reduce((acc, p) => {
    const val = p.working_days_paused ? Number(p.working_days_paused) : 0;
    return acc + val;
  }, 0);
  const hasPause = isPaused || pauseRows.length > 0;

  const origMs = grievance.original_deadline ? new Date(grievance.original_deadline).getTime() : 0;
  const currMs = displayDeadline ? new Date(displayDeadline).getTime() : 0;
  const isShifted = origMs && currMs && Math.abs(currMs - origMs) > 60000;

  let diffText = 'On original schedule';
  if (isPaused) {
    diffText = 'Clock currently paused awaiting contractor reply';
  } else if (totalPausedDays > 0) {
    diffText = `Extended by ${totalPausedDays} working day${totalPausedDays === 1 ? '' : 's'} due to contractor pause`;
  } else if (isShifted && currMs > origMs) {
    diffText = 'Deadline adjusted after SLA pause, holiday update, or escalation';
  }

  const milestones = [
    {
      level: 1,
      title: 'L1 · Package Engineer',
      officer: grievance.l1_acting_officer_name
        ? `${grievance.l1_acting_officer_name} (acting)`
        : grievance.l1_officer_name || 'Assigned L1',
      deadline: grievance.l1_resolve_deadline || (displayLevel === 1 ? displayDeadline : null),
      skipped: !!grievance.skip_l1,
    },
    {
      level: 2,
      title: 'L2 · Project Director',
      officer: grievance.l2_acting_officer_name
        ? `${grievance.l2_acting_officer_name} (acting)`
        : grievance.l2_officer_name || 'Assigned L2',
      deadline: grievance.l2_deadline || (displayLevel === 2 ? displayDeadline : null),
      skipped: false,
    },
    {
      level: 3,
      title: 'L3 · Chief Engineer',
      officer: grievance.l3_acting_officer_name
        ? `${grievance.l3_acting_officer_name} (acting)`
        : grievance.l3_officer_name || 'Assigned L3',
      deadline: grievance.l3_deadline || (displayLevel === 3 ? displayDeadline : null),
      skipped: false,
    },
  ];

  const getStoneState = (lvl: number, skipped: boolean): 'skipped' | 'done' | 'current' | 'breached' | 'upcoming' => {
    if (skipped) return 'skipped';
    if (isCompleted && lvl <= displayLevel) return 'done';
    if (isBreached && lvl === 3) return 'breached';
    if (isBreached && lvl < 3) return 'done';
    if (lvl < displayLevel) return 'done';
    if (lvl === displayLevel) return 'current';
    return 'upcoming';
  };

  return (
    <section
      aria-label="SLA road timeline"
      className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] p-5 md:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-[20px] font-semibold text-[var(--color-asphalt)]">
            SLA escalation highway
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            Working-day route across Level 1, Level 2, and Level 3 milestones (IST)
          </p>
        </div>

        {hasPause && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] border border-[#E2BA3B] text-xs font-medium text-[#6E5000] tabular-nums">
            <PauseCircle className="w-3.5 h-3.5" />
            {isPaused
              ? 'Clock paused: awaiting contractor'
              : `Clock paused: ${totalPausedDays} working day${totalPausedDays === 1 ? '' : 's'}`}
          </span>
        )}
      </div>

      {/* Horizontal Road Track */}
      <div className="animate-road-draw relative space-y-3">
        {/* Top markers row aligned to the 3 milestones */}
        <div className="hidden md:grid grid-cols-3 gap-4 px-6">
          {milestones.map((m) => {
            const state = getStoneState(m.level, m.skipped);
            return (
              <div key={m.level} className="flex justify-center h-6 items-center">
                {state === 'current' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow)] text-[var(--color-asphalt)] text-[11px] font-semibold">
                    <MapPin className="w-3 h-3" /> You are here
                  </span>
                )}
                {state === 'breached' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-signal-red)] text-white text-[11px] font-semibold">
                    <OctagonAlert className="w-3 h-3" /> Barrier · Breached
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Asphalt strip (completely unobstructed) */}
        <div className="relative h-12 highway-road-strip rounded-[var(--radius-control)] overflow-hidden flex items-center">
          {/* Dashed white centre line */}
          <div className="w-full h-[3px] highway-lane-dashes" />

          {/* Hatched pause zone */}
          {hasPause && (
            <div
              className="absolute top-0 bottom-0 left-[26%] w-[18%] highway-pause-hatch flex items-center justify-center z-10"
              title={`Clock paused: ${totalPausedDays} working days`}
            >
              <span className="px-2 py-0.5 rounded bg-[var(--color-asphalt)] text-[var(--color-lane-yellow)] text-[11px] font-semibold whitespace-nowrap tabular-nums">
                {isPaused ? 'Clock paused' : `Paused ${totalPausedDays}d`}
              </span>
            </div>
          )}

          {/* 3 milestone nodes right on the asphalt */}
          <div className="hidden md:grid grid-cols-3 gap-4 px-6 absolute inset-0 items-center pointer-events-none z-20">
            {milestones.map((m) => {
              const state = getStoneState(m.level, m.skipped);
              const nodeCls =
                state === 'done'
                  ? 'bg-[var(--color-sign-green)] border-white'
                  : state === 'current'
                  ? 'bg-[var(--color-lane-yellow)] border-[var(--color-asphalt)] ring-2 ring-white'
                  : state === 'breached'
                  ? 'bg-[var(--color-signal-red)] border-white'
                  : 'bg-[#5C666D] border-white/60';
              return (
                <div key={m.level} className="flex justify-center">
                  <span className={`w-4 h-4 rounded-full border-2 ${nodeCls}`} />
                </div>
              );
            })}
          </div>

          {/* Red barrier marker on breach */}
          {isBreached && (
            <div
              className="absolute right-0 top-0 bottom-0 w-10 bg-[var(--color-signal-red)] flex items-center justify-center z-30 border-l-2 border-white"
              title="Level 3 SLA breached"
            >
              <OctagonAlert className="w-5 h-5 text-white" />
            </div>
          )}
        </div>

        {/* 3 Kilometre-Stone Markers cleanly positioned below the road */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 px-0 md:px-6 pt-1">
          {milestones.map((m) => {
            const state = getStoneState(m.level, m.skipped);
            const capBg =
              state === 'done'
                ? 'bg-[var(--color-sign-green)] text-white'
                : state === 'current'
                ? 'bg-[var(--color-lane-yellow)] text-[var(--color-asphalt)]'
                : state === 'breached'
                ? 'bg-[var(--color-signal-red)] text-white'
                : 'bg-[#E5E9EC] text-[var(--color-muted)]';

            const borderCls =
              state === 'current'
                ? 'border-2 border-[var(--color-lane-yellow)]'
                : state === 'breached'
                ? 'border-2 border-[var(--color-signal-red)]'
                : 'border border-[var(--color-border)]';

            return (
              <div key={m.level} className="flex flex-col items-stretch md:items-center">
                {/* Mobile state label */}
                <div className="md:hidden mb-1">
                  {state === 'current' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow)] text-[var(--color-asphalt)] text-[11px] font-semibold">
                      <MapPin className="w-3 h-3" /> You are here
                    </span>
                  )}
                  {state === 'breached' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-signal-red)] text-white text-[11px] font-semibold">
                      <OctagonAlert className="w-3 h-3" /> Barrier · Breached
                    </span>
                  )}
                </div>

                {/* Kilometre Stone (arched highway marker look) */}
                <div
                  className={`w-full md:max-w-[260px] bg-[var(--color-paper)] ${borderCls} rounded-t-[16px] rounded-b-[var(--radius-control)] overflow-hidden`}
                >
                  <div className={`px-3 py-1.5 flex items-center justify-between text-xs font-semibold ${capBg}`}>
                    <span className="font-display text-sm tracking-tight">{m.title}</span>
                    {state === 'done' && <Check className="w-3.5 h-3.5" />}
                    {state === 'skipped' && <span className="text-[11px]">Skipped (&gt;₹25L)</span>}
                    {state === 'upcoming' && <span className="text-[11px]">Upcoming</span>}
                  </div>
                  <div className="p-3 space-y-1 text-xs">
                    <div className="font-medium text-[var(--color-asphalt)] truncate" title={m.officer}>
                      {m.skipped ? 'Bypassed via Variant A' : m.officer}
                    </div>
                    <div className="text-[var(--color-muted)] tabular-nums">
                      {m.skipped
                        ? 'Routed directly to L2'
                        : m.deadline
                        ? `Due: ${formatISTBanner(m.deadline)}`
                        : 'Pending escalation'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Original vs Current Deadline side-by-side */}
      <div className="pt-4 border-t border-[var(--color-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 flex-1">
          <button
            type="button"
            onClick={onToggleExplainer}
            className="text-left group p-3 -m-3 rounded-[var(--radius-control)] hover:bg-[var(--color-road)] transition-colors"
          >
            <div className="text-xs font-medium text-[var(--color-muted)]">Original deadline</div>
            <div className="font-display text-[22px] sm:text-[26px] font-bold text-[var(--color-asphalt)] tabular-nums mt-0.5 group-hover:text-[var(--color-sign-green)]">
              {formatISTBanner(grievance.original_deadline)}
            </div>
          </button>

          <button
            type="button"
            onClick={onToggleExplainer}
            className="text-left group p-3 -m-3 rounded-[var(--radius-control)] hover:bg-[var(--color-road)] transition-colors"
          >
            <div className="text-xs font-medium text-[var(--color-muted)]">Current active deadline</div>
            <div
              className={`font-display text-[22px] sm:text-[26px] font-bold tabular-nums mt-0.5 ${
                isBreached ? 'text-[var(--color-signal-red)]' : 'text-[var(--color-sign-green)]'
              }`}
            >
              {formatISTBanner(displayDeadline)}
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 border-t lg:border-t-0 pt-3 lg:pt-0 border-[var(--color-border)]">
          <div className="text-xs text-[var(--color-muted)] max-w-xs">{diffText}</div>
          {explainerDays.length > 0 && (
            <button
              type="button"
              onClick={onToggleExplainer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-paper)] hover:bg-[var(--color-road)] text-xs font-medium text-[var(--color-asphalt)]"
            >
              <span>{explainerOpen ? 'Hide day breakdown' : 'Why this date?'}</span>
              {explainerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Expandable S1 Day-by-Day Strip */}
      {explainerOpen && explainerDays.length > 0 && (
        <DayStrip
          days={explainerDays}
          originalDeadline={grievance.original_deadline}
          currentDeadline={displayDeadline}
        />
      )}
    </section>
  );
};
