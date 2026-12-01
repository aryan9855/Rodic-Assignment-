import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Download,
  History,
  Lock,
  MessageSquare,
  FileText,
  Paperclip,
  Zap,
  UserCheck,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';
import api, { formatISTBanner, formatINR } from '../api';
import { useAuth } from '../AuthContext';
import {
  Button,
  StatusChip,
  RiskBadge,
  Tabs,
  RoadTimeline,
  Textarea,
  Input,
  Skeleton,
  useToast,
} from '../components/ui';

export const GrievanceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [g, setG] = useState<any>(null);
  const [explainer, setExplainer] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [internalNotes, setInternalNotes] = useState<any[]>([]);
  const [internalAtts, setInternalAtts] = useState<any[]>([]);

  const [tab, setTab] = useState<'conversation' | 'details' | 'attachments' | 'history' | 'internal'>('conversation');
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Action inputs
  const [replyText, setReplyText] = useState('');
  const [resolveText, setResolveText] = useState('');
  const [infoReqText, setInfoReqText] = useState('');
  const [disputeText, setDisputeText] = useState('');
  const [showInfoBox, setShowInfoBox] = useState(false);
  const [showResolveBox, setShowResolveBox] = useState(false);
  const [showDisputeBox, setShowDisputeBox] = useState(false);
  const [confirmSecondDispute, setConfirmSecondDispute] = useState(false);

  // Internal inputs
  const [newNote, setNewNote] = useState('');
  const [internalFile, setInternalFile] = useState<File | null>(null);
  const [publicFile, setPublicFile] = useState<File | null>(null);

  // Time machine (S6)
  const [replayIdx, setReplayIdx] = useState<number>(-1);
  const [replayState, setReplayState] = useState<any>(null);

  const isContractor = user?.role === 'CONTRACTOR';

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [gRes, eRes, aRes] = await Promise.all([
        api.get(`/grievances/${id}`),
        api.get(`/grievances/${id}/deadline-explain`),
        api.get(`/grievances/${id}/audit`),
      ]);
      setG(gRes.data);
      setExplainer(eRes.data);
      setAuditLogs(aRes.data);
      setReplayIdx(aRes.data.length - 1);
      setReplayState(null);

      if (!isContractor) {
        const [nRes, iaRes] = await Promise.all([
          api.get(`/grievances/${id}/internal-notes`),
          api.get(`/grievances/${id}/internal-attachments`),
        ]);
        setInternalNotes(nRes.data);
        setInternalAtts(iaRes.data);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [id]);

  const handleTransition = async (newStatus: string, successLabel: string, payload?: any) => {
    setError('');
    setBusy(true);
    try {
      await api.patch(`/grievances/${id}/status`, { status: newStatus, ...payload });
      showToast(successLabel, 'success');
      setReplyText('');
      setResolveText('');
      setInfoReqText('');
      setDisputeText('');
      setShowInfoBox(false);
      setShowResolveBox(false);
      setShowDisputeBox(false);
      setConfirmSecondDispute(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    setBusy(true);
    try {
      await api.post(`/grievances/${id}/internal-notes`, { content: newNote });
      setNewNote('');
      showToast('Internal note saved', 'success');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFile = async (file: File | null, isInternal: boolean) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    setBusy(true);
    try {
      await api.post(`/grievances/${id}/${isInternal ? 'internal-attachments' : 'attachments'}`, fd);
      if (isInternal) setInternalFile(null);
      else setPublicFile(null);
      showToast(isInternal ? 'Internal attachment uploaded' : 'Attachment uploaded', 'success');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReplaySlider = async (index: number) => {
    setReplayIdx(index);
    if (index >= auditLogs.length - 1 || !auditLogs[index]) {
      setReplayState(null);
      return;
    }
    try {
      const res = await api.get(`/grievances/${id}/as-on`, {
        params: { time: auditLogs[index].performed_at },
      });
      setReplayState(res.data);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const downloadPdf = async (endpoint: string, filename: string) => {
    try {
      const res = await api.get(endpoint, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error && !g) {
    return (
      <div className="p-5 bg-[var(--color-signal-red-soft)] border border-[#E9B5B2] rounded-[var(--radius-panel)] text-sm text-[var(--color-signal-red)]">
        {error}
      </div>
    );
  }

  if (!g) return null;

  const actingChip =
    g.level === 1 && g.l1_acting_officer_name
      ? `Assigned to ${g.l1_officer_name} (on leave) -> ${g.l1_acting_officer_name} acting`
      : g.level === 2 && g.l2_acting_officer_name
      ? `Assigned to ${g.l2_officer_name} (on leave) -> ${g.l2_acting_officer_name} acting`
      : g.level === 3 && g.l3_acting_officer_name
      ? `Assigned to ${g.l3_officer_name} (on leave) -> ${g.l3_acting_officer_name} acting`
      : null;

  const displayStatus = replayState ? replayState.state.status : g.status;
  const displayLevel = replayState ? replayState.state.level : g.level;
  const displayDeadline = replayState ? replayState.state.current_deadline : g.current_deadline;

  const tabs = [
    { id: 'conversation', label: 'Conversation', badge: g.comments?.length || 0, icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'details', label: 'Details', icon: <FileText className="w-4 h-4" /> },
    { id: 'attachments', label: 'Attachments', badge: g.attachments?.length || 0, icon: <Paperclip className="w-4 h-4" /> },
    { id: 'history', label: 'History', badge: auditLogs.length, icon: <History className="w-4 h-4" /> },
    ...(!isContractor
      ? [
          {
            id: 'internal',
            label: 'Internal notes',
            badge: internalNotes.length,
            highlight: true,
            icon: <Lock className="w-4 h-4" />,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6 pb-20">
      {/* Time-machine replay banner (S6) */}
      {replayState && (
        <div className="px-4 py-3 bg-[var(--color-asphalt)] text-white rounded-[var(--radius-panel)] flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2 font-medium tabular-nums">
            <History className="w-4 h-4 text-[var(--color-lane-yellow)]" />
            <span>Showing state as on {formatISTBanner(replayState.as_on)}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => handleReplaySlider(auditLogs.length - 1)}>
            Return to live state
          </Button>
        </div>
      )}

      {/* Header */}
      <div className="space-y-3">
        <Link
          to="/grievances"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-asphalt)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to grievances
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-base font-bold text-[var(--color-asphalt)] bg-[var(--color-paper)] border border-[var(--color-border)] px-2.5 py-0.5 rounded-[var(--radius-control)] tabular-nums">
                {g.grv_number}
              </span>
              <StatusChip status={displayStatus} />
              <RiskBadge risk={g.sla_risk} workingHoursLeft={g.working_hours_left} showHours />
              {g.skip_l1 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-control)] text-xs font-medium bg-[var(--color-lane-yellow-soft)] text-[#6E5000] border border-[#E8CF7C]">
                  <Zap className="w-3 h-3" /> Fast-tracked to L2 (over ₹25 lakh)
                </span>
              )}
              {actingChip && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-control)] text-xs font-medium bg-[var(--color-sign-green-soft)] text-[var(--color-sign-green)] border border-[#B7DBCF]">
                  <UserCheck className="w-3 h-3" /> {actingChip}
                </span>
              )}
            </div>

            <h1 className="font-display text-[28px] font-bold leading-tight text-[var(--color-asphalt)]">
              {g.subject}
            </h1>
            <p className="text-sm text-[var(--color-muted)]">
              {g.package_code} · {g.package_name} · {g.category_name} · {g.company_name}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={() => downloadPdf(`/grievances/${g.id}/acknowledgement-letter`, `ack-${g.grv_number.replace(/\//g, '-')}.pdf`)}
            >
              Acknowledgement PDF
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={() => downloadPdf(`/grievances/${g.id}/export/pdf`, `evidence-pack-${g.grv_number.replace(/\//g, '-')}.pdf`)}
            >
              Evidence pack PDF
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 bg-[var(--color-signal-red-soft)] border border-[#E9B5B2] text-[var(--color-signal-red)] rounded-[var(--radius-control)] text-sm">
          {error}
        </div>
      )}

      {/* THE ROAD TIMELINE */}
      <RoadTimeline
        grievance={g}
        displayLevel={displayLevel}
        displayStatus={displayStatus}
        displayDeadline={displayDeadline}
        explainerDays={explainer?.days || []}
        explainerOpen={explainerOpen}
        onToggleExplainer={() => setExplainerOpen((v) => !v)}
      />

      {/* Tabs Panel */}
      <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] overflow-hidden">
        <Tabs tabs={tabs} activeId={tab} onChange={(id) => setTab(id as any)} />

        <div className="p-5 md:p-6">
          {/* Tab 1: Conversation */}
          {tab === 'conversation' && (
            <div className="space-y-5">
              {/* Original Submission */}
              <div className="p-4 rounded-[var(--radius-control)] bg-[var(--color-road)] border border-[var(--color-border)] space-y-2">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-[var(--color-muted)] tabular-nums">
                  <span className="font-semibold text-[var(--color-asphalt)]">
                    {g.company_name} · Initial grievance description
                  </span>
                  <span>{formatISTBanner(g.submitted_at)}</span>
                </div>
                <p className="text-sm text-[var(--color-asphalt)] whitespace-pre-wrap leading-relaxed">{g.description}</p>
              </div>

              {/* Message Thread (distinct Contractor vs Officer alignment/tint) */}
              {g.comments && g.comments.length > 0 ? (
                <div className="space-y-3">
                  {g.comments.map((c: any) => {
                    const fromContractor = c.author_role === 'CONTRACTOR';
                    return (
                      <div
                        key={c.id}
                        className={`flex ${fromContractor ? 'justify-start' : 'justify-end'}`}
                      >
                        <div
                          className={`max-w-2xl w-full sm:w-[82%] p-4 rounded-[var(--radius-panel)] border space-y-1.5 ${
                            fromContractor
                              ? 'bg-[var(--color-paper)] border-[var(--color-border)] border-l-4 border-l-[var(--color-asphalt)]'
                              : 'bg-[var(--color-sign-green-soft)] border-[#B7DBCF] border-r-4 border-r-[var(--color-sign-green)]'
                          }`}
                        >
                          <div className="flex flex-wrap justify-between gap-2 text-xs">
                            <span className="font-semibold text-[var(--color-asphalt)]">
                              {c.author_name || 'Officer'} · {c.comment_type?.replace('_', ' ')}
                            </span>
                            <span className="text-[var(--color-muted)] tabular-nums">{formatISTBanner(c.created_at)}</span>
                          </div>
                          <p className="text-sm text-[var(--color-asphalt)] whitespace-pre-wrap">{c.content}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-[var(--color-muted)]">No replies recorded yet.</p>
              )}

              {/* Inline forms triggered from sticky bar */}
              {!replayState && !isContractor && showInfoBox && g.status === 'UnderReview' && (
                <div className="p-4 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] border border-[#E2BA3B] space-y-3">
                  <div className="text-sm font-semibold text-[var(--color-asphalt)]">
                    Request information from contractor (pauses SLA clock)
                  </div>
                  <Textarea
                    rows={3}
                    placeholder="Specify documents, test reports, or clarification needed..."
                    value={infoReqText}
                    onChange={(e) => setInfoReqText(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={busy}
                      onClick={() => handleTransition('AwaitingContractor', 'Information requested; SLA clock paused', { comment: infoReqText })}
                    >
                      Send request and pause clock
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setShowInfoBox(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {!replayState && !isContractor && showResolveBox && g.status === 'UnderReview' && (
                <div className="p-4 rounded-[var(--radius-control)] bg-[var(--color-sign-green-soft)] border border-[#B7DBCF] space-y-3">
                  <div className="text-sm font-semibold text-[var(--color-asphalt)]">
                    Resolve grievance with official reply
                  </div>
                  <Textarea
                    rows={3}
                    placeholder="Enter written resolution decision and action taken..."
                    value={resolveText}
                    onChange={(e) => setResolveText(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={busy}
                      onClick={() => handleTransition('Resolved', 'Grievance resolved', { resolution_reply: resolveText })}
                    >
                      Confirm resolution
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setShowResolveBox(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {!replayState && (isContractor || user?.role === 'ADMIN') && g.status === 'AwaitingContractor' && (
                <div className="p-4 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] border border-[#E2BA3B] space-y-3">
                  <div className="text-sm font-semibold text-[var(--color-asphalt)]">
                    Reply to information request (resumes SLA clock)
                  </div>
                  <Textarea
                    rows={3}
                    placeholder="Provide your response to resume SLA review..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    loading={busy}
                    onClick={() => handleTransition('UnderReview', 'Reply sent and SLA clock resumed', { comment: replyText })}
                  >
                    Send reply
                  </Button>
                </div>
              )}

              {!replayState && (isContractor || user?.role === 'ADMIN') && showDisputeBox && g.status === 'Resolved' && (
                <div className="p-4 rounded-[var(--radius-control)] bg-[var(--color-road)] border border-[var(--color-border)] space-y-3">
                  <div className="text-sm font-semibold text-[var(--color-asphalt)]">
                    Dispute resolution ({Math.min(g.reopen_count || 0, 1)} of 1 standard reopen used)
                  </div>
                  <Input
                    placeholder="Explain why the resolution does not address the grievance..."
                    value={disputeText}
                    onChange={(e) => setDisputeText(e.target.value)}
                  />
                  {g.reopen_count === 1 && !confirmSecondDispute ? (
                    <div className="p-3 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] border border-[#E2BA3B] text-xs space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#6E5000]">
                        <AlertCircle className="w-4 h-4" /> Final escalation to L3, 3 working days
                      </div>
                      <p className="text-[#6E5000]">
                        You have used your 1 standard reopen. Confirming a second dispute escalates directly to Chief Engineer (Level 3) with a 3-working-day deadline.
                      </p>
                      <Button size="sm" variant="secondary" onClick={() => setConfirmSecondDispute(true)}>
                        Acknowledge final escalation
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button
                        variant="danger"
                        size="sm"
                        loading={busy}
                        onClick={() => handleTransition('Reopened', 'Grievance reopened', { comment: disputeText })}
                      >
                        {g.reopen_count === 1 ? 'Confirm final dispute to L3' : 'Submit dispute'}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setShowDisputeBox(false)}>
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Details */}
          {tab === 'details' && (
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 text-sm">
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Grievance number</dt>
                <dd className="font-display font-semibold text-base tabular-nums mt-0.5">{g.grv_number}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Contractor company</dt>
                <dd className="font-medium mt-0.5">{g.company_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Package &amp; category</dt>
                <dd className="font-medium mt-0.5">{g.package_code} · {g.category_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Claim amount (INR)</dt>
                <dd className="font-display font-semibold text-base tabular-nums mt-0.5">{formatINR(g.amount_inr)}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Bill / RFI reference</dt>
                <dd className="font-medium tabular-nums mt-0.5">{g.reference_number || 'Not provided'}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Reopen allowance</dt>
                <dd className="font-medium tabular-nums mt-0.5">
                  {Math.min(g.reopen_count || 0, 1)} of 1 used
                  {g.reopen_count >= 2 && ' (final L3 dispute used)'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Submitted (IST)</dt>
                <dd className="font-medium tabular-nums mt-0.5">{formatISTBanner(g.submitted_at)}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">Effective SLA start (IST)</dt>
                <dd className="font-medium tabular-nums mt-0.5">{formatISTBanner(g.effective_start)}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">L1 acknowledgement deadline</dt>
                <dd className="font-medium tabular-nums mt-0.5">
                  {g.l1_ack_deadline ? formatISTBanner(g.l1_ack_deadline) : 'Skipped (routed to L2)'}
                </dd>
              </div>
            </dl>
          )}

          {/* Tab 3: Attachments */}
          {tab === 'attachments' && (
            <div className="space-y-4">
              {g.attachments && g.attachments.length > 0 ? (
                <ul className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-control)]">
                  {g.attachments.map((att: any) => (
                    <li key={att.id} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                      <span className="flex items-center gap-2 font-medium text-[var(--color-asphalt)]">
                        <Paperclip className="w-4 h-4 text-[var(--color-muted)]" />
                        {att.original_name}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Download className="w-3.5 h-3.5" />}
                        onClick={() => downloadPdf(`/grievances/${g.id}/attachments/${att.id}`, att.original_name)}
                      >
                        Download
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[var(--color-muted)]">No attachments uploaded yet.</p>
              )}

              {!replayState && (
                <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center gap-3">
                  <input
                    type="file"
                    aria-label="Upload public attachment"
                    onChange={(e) => setPublicFile(e.target.files?.[0] || null)}
                    className="text-xs"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!publicFile}
                    loading={busy}
                    onClick={() => handleUploadFile(publicFile, false)}
                  >
                    Upload file
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Tab 4: History & Time-Machine Replay (S6) */}
          {tab === 'history' && (
            <div className="space-y-5">
              {auditLogs.length > 0 && (
                <div className="p-4 rounded-[var(--radius-control)] bg-[var(--color-road)] border border-[var(--color-border)] space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--color-asphalt)]">
                    <span className="flex items-center gap-1.5">
                      <History className="w-4 h-4 text-[var(--color-sign-green)]" /> Time-machine replay
                    </span>
                    <span className="tabular-nums text-[var(--color-muted)]">
                      Event {replayIdx + 1} of {auditLogs.length}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Replay grievance state over time"
                    min={0}
                    max={auditLogs.length - 1}
                    value={replayIdx}
                    onChange={(e) => handleReplaySlider(Number(e.target.value))}
                    className="w-full accent-[var(--color-sign-green)]"
                  />
                </div>
              )}

              <ol className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-control)]">
                {auditLogs.map((a: any) => (
                  <li key={a.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-[var(--color-asphalt)]">{a.action.replace(/_/g, ' ')}</span>
                      <span className="text-[var(--color-muted)] ml-2">
                        by {a.performer_name || 'Background scheduler'}
                      </span>
                    </div>
                    <span className="text-[var(--color-muted)] tabular-nums">{formatISTBanner(a.performed_at)}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Tab 5: Internal Notes (Officers only) */}
          {tab === 'internal' && !isContractor && (
            <div className="space-y-5">
              <div className="px-4 py-3 rounded-[var(--radius-control)] bg-[var(--color-lane-yellow-soft)] border-l-4 border-l-[var(--color-lane-yellow)] border border-[#E8CF7C] flex items-center gap-2 text-sm font-medium text-[#6E5000]">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Internal, not visible to contractor — isolated from contractor views, notifications, search, and PDFs.</span>
              </div>

              {internalNotes.length > 0 ? (
                <div className="space-y-3">
                  {internalNotes.map((n) => (
                    <div key={n.id} className="p-4 rounded-[var(--radius-control)] bg-[var(--color-road)] border border-[var(--color-border)] space-y-1">
                      <div className="flex justify-between text-xs text-[var(--color-muted)] tabular-nums">
                        <span className="font-semibold text-[var(--color-asphalt)]">{n.author_name} ({n.author_role})</span>
                        <span>{formatISTBanner(n.created_at)}</span>
                      </div>
                      <p className="text-sm text-[var(--color-asphalt)] whitespace-pre-wrap">{n.content}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--color-muted)]">No internal notes recorded yet.</p>
              )}

              <form onSubmit={handleAddInternalNote} className="space-y-3">
                <Textarea
                  label="Add internal note"
                  rows={3}
                  placeholder="Record confidential inspection remarks or officer coordination..."
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                />
                <Button type="submit" variant="primary" size="sm" loading={busy}>
                  Save internal note
                </Button>
              </form>

              <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
                <div className="text-sm font-semibold text-[var(--color-asphalt)]">Internal attachments</div>
                {internalAtts.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {internalAtts.map((att) => (
                      <Button
                        key={att.id}
                        size="sm"
                        variant="secondary"
                        icon={<Paperclip className="w-3.5 h-3.5" />}
                        onClick={() => downloadPdf(`/grievances/${g.id}/internal-attachments/${att.id}`, att.original_name)}
                      >
                        {att.original_name}
                      </Button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="file"
                    aria-label="Upload internal attachment"
                    onChange={(e) => setInternalFile(e.target.files?.[0] || null)}
                    className="text-xs"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!internalFile}
                    loading={busy}
                    onClick={() => handleUploadFile(internalFile, true)}
                  >
                    Upload internal file
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sticky Action Bar */}
      {!replayState && (
        <div
          className="sticky bottom-14 md:bottom-4 z-20 bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          style={{ boxShadow: 'var(--shadow-overlay)' }}
        >
          <div className="text-xs text-[var(--color-muted)]">
            Available actions for <span className="font-medium text-[var(--color-asphalt)]">{g.status}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isContractor && g.status === 'Submitted' && (
              <Button
                variant="primary"
                loading={busy}
                onClick={() => handleTransition('Acknowledged', 'Grievance acknowledged')}
              >
                Acknowledge grievance
              </Button>
            )}

            {!isContractor && (g.status === 'Acknowledged' || g.status === 'Reopened') && (
              <Button
                variant="primary"
                loading={busy}
                onClick={() => handleTransition('UnderReview', 'Grievance moved to under review')}
              >
                Start review
              </Button>
            )}

            {!isContractor && g.status === 'UnderReview' && (
              <>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setTab('conversation');
                    setShowInfoBox(true);
                    setShowResolveBox(false);
                  }}
                >
                  Request info
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    setTab('conversation');
                    setShowResolveBox(true);
                    setShowInfoBox(false);
                  }}
                >
                  Resolve grievance
                </Button>
              </>
            )}

            {(isContractor || user?.role === 'ADMIN') && g.status === 'AwaitingContractor' && (
              <Button variant="primary" onClick={() => setTab('conversation')}>
                Send reply
              </Button>
            )}

            {(isContractor || user?.role === 'ADMIN') && g.status === 'Resolved' && (
              <>
                {(g.reopen_count || 0) < 2 && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setTab('conversation');
                      setShowDisputeBox(true);
                    }}
                  >
                    Dispute resolution
                  </Button>
                )}
                <Button
                  variant="primary"
                  loading={busy}
                  onClick={() => handleTransition('Closed', 'Grievance accepted and closed')}
                >
                  Accept and close
                </Button>
              </>
            )}

            {((isContractor && !['AwaitingContractor', 'Resolved'].includes(g.status)) ||
              (!isContractor && ['Closed', 'Breached', 'AwaitingContractor', 'Resolved'].includes(g.status))) && (
              <span className="text-xs text-[var(--color-muted)]">No transition required right now.</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
