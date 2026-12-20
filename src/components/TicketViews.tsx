import { useEffect, useRef, useState } from 'react';
import { AlertOctagon, ArrowRight, CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import { getAllowedProblemsForRole, getParticipantProblemSummary, PROBLEM_MAP } from '../lib/catalog';
import {
  claimTicket,
  completeTicket,
  createTicket,
  decideApproval,
  escalateTicketManually,
  getAttendanceStats,
  getCommitteeStaffForReassign,
  getDemoNowMs,
  getMyOwnTickets,
  getPendingApprovals,
  getTicketDetail,
  getVisibleTickets,
  markLostFoundReturned,
  matchLostFoundItems,
  reassignTicket,
  reopenTicket,
  updateIncidentChecklist,
} from '../lib/dataAccess';
import { BREACH_CHECKLIST_ITEMS } from '../lib/privacy';
import {
  formatManilaDateTime,
  getFriendlyCommitteeName,
  getFriendlyParticipantStatus,
  getParticipantTimelineActorLabel,
  timeAgoLabel,
} from '../lib/rules';
import {
  COMMITTEES,
  COMMITTEE_MAP,
  type AppState,
  type CommitteeCode,
  type Person,
  type Priority,
  type ScreenId,
  type Ticket,
} from '../lib/types';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function ReportView({
  currentUser,
  prefill,
  onCreated,
  onOpenTicket,
}: {
  currentUser: Person;
  prefill?: { problemId?: string; description?: string };
  onCreated: (ticket: Ticket) => void;
  onOpenTicket?: (ticketId: string) => void;
}) {
  const allowed = getAllowedProblemsForRole(currentUser.role).filter(
    (p) => p.actionType !== 'ANSWER' && p.actionType !== 'LOOKUP' && p.actionType !== 'GENERATE',
  );
  const isParticipant = currentUser.role === 'participant';
  const [problemId, setProblemId] = useState(
    prefill?.problemId && allowed.some((a) => a.id === prefill.problemId)
      ? prefill.problemId
      : allowed[0]?.id ?? 'LOG-LOSTFOUND',
  );
  const [description, setDescription] = useState(prefill?.description ?? '');
  const [location, setLocation] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [error, setError] = useState('');
  const [existingTicket, setExistingTicket] = useState<Ticket | null>(null);
  const [created, setCreated] = useState<Ticket | null>(null);

  // Sync prefill whenever ChatView navigates here (even if ReportView stayed mounted)
  useEffect(() => {
    if (prefill?.problemId && allowed.some((a) => a.id === prefill.problemId)) {
      setProblemId(prefill.problemId);
      setCreated(null);
      setError('');
      setExistingTicket(null);
    }
    if (prefill?.description !== undefined) {
      setDescription(prefill.description);
    }
  }, [prefill?.problemId, prefill?.description]); // eslint-disable-line react-hooks/exhaustive-deps

  const grouped = allowed.reduce<Record<string, typeof allowed>>((acc, item) => {
    (acc[item.group] ??= []).push(item);
    return acc;
  }, {});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setExistingTicket(null);
    const res = createTicket(currentUser, {
      problemId,
      description,
      location,
      photoDataUrl,
    });
    if (!res.ok || !res.ticket) {
      setError(res.error || 'Could not submit ticket.');
      if (res.existingTicket) setExistingTicket(res.existingTicket);
      return;
    }
    setCreated(res.ticket);
    onCreated(res.ticket);
  };

  if (created) {
    return (
      <div className="max-w-lg rounded-2xl border border-emerald-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-emerald-800 font-semibold">
          <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          {isParticipant ? 'Report sent: ' : 'Ticket submitted: '}
          <span className="font-mono">{created.number}</span>
        </div>
        <p className="text-sm text-slate-700">{created.title}</p>
        <p className="text-xs text-slate-500">
          {created.overallHeadOnly
            ? 'Private: visible ONLY to Overall Heads.'
            : isParticipant
              ? `Sent to ${getFriendlyCommitteeName(created.ownerCommittee, created.overallHeadOnly)}. We’ll update you in My Tickets.`
              : `Routed to ${created.ownerCommittee || 'Overall Head'} · Priority ${created.priority}.`}
        </p>
        <div className="flex flex-wrap gap-2">
          {onOpenTicket && (
            <button
              type="button"
              onClick={() => onOpenTicket(created.id)}
              className="min-h-[44px] rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
            >
              Track {created.number}
            </button>
          )}
          <button
            type="button"
            onClick={() => { setCreated(null); setDescription(''); setLocation(''); setPhotoDataUrl(undefined); }}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Report another issue
          </button>
        </div>
      </div>
    );
  }

  const selectedMeta = PROBLEM_MAP[problemId];

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Report a problem
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {isParticipant
            ? 'Tell us what happened and the right team will reply in your Tickets.'
            : 'Full problem catalog available to staff.'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <label htmlFor="report-problem" className="block text-sm font-medium text-slate-800 mb-1.5">
            {isParticipant ? 'What do you need help with?' : 'Problem type'}
          </label>
          <select
            id="report-problem"
            value={problemId}
            onChange={(e) => {
              setProblemId(e.target.value);
              setError('');
              setExistingTicket(null);
            }}
            className="w-full min-h-[46px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          >
            {Object.entries(grouped).map(([group, items]) => (
              <optgroup
                key={group}
                label={
                  isParticipant
                    ? group === 'CORE'
                      ? 'Urgent & General'
                      : getFriendlyCommitteeName(group)
                    : group === 'CORE'
                      ? 'Urgent & Core'
                      : `${group} · ${COMMITTEE_MAP[group as CommitteeCode]?.name ?? group}`
                }
              >
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {isParticipant
                      ? item.title
                      : `${item.id} ${item.priority !== 'NONE' ? `[${item.priority}] ` : ''}— ${item.title}`}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {selectedMeta && (
            <p className="mt-1.5 text-xs text-slate-600">
              {isParticipant ? (
                getParticipantProblemSummary(selectedMeta)
              ) : (
                <>
                  Priority <span className="font-semibold text-slate-800">{selectedMeta.priority}</span>
                  {' · '}
                  {selectedMeta.priority === 'P1'
                    ? 'Re-alerts every 2 min until claimed'
                    : selectedMeta.priority === 'P2'
                      ? 'Escalates in 5 min (Heads) / 10 min (Overall Head)'
                      : selectedMeta.priority === 'P3'
                        ? 'Escalates in 24h (Heads) / 48h (Overall Head)'
                        : 'No escalation timer'}
                  {selectedMeta.ownerCommittee ? ` · Owner: ${selectedMeta.ownerCommittee}` : ''}
                </>
              )}
            </p>
          )}
          {selectedMeta?.overallHeadOnly && (
            <p className="mt-1 text-xs font-medium text-red-700">
              Confidential: visible ONLY to Overall Heads — never shown on committee boards.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="report-desc" className="block text-sm font-medium text-slate-800 mb-1.5">
            Describe what happened
          </label>
          <textarea
            id="report-desc"
            required
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Share details so the right team can act quickly."
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="report-loc" className="block text-sm font-medium text-slate-800 mb-1.5">
            Location (optional)
          </label>
          <input
            id="report-loc"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Room 201, Main Lobby"
            className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="report-photo" className="block text-sm font-medium text-slate-800 mb-1.5">
            Photo (optional)
          </label>
          <input
            id="report-photo"
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setPhotoDataUrl(await readFileAsDataUrl(f));
            }}
            className="block w-full text-sm text-slate-600 file:mr-3 file:min-h-[40px] file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:text-sm file:font-medium file:text-slate-800 hover:file:bg-slate-200"
          />
          {photoDataUrl && (
            <img src={photoDataUrl} alt="Attached report photo" className="mt-2 h-28 rounded-lg object-cover border border-slate-200" />
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 space-y-2">
            <p>{error}</p>
            {existingTicket && onOpenTicket && (
              <button
                type="button"
                onClick={() => onOpenTicket(existingTicket.id)}
                className="min-h-[36px] rounded-md border border-red-300 bg-white px-3 text-xs font-semibold text-red-900 hover:bg-red-100"
              >
                Track {existingTicket.number}
              </button>
            )}
          </div>
        )}

        <button
          type="submit"
          className="w-full min-h-[46px] rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
        >
          {isParticipant ? 'Send report' : 'Submit ticket'}
        </button>
      </form>
    </div>
  );
}

export function TicketsView({
  currentUser,
  mode,
  directTicketId,
  onClearDirectTicket,
}: {
  currentUser: Person;
  mode: 'mine' | 'board';
  directTicketId?: string | null;
  onClearDirectTicket?: () => void;
}) {
  const isParticipant = currentUser.role === 'participant';
  const [filter, setFilter] = useState<'open' | 'all' | 'done'>('open');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [commFilter, setCommFilter] = useState<'all' | CommitteeCode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(directTicketId ?? null);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reassignId, setReassignId] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const timerRef = useRef<number | null>(null);
  const nowMs = getDemoNowMs();

  useEffect(() => {
    if (directTicketId) {
      setSelectedId(directTicketId);
      setFilter('all');
    }
  }, [directTicketId]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const showFeedback = (text: string, isError = false) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setFeedback({ text, isError });
    if (!isError) {
      timerRef.current = window.setTimeout(() => setFeedback(null), 4000);
    }
  };

  // Enforce direct URL / deep-link ticket access guard
  if (directTicketId) {
    const check = getTicketDetail(currentUser, directTicketId, { logViewAudit: false });
    if (!check.ok) {
      return (
        <div className="max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-red-900">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            Not allowed
          </div>
          <p className="text-sm text-red-800">{check.error}</p>
          {onClearDirectTicket && (
            <button
              type="button"
              onClick={onClearDirectTicket}
              className="min-h-[44px] rounded-lg bg-white border border-red-300 px-4 text-sm font-medium text-red-900 hover:bg-red-100"
            >
              Back to tickets
            </button>
          )}
        </div>
      );
    }
  }

  const baseList =
    mode === 'mine'
      ? getMyOwnTickets(currentUser)
      : getVisibleTickets(currentUser);

  const filtered = baseList.filter((t) => {
    const closed = t.status === 'DONE' || t.status === 'APPROVED' || t.status === 'REJECTED';
    if (filter === 'open' && closed) return false;
    if (filter === 'done' && !closed) return false;
    if (!isParticipant && priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
    if (currentUser.role === 'overall_head' && commFilter !== 'all' && t.ownerCommittee !== commFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${t.number} ${t.title} ${t.description} ${t.reporterName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const selected = selectedId ? baseList.find((t) => t.id === selectedId) : null;
  const staffOptions = selected?.ownerCommittee
    ? getCommitteeStaffForReassign(currentUser, selected.ownerCommittee).filter((p) => p.id !== currentUser.id)
    : [];
  const canReassign =
    selected &&
    (currentUser.role === 'head' ||
      currentUser.role === 'overall_head' ||
      (currentUser.role === 'officer' && selected.claimedById === currentUser.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {mode === 'mine' ? 'My Tickets' : 'Committee Tickets'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {filtered.length} shown · {isParticipant ? 'Private safety reports go only to Overall Heads' : 'Safety reports are visible only to Overall Heads'}
          </p>
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {(['open', 'done', 'all'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`min-h-[36px] px-3.5 rounded-md text-xs font-medium capitalize transition-colors ${
                filter === f ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Search & staff filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ticket #, title, or reporter…"
            className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm"
          />
        </div>
        {!isParticipant && (
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium"
          >
            <option value="all">All priorities</option>
            <option value="P1">P1 (Urgent)</option>
            <option value="P2">P2 (Event-day)</option>
            <option value="P3">P3 (Standard)</option>
          </select>
        )}
        {currentUser.role === 'overall_head' && (
          <select
            aria-label="Filter by committee"
            value={commFilter}
            onChange={(e) => setCommFilter(e.target.value as 'all' | CommitteeCode)}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium"
          >
            <option value="all">All committees</option>
            {COMMITTEES.map((c) => (
              <option key={c.code} value={c.code}>{c.code} · {c.name}</option>
            ))}
          </select>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.isError ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-2.5 text-sm flex items-center justify-between gap-2 ${
            feedback.isError
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-blue-200 bg-blue-50 text-blue-900'
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.isError && (
            <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold underline">
              Dismiss
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No tickets match this view.</div>
          ) : (
            filtered.map((t) => {
              const isUrgent = t.priority === 'P1' && t.status !== 'DONE' && !t.acknowledgedAt;
              const isEscalated = t.status === 'ESCALATED';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(t.id);
                    setFeedback(null);
                    // Audits PERSONAL_DATA_VIEWED when Overall Head opens a specific ticket
                    getTicketDetail(currentUser, t.id, { logViewAudit: true });
                  }}
                  className={`w-full text-left p-4 transition-colors hover:bg-slate-50 ${
                    selectedId === t.id ? 'bg-blue-50/50' : isUrgent ? 'bg-red-50/60' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900">{t.title}</div>
                    <span className="font-mono text-xs text-slate-500 shrink-0 tabular-nums">{t.number}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600 line-clamp-2">{t.description}</div>
                  <div className={`mt-2 text-xs tabular-nums ${isUrgent || isEscalated ? 'text-red-700 font-semibold' : 'text-slate-500'}`}>
                    {isParticipant ? (
                      <>
                        {getFriendlyCommitteeName(t.ownerCommittee, t.overallHeadOnly)} ·{' '}
                        <span className="font-medium text-slate-700">
                          {getFriendlyParticipantStatus(t.status, t.decisionReason)}
                        </span>{' '}
                        · {timeAgoLabel(t.createdAt, nowMs)}
                      </>
                    ) : (
                      <>
                        {t.overallHeadOnly ? 'Overall Heads only' : t.ownerCommittee || 'OH'} · {t.priority} · {t.status}
                        {t.escalationLevel > 0 ? ` (Esc L${t.escalationLevel})` : ''} · {timeAgoLabel(t.createdAt, nowMs)}
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-5">
          {selected ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <div className="font-mono text-xs text-slate-500">
                  {isParticipant ? selected.number : `${selected.number} · ${selected.problemId}`}
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-900">{selected.title}</h2>
                <p className="mt-1.5 text-sm text-slate-700 whitespace-pre-wrap">{selected.description}</p>
                <div className="mt-2 text-xs text-slate-500">
                  {isParticipant ? (
                    <>
                      Team: {getFriendlyCommitteeName(selected.ownerCommittee, selected.overallHeadOnly)}
                      {selected.location ? ` · Location: ${selected.location}` : ''}
                    </>
                  ) : (
                    <>
                      Reporter: {selected.reporterName}
                      {selected.location ? ` · Location: ${selected.location}` : ''}
                    </>
                  )}
                </div>
                {selected.claimedByName && (
                  <div className="mt-1.5 text-xs font-medium text-emerald-800">
                    {isParticipant
                      ? selected.priority === 'P1'
                        ? 'Help is on the way. An organizer has seen your report.'
                        : 'Someone from the team is working on this.'
                      : selected.priority === 'P1'
                        ? `Acknowledged by ${selected.claimedByName}${selected.acknowledgedAt ? ` (${formatManilaDateTime(selected.acknowledgedAt)})` : ''}`
                        : `Claimed by ${selected.claimedByName}`}
                  </div>
                )}
                {selected.decisionReason && (
                  <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700">
                    <strong>
                      {isParticipant ? getFriendlyParticipantStatus(selected.status) : `${selected.status} reason`}:
                    </strong>{' '}
                    {selected.decisionReason}
                  </div>
                )}
                {selected.photoDataUrl && (
                  <img src={selected.photoDataUrl} alt="Ticket attachment" className="mt-3 max-h-48 rounded-lg object-cover border border-slate-200" />
                )}
              </div>

              {/* RA 10173 Breach Response Checklist on Data Incident Tickets */}
              {selected.isDataIncident && currentUser.role === 'overall_head' && (
                <div className="pt-3 border-t border-rose-200 space-y-2 rounded-xl bg-rose-50/60 p-3">
                  <div className="text-xs font-bold text-rose-900 uppercase tracking-wide">
                    RA 10173 Breach Response Checklist
                  </div>
                  <div className="space-y-2">
                    {BREACH_CHECKLIST_ITEMS.map((item) => {
                      const checked = Boolean(selected.breachChecklist?.[item.key]);
                      return (
                        <label key={item.key} className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => updateIncidentChecklist(currentUser, selected.id, item.key, e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-700"
                          />
                          <span>
                            <span className="font-semibold">{item.label}</span>
                            <span className="block text-[11px] text-slate-600">{item.help}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Staff actions */}
              {!isParticipant && selected.status !== 'DONE' && selected.status !== 'APPROVED' && selected.status !== 'REJECTED' && (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {selected.status !== 'CLAIMED' && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = claimTicket(currentUser, selected.id);
                          showFeedback(res.ok ? (selected.priority === 'P1' ? 'Acknowledged! Reporter notified.' : 'Ticket claimed.') : res.error || '', !res.ok);
                        }}
                        className={`min-h-[44px] flex-1 rounded-lg px-4 text-sm font-medium text-white ${
                          selected.priority === 'P1' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-700 hover:bg-blue-800'
                        }`}
                      >
                        {selected.priority === 'P1' ? 'Acknowledge' : 'Claim'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const res = completeTicket(currentUser, selected.id);
                        showFeedback(res.ok ? 'Ticket marked Done.' : res.error || '', !res.ok);
                      }}
                      className="min-h-[44px] flex-1 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
                    >
                      Done
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = escalateTicketManually(currentUser, selected.id);
                        showFeedback(res.ok ? 'Escalated.' : res.error || '', !res.ok);
                      }}
                      className="min-h-[44px] rounded-lg border border-amber-300 bg-amber-50 px-3 text-sm font-medium text-amber-900 hover:bg-amber-100"
                    >
                      Escalate
                    </button>
                  </div>

                  {canReassign && staffOptions.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        {currentUser.role === 'officer' ? 'Hand over shift to peer' : 'Assign / reassign'}
                      </div>
                      <input
                        type="text"
                        value={handoverNote}
                        onChange={(e) => setHandoverNote(e.target.value)}
                        placeholder="Optional handover note…"
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs"
                      />
                      <div className="flex gap-2">
                        <select
                          aria-label="Reassign ticket to officer"
                          value={reassignId}
                          onChange={(e) => setReassignId(e.target.value)}
                          className="flex-1 min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs"
                        >
                          <option value="">Select officer…</option>
                          {staffOptions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.fullName}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!reassignId}
                          onClick={() => {
                            const res = reassignTicket(currentUser, selected.id, reassignId, handoverNote);
                            showFeedback(
                              res.ok ? (currentUser.role === 'officer' ? 'Ticket handed over.' : 'Ticket assigned.') : res.error || '',
                              !res.ok,
                            );
                            if (res.ok) {
                              setReassignId('');
                              setHandoverNote('');
                            }
                          }}
                          className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                        >
                          {currentUser.role === 'officer' ? 'Hand over' : 'Assign'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Reporter reopen within 24h */}
              {selected.reporterId === currentUser.id && selected.status === 'DONE' && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <label htmlFor="reopen-reason" className="block text-xs font-medium text-slate-700">
                    Issue not solved? Reopen within 24h
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="reopen-reason"
                      type="text"
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      placeholder="Short reason…"
                      className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = reopenTicket(currentUser, selected.id, reopenReason);
                        showFeedback(res.ok ? 'Ticket reopened.' : res.error || '', !res.ok);
                        if (res.ok) setReopenReason('');
                      }}
                      className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium hover:bg-slate-50"
                    >
                      Reopen
                    </button>
                  </div>
                </div>
              )}

              {/* Vertical Timeline */}
              <div className="pt-3 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-700 mb-3">Timeline</div>
                <ol className="relative border-l-2 border-slate-200 ml-2 pl-4 space-y-3.5">
                  {selected.events.map((ev, idx) => {
                    const isLast = idx === selected.events.length - 1;
                    const actorLabel = isParticipant
                      ? getParticipantTimelineActorLabel(ev.actorId, selected.reporterId, selected.ownerCommittee, selected.overallHeadOnly)
                      : ev.actorName;
                    return (
                      <li key={ev.id} className="relative text-xs text-slate-600">
                        <span
                          aria-hidden="true"
                          className={`absolute -left-[22px] top-1 w-2.5 h-2.5 rounded-full border-2 border-white ${
                            isLast ? 'bg-blue-700' : 'bg-slate-400'
                          }`}
                        />
                        <div className="leading-relaxed">
                          <span className="font-semibold text-slate-900">{actorLabel}:</span>{' '}
                          <span>{ev.message}</span>
                        </div>
                        <div className="text-slate-400 font-mono text-[11px] tabular-nums mt-0.5">
                          {formatManilaDateTime(ev.at)}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Select a ticket to view details and timeline.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function LostFoundView({ currentUser }: { currentUser: Person }) {
  const [kind, setKind] = useState<'lost' | 'found'>('lost');
  const [desc, setDesc] = useState('');
  const [loc, setLoc] = useState('');
  const [msg, setMsg] = useState('');
  const isLog = currentUser.role === 'overall_head' || (currentUser.role !== 'participant' && currentUser.committee === 'LOG');

  const lfItems = getVisibleTickets(currentUser).filter((t) => t.problemId === 'LOG-LOSTFOUND');
  const lostItems = lfItems.filter((t) => t.lostFoundKind === 'lost');
  const foundItems = lfItems.filter((t) => t.lostFoundKind === 'found');
  const [matchLost, setMatchLost] = useState('');
  const [matchFound, setMatchFound] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createTicket(currentUser, {
      problemId: 'LOG-LOSTFOUND',
      titleOverride: kind === 'lost' ? 'Lost item report' : 'Found item log',
      description: desc,
      location: loc,
      lostFoundKind: kind,
    });
    if (res.ok) {
      setMsg(`Submitted ${res.ticket?.number} to Logistics.`);
      setDesc('');
      setLoc('');
    } else setMsg(res.error || '');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Lost & Found
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Report a missing item or turn in something found. Logistics handles matching and returns.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          {msg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="max-w-xl rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setKind('lost')}
            className={`min-h-[40px] rounded-md text-sm font-medium ${kind === 'lost' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
          >
            I lost something
          </button>
          <button
            type="button"
            onClick={() => setKind('found')}
            className={`min-h-[40px] rounded-md text-sm font-medium ${kind === 'found' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
          >
            I found something
          </button>
        </div>
        <input
          type="text"
          required
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Describe item (color, brand, stickers…)"
          className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm"
        />
        <input
          type="text"
          required
          value={loc}
          onChange={(e) => setLoc(e.target.value)}
          placeholder="Where was it last seen / found?"
          className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm"
        />
        <button
          type="submit"
          className="min-h-[46px] w-full rounded-lg bg-blue-700 text-sm font-medium text-white hover:bg-blue-800"
        >
          Submit {kind} report
        </button>
      </form>

      {isLog && (
        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900">Logistics Lost & Found Board</h2>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-2">
            <select aria-label="Select lost item" value={matchLost} onChange={(e) => setMatchLost(e.target.value)} className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-2.5 text-xs">
              <option value="">Lost item…</option>
              {lostItems.map((i) => <option key={i.id} value={i.id}>{i.number}: {i.description.slice(0, 40)}</option>)}
            </select>
            <select aria-label="Select found item" value={matchFound} onChange={(e) => setMatchFound(e.target.value)} className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-2.5 text-xs">
              <option value="">Found item…</option>
              {foundItems.map((i) => <option key={i.id} value={i.id}>{i.number}: {i.description.slice(0, 40)}</option>)}
            </select>
            <button
              type="button"
              disabled={!matchLost || !matchFound}
              onClick={() => {
                matchLostFoundItems(currentUser, matchLost, matchFound);
                setMsg('Items matched and reporter notified.');
              }}
              className="min-h-[42px] rounded-lg bg-slate-900 px-4 text-xs font-medium text-white disabled:opacity-40"
            >
              Match pair
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { title: 'Lost reports', items: lostItems },
              { title: 'Found items', items: foundItems },
            ].map((col) => (
              <div key={col.title} className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
                <div className="px-4 py-3 font-semibold text-sm text-slate-900">{col.title}</div>
                {col.items.map((item) => (
                  <div key={item.id} className="p-4 space-y-1.5">
                    <div className="text-sm font-medium text-slate-900">{item.description}</div>
                    <div className="text-xs text-slate-500">{item.number} · {item.location} · {item.status}</div>
                    {!item.lostFoundReturned && (
                      <button
                        type="button"
                        onClick={() => markLostFoundReturned(currentUser, item.id)}
                        className="mt-1 min-h-[36px] rounded-md border border-slate-300 px-3 text-xs font-medium hover:bg-slate-50"
                      >
                        Mark returned
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function RequestView({ currentUser, onCreated }: { currentUser: Person; onCreated: () => void }) {
  const [committee, setCommittee] = useState<CommitteeCode>('LOG');
  const [priority, setPriority] = useState<Priority>('P3');
  const [dueBy, setDueBy] = useState('14:00');
  const [desc, setDesc] = useState('');
  const [msg, setMsg] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createTicket(currentUser, {
      problemId: 'LOG-GATEPASS',
      ownerOverride: committee,
      priorityOverride: priority,
      titleOverride: `Request to ${committee}`,
      description: desc,
      dueBy,
    });
    if (res.ok) {
      setMsg(`Request ${res.ticket?.number} sent to ${committee}.`);
      setDesc('');
      onCreated();
    } else setMsg(res.error || '');
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Cross-committee request
        </h1>
        <p className="mt-1 text-sm text-slate-600">Send a free-form request with a deadline to another committee.</p>
      </div>
      {msg && <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">{msg}</div>}
      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="req-comm" className="block text-xs font-medium text-slate-700 mb-1">To committee</label>
            <select id="req-comm" value={committee} onChange={(e) => setCommittee(e.target.value as CommitteeCode)} className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm bg-white">
              {COMMITTEES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="req-prio" className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
            <select id="req-prio" value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm bg-white">
              <option value="P3">P3 (standard)</option>
              <option value="P2">P2 (event-day urgent)</option>
            </select>
          </div>
          <div>
            <label htmlFor="req-due" className="block text-xs font-medium text-slate-700 mb-1">Deadline (Manila)</label>
            <input id="req-due" type="time" value={dueBy} onChange={(e) => setDueBy(e.target.value)} className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm" />
          </div>
        </div>
        <textarea required rows={4} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What do you need and where?" className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm" />
        <button type="submit" className="w-full min-h-[46px] rounded-lg bg-blue-700 text-sm font-medium text-white hover:bg-blue-800">
          Send request
        </button>
      </form>
    </div>
  );
}

export function ApprovalsView({ currentUser }: { currentUser: Person }) {
  const pending = getPendingApprovals(currentUser);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [reasonErrors, setReasonErrors] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const reasonRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const infoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (infoTimerRef.current) window.clearTimeout(infoTimerRef.current);
    };
  }, []);

  const handleDecision = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    if (decidingId === id) return;
    setError('');
    setInfo('');
    const reason = (reasons[id] ?? '').trim();
    if (decision === 'REJECTED' && !reason) {
      setReasonErrors((prev) => ({ ...prev, [id]: 'Enter a short reason before rejecting so the requester knows why.' }));
      reasonRefs.current[id]?.focus();
      return;
    }
    setReasonErrors((prev) => ({ ...prev, [id]: '' }));
    setDecidingId(id);
    const res = await decideApproval(currentUser, id, decision, reason);
    setDecidingId(null);
    if (!res.ok) {
      setError(res.error || 'Decision failed.');
      return;
    }
    setInfo(`Marked ${decision.toLowerCase()} and notified the requester.`);
    if (infoTimerRef.current) window.clearTimeout(infoTimerRef.current);
    infoTimerRef.current = window.setTimeout(() => setInfo(''), 4000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Approvals inbox
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {pending.length} pending · Rejecting requires a reason visible to the requester
        </p>
      </div>
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">{error}</div>}
      {info && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">{info}</div>}

      {pending.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          All caught up. No pending approvals.
        </div>
      ) : (
        <div className="space-y-4">
          {pending.map((t) => {
            const hasErr = Boolean(reasonErrors[t.id]);
            const isDeciding = decidingId === t.id;
            return (
              <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-slate-500">{t.number} · {t.problemId} · {t.ownerCommittee || 'OH'}</div>
                    <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900">{t.title}</h2>
                  </div>
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{t.description}</p>

                {/* SEC-DETAILS Old -> New diff */}
                {t.problemId === 'SEC-DETAILS' && t.approvalPayload?.fullName && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500">Name change:</span>
                    <span className="font-mono text-slate-700 line-through">{t.reporterName}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span className="font-mono font-semibold text-blue-800">{t.approvalPayload.fullName}</span>
                  </div>
                )}

                {/* SEC-EXCUSE details & check-in badge */}
                {t.problemId === 'SEC-EXCUSE' && t.approvalPayload && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1 text-slate-700">
                    <div><strong>Class:</strong> {t.approvalPayload.className || '—'} · <strong>Date:</strong> {t.approvalPayload.date || '—'}</div>
                    <div><strong>Professor:</strong> {t.approvalPayload.professor || '—'}</div>
                    <div>
                      <strong>Check-in:</strong>{' '}
                      {t.approvalPayload.checkedIn === 'true' ? (
                        <span className="text-emerald-700 font-semibold">
                          Verified{t.approvalPayload.checkedInAt ? ` (${formatManilaDateTime(t.approvalPayload.checkedInAt)})` : ''}
                        </span>
                      ) : (
                        <span className="text-amber-800 font-semibold">Not checked in</span>
                      )}
                    </div>
                  </div>
                )}

                {/* PRG-CHANGE Old -> New schedule diff */}
                {t.problemId === 'PRG-CHANGE' && t.approvalPayload && (
                  <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 text-xs space-y-1.5 text-slate-800">
                    <div className="font-semibold text-amber-950">
                      Schedule change: {t.approvalPayload.segmentTitle || t.approvalPayload.segmentId}
                    </div>
                    {(t.approvalPayload.newStartTime || t.approvalPayload.newEndTime) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-600">Time:</span>
                        <span className="font-mono line-through text-slate-500">
                          {t.approvalPayload.oldStartTime}–{t.approvalPayload.oldEndTime}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        <span className="font-mono font-semibold text-blue-800">
                          {t.approvalPayload.newStartTime || t.approvalPayload.oldStartTime}–{t.approvalPayload.newEndTime || t.approvalPayload.oldEndTime}
                        </span>
                      </div>
                    )}
                    {t.approvalPayload.newRoom && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-600">Room:</span>
                        <span className="line-through text-slate-500">{t.approvalPayload.oldRoom}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        <span className="font-semibold text-blue-800">{t.approvalPayload.newRoom}</span>
                      </div>
                    )}
                  </div>
                )}

                <p className="text-xs text-slate-500">Requested by {t.reporterName}</p>
                <div>
                  <label htmlFor={`reason-${t.id}`} className="sr-only">Decision reason for {t.number}</label>
                  <input
                    ref={(el) => { reasonRefs.current[t.id] = el; }}
                    id={`reason-${t.id}`}
                    type="text"
                    value={reasons[t.id] ?? ''}
                    onChange={(e) => {
                      setReasons({ ...reasons, [t.id]: e.target.value });
                      if (reasonErrors[t.id]) setReasonErrors((prev) => ({ ...prev, [t.id]: '' }));
                    }}
                    placeholder="Optional note for approve · Required reason for reject"
                    className={`w-full min-h-[44px] rounded-lg border px-3.5 text-sm ${
                      hasErr ? 'border-red-500 ring-2 ring-red-200 focus:outline-none' : 'border-slate-300'
                    }`}
                  />
                  {hasErr && (
                    <p className="mt-1 text-xs font-medium text-red-700">{reasonErrors[t.id]}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isDeciding}
                    onClick={() => void handleDecision(t.id, 'APPROVED')}
                    className="min-h-[44px] flex-1 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {isDeciding ? 'Saving…' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    disabled={isDeciding}
                    onClick={() => void handleDecision(t.id, 'REJECTED')}
                    className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-red-700 hover:bg-red-50 hover:border-red-300 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DashboardView({
  currentUser,
  onNavigate,
}: {
  currentUser: Person;
  onNavigate: (s: ScreenId) => void;
}) {
  const [confirmAckId, setConfirmAckId] = useState<string | null>(null);
  const attendance = getAttendanceStats();
  const openTickets = getVisibleTickets(currentUser).filter((t) => t.status !== 'DONE' && t.status !== 'APPROVED' && t.status !== 'REJECTED');
  const unclaimedUrgent = openTickets.filter((t) => (t.priority === 'P1' && !t.acknowledgedAt) || t.status === 'ESCALATED');
  const inProgressUrgent = openTickets.filter((t) => t.priority === 'P1' && Boolean(t.acknowledgedAt));
  const byCommittee = COMMITTEES.map((c) => ({
    ...c,
    count: openTickets.filter((t) => t.ownerCommittee === c.code).length,
    p2: openTickets.filter((t) => t.ownerCommittee === c.code && t.priority === 'P2').length,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Overall Head Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">Live overview of incidents, escalations, and check-ins</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Checked in</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">
            {attendance.checkedIn} / {attendance.registered}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">{attendance.rate}% attendance</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Open tickets</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">{openTickets.length}</div>
          <div className="text-xs text-slate-500">Across all committees</div>
        </div>
        <div className={`rounded-2xl border p-4 ${unclaimedUrgent.length > 0 ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white'}`}>
          <div className="text-xs text-red-800">Unclaimed urgent / escalated</div>
          <div className={`mt-1 font-display text-2xl font-bold tabular-nums ${unclaimedUrgent.length > 0 ? 'text-red-700' : 'text-slate-900'}`}>
            {unclaimedUrgent.length}
          </div>
          <div className="text-xs text-red-700">Needs immediate action</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Pending approvals</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">
            {getPendingApprovals(currentUser).length}
          </div>
          <button type="button" onClick={() => onNavigate('approvals')} className="text-xs font-medium text-blue-700 hover:underline mt-0.5">
            Open inbox
          </button>
        </div>
      </div>

      {unclaimedUrgent.length > 0 && (
        <div className="rounded-2xl border border-red-300 bg-red-50 p-5 space-y-3">
          <div className="flex items-center gap-2 text-red-900 font-bold text-sm">
            <AlertOctagon className="w-5 h-5 text-red-600" aria-hidden="true" />
            Unclaimed urgent & escalated alerts
          </div>
          <div className="space-y-2">
            {unclaimedUrgent.map((t) => (
              <div key={t.id} className="rounded-xl bg-white border border-red-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {t.number} · {t.title}
                  </div>
                  <div className="text-xs text-red-800 mt-0.5">
                    {t.overallHeadOnly ? 'CONFIDENTIAL (Overall Heads only)' : t.ownerCommittee || 'OH'} · {t.priority} · {t.status}
                    {t.location ? ` · ${t.location}` : ''}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">{t.description}</div>
                </div>
                {confirmAckId === t.id ? (
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        claimTicket(currentUser, t.id);
                        setConfirmAckId(null);
                      }}
                      className="min-h-[44px] rounded-lg bg-red-600 px-3.5 text-xs font-bold text-white hover:bg-red-700"
                    >
                      Confirm acknowledge
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAckId(null)}
                      className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (t.priority === 'P1') setConfirmAckId(t.id);
                      else claimTicket(currentUser, t.id);
                    }}
                    className="min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 shrink-0"
                  >
                    {t.priority === 'P1' ? 'Acknowledge' : 'Claim'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {inProgressUrgent.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3">
          <div className="text-amber-950 font-bold text-sm">
            In progress — acknowledged urgent items ({inProgressUrgent.length})
          </div>
          <div className="space-y-2">
            {inProgressUrgent.map((t) => (
              <div key={t.id} className="rounded-xl bg-white border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {t.number} · {t.title}
                  </div>
                  <div className="text-xs text-amber-900 mt-0.5">
                    Acknowledged by <strong>{t.claimedByName || 'Overall Head'}</strong>
                    {t.acknowledgedAt ? ` · ${formatManilaDateTime(t.acknowledgedAt)}` : ''}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">{t.description}</div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => completeTicket(currentUser, t.id)}
                    className="min-h-[40px] rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Mark Done
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
          Open tickets by committee
        </div>
        <div className="divide-y divide-slate-100">
          {byCommittee.map((c) => (
            <div key={c.code} className="px-5 py-3 flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-slate-900 w-9">{c.code}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="text-slate-700">{c.name}</span>
              </div>
              <div className="tabular-nums text-xs text-slate-600">
                <strong className="text-slate-900 text-sm">{c.count}</strong> open
                {c.p2 > 0 ? ` · ${c.p2} P2` : ''}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
