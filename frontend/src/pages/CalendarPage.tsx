import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import api, { formatISTBanner } from '../api';
import { useAuth } from '../AuthContext';
import { Button, Input, PageHeader, Dialog, DataTable, Skeleton, useToast } from '../components/ui';

export const CalendarPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(1);
  const [days, setDays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [holName, setHolName] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const isAdmin = user?.role === 'ADMIN';

  const loadCalendar = () => {
    setLoading(true);
    api
      .get('/calendar', { params: { year, month } })
      .then((res) => setDays(res.data.days))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCalendar();
  }, [year, month]);

  const handleDateClick = (dateStr: string) => {
    if (!isAdmin) return;
    setSelectedDate(dateStr);
    setHolName('');
    setPreview(null);
    setError('');
    setDialogOpen(true);
  };

  const runPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate || !holName.trim()) return;
    setError('');
    setBusy(true);
    try {
      const res = await api.get('/admin/holidays/preview', {
        params: { date: selectedDate, name: holName.trim() },
      });
      setPreview(res.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmAddHoliday = async () => {
    if (!selectedDate || !holName.trim()) return;
    setError('');
    setBusy(true);
    try {
      const res = await api.post('/admin/holidays', { date: selectedDate, name: holName.trim() });
      showToast(`Holiday added; shifted ${res.data.affectedCount} open deadline(s)`, 'success');
      setDialogOpen(false);
      setPreview(null);
      loadCalendar();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const monthName = new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  const firstDow = days.length > 0 ? days[0].day_of_week : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Working calendar (IST)"
        description={
          isAdmin
            ? 'Working days, Sundays, 2nd/4th Saturdays, holidays, and grievance deadlines. Click any date to add a holiday.'
            : 'Working days, Sundays, 2nd/4th Saturdays, holidays, and active grievance deadlines.'
        }
        actions={
          <div className="flex items-center gap-1 bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-control)] p-1">
            <Button
              size="sm"
              variant="ghost"
              aria-label="Previous month"
              onClick={() => {
                if (month === 1) { setMonth(12); setYear(year - 1); } else setMonth(month - 1);
              }}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="font-display font-semibold text-base w-36 text-center tabular-nums">
              {monthName} {year}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Next month"
              onClick={() => {
                if (month === 12) { setMonth(1); setYear(year + 1); } else setMonth(month + 1);
              }}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        }
      />

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-[var(--color-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-[3px] bg-[var(--color-paper)] border border-[var(--color-border)]" /> Working day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-[3px] bg-[var(--color-road)] border border-[var(--color-border)]" /> Sunday / 2nd &amp; 4th Saturday
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-[3px] bg-[var(--color-lane-yellow-soft)] border border-[#E2BA3B]" /> Public holiday
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-sign-green)]" /> Grievance deadline
        </span>
      </div>

      {loading ? (
        <Skeleton className="h-[460px] w-full" />
      ) : (
        <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] overflow-hidden">
          <div className="grid grid-cols-7 bg-[var(--color-road)] text-center text-xs font-semibold text-[var(--color-muted)] py-2.5 border-b border-[var(--color-border)]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {Array.from({ length: firstDow }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[92px] bg-[var(--color-road)]/40 border-b border-r border-[var(--color-border)]" />
            ))}
            {days.map((d) => {
              const isHol = d.day_type === 'holiday';
              const isWeekendOff = d.day_type === 'sunday' || d.day_type === 'second_saturday' || d.day_type === 'fourth_saturday';
              const bg = isHol
                ? 'bg-[var(--color-lane-yellow-soft)]'
                : isWeekendOff
                ? 'bg-[var(--color-road)]'
                : 'bg-[var(--color-paper)]';

              return (
                <div
                  key={d.date}
                  onClick={() => handleDateClick(d.date)}
                  className={`min-h-[96px] p-2 border-b border-r border-[var(--color-border)] ${bg} ${
                    isAdmin ? 'cursor-pointer hover:ring-2 hover:ring-inset hover:ring-[var(--color-sign-green)]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-display font-bold text-sm text-[var(--color-asphalt)] tabular-nums">
                      {d.day}
                    </span>
                    {!d.is_working_day && (
                      <span
                        className={`text-[11px] leading-tight text-right truncate max-w-[95px] ${
                          isHol ? 'font-medium text-[#6E5000]' : 'text-[var(--color-muted)]'
                        }`}
                        title={d.reason}
                      >
                        {isHol ? d.reason.replace('Holiday: ', '') : d.reason}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {d.deadlines.map((dl: any) => (
                      <Link
                        key={dl.id}
                        to={`/grievances/${dl.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-[4px] bg-[var(--color-sign-green-soft)] border border-[#B7DBCF] text-[11px] font-medium text-[var(--color-sign-green)] hover:underline truncate tabular-nums"
                        title={dl.subject}
                      >
                        <span className="w-2 h-2 rounded-full bg-[var(--color-sign-green)] shrink-0" />
                        <span className="truncate">{dl.grv_number}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Admin S7 Dialog */}
      <Dialog
        open={dialogOpen && !!selectedDate}
        title={`Add holiday on ${selectedDate}`}
        onClose={() => setDialogOpen(false)}
        footer={
          preview ? (
            <>
              <Button variant="secondary" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" loading={busy} onClick={confirmAddHoliday}>
                Confirm and save holiday
              </Button>
            </>
          ) : undefined
        }
      >
        <div className="space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-[var(--radius-control)] bg-[var(--color-signal-red-soft)] text-[var(--color-signal-red)] text-xs">
              {error}
            </div>
          )}

          <form onSubmit={runPreview} className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px]">
              <Input
                label="Holiday name"
                required
                placeholder="e.g., Corridor Inspection Holiday"
                value={holName}
                onChange={(e) => setHolName(e.target.value)}
              />
            </div>
            <Button type="submit" variant="primary" loading={busy}>
              Preview impact
            </Button>
          </form>

          {preview && (
            <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
              {preview.is_already_non_working ? (
                <div className="p-3 rounded-[var(--radius-control)] bg-[var(--color-road)] text-sm text-[var(--color-muted)]">
                  {preview.reason}
                </div>
              ) : (
                <>
                  <div className="p-3 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] border border-[#E8CF7C] text-sm font-medium text-[#6E5000]">
                    This will move the deadline of {preview.affected_count} open grievance(s).
                  </div>
                  {preview.affected_grievances?.length > 0 && (
                    <DataTable
                      headers={[
                        { key: 'grv', label: 'Grievance' },
                        { key: 'old', label: 'Before' },
                        { key: 'new', label: 'After' },
                      ]}
                    >
                      {preview.affected_grievances.map((a: any) => (
                        <tr key={a.grievance_id}>
                          <td className="px-3 py-2 font-display font-semibold tabular-nums">{a.grv_number}</td>
                          <td className="px-3 py-2 text-xs text-[var(--color-muted)] tabular-nums">{formatISTBanner(a.old_deadline)}</td>
                          <td className="px-3 py-2 text-xs font-semibold text-[var(--color-sign-green)] tabular-nums">{formatISTBanner(a.new_deadline)}</td>
                        </tr>
                      ))}
                    </DataTable>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </Dialog>
    </div>
  );
};
