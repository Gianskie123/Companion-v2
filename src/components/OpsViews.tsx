import { useState } from 'react';
import { AlertTriangle, Download, ExternalLink, Megaphone, Palette, ShieldCheck } from 'lucide-react';
import {
  addReceipt,
  checkBroadcastForPii,
  createBroadcast,
  exportEventReportCsv,
  getBroadcasts,
  getEventPublicInfo,
  getEventReportSummary,
  getVisibleBudgets,
  getVisibleReceipts,
  setCommitteeBudget,
} from '../lib/dataAccess';
import { buildCsv, downloadTextFile, formatManilaDateTime } from '../lib/rules';
import {
  COMMITTEES,
  type BroadcastAudience,
  type CommitteeCode,
  type Person,
} from '../lib/types';

export function BlastsView({ currentUser }: { currentUser: Person }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audienceType, setAudienceType] = useState<'all_participants' | 'checked_in' | 'staff' | 'committee'>('all_participants');
  const [committee, setCommittee] = useState<CommitteeCode>('SEC');
  const [channels, setChannels] = useState<Array<'in-app' | 'email'>>(['in-app']);
  const [urgent, setUrgent] = useState(false);
  const [ackPii, setAckPii] = useState(false);
  const [preview, setPreview] = useState(false);
  const [msg, setMsg] = useState('');
  const isOh = currentUser.role === 'overall_head';
  const broadcasts = getBroadcasts(currentUser);
  const piiCheck = checkBroadcastForPii(`${title} ${body}`);

  const toggleChannel = (ch: 'in-app' | 'email') => {
    setChannels((prev) => (prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]));
  };

  const audience: BroadcastAudience =
    audienceType === 'committee' ? { type: 'committee', committee } : { type: audienceType };

  const handleSend = () => {
    const res = createBroadcast(currentUser, {
      title,
      body,
      audience,
      channels,
      urgent,
      acknowledgePiiWarning: ackPii,
    });
    if (!res.ok) {
      setMsg(res.error || 'Could not submit announcement.');
      return;
    }
    setMsg(
      res.broadcast?.status === 'sent'
        ? `Urgent broadcast sent individually to ${res.broadcast.deliveryReport?.sent ?? 0} recipients.`
        : 'Submitted for PUB Head / Overall Head approval. Nobody receives it until approved.',
    );
    setTitle('');
    setBody('');
    setAckPii(false);
    setPreview(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Announcements & Blasts
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {isOh
            ? 'Overall Heads can send self-approved urgent broadcasts or standard announcements.'
            : 'Every blast requires PUB Head or Overall Head approval before delivery.'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Delivered individually — recipients cannot see each other&apos;s emails or names.
        </p>
      </div>

      {msg && <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">{msg}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 max-w-2xl">
        <input
          type="text"
          value={title}
          onChange={(e) => { setTitle(e.target.value); setAckPii(false); }}
          placeholder="Announcement headline"
          className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm"
        />
        <textarea
          rows={3}
          value={body}
          onChange={(e) => { setBody(e.target.value); setAckPii(false); }}
          placeholder="Write the announcement message…"
          className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
        />
        {piiCheck.hasPii && (
          <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2 text-xs text-amber-950">
            <div className="flex items-start gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Possible personal data detected ({piiCheck.found.join(', ')}). Remove personal names, emails, phone numbers, or student IDs before broadcasting.
              </span>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={ackPii}
                onChange={(e) => setAckPii(e.target.checked)}
              />
              <span>I confirm this is intentional public event contact info, not someone&apos;s private data.</span>
            </label>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="blast-aud" className="block text-xs font-medium text-slate-700 mb-1">Audience</label>
            <select
              id="blast-aud"
              value={audienceType}
              onChange={(e) => setAudienceType(e.target.value as typeof audienceType)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm bg-white"
            >
              <option value="all_participants">All participants</option>
              <option value="checked_in">Checked-in participants</option>
              <option value="staff">All staff</option>
              <option value="committee">One committee</option>
            </select>
          </div>
          {audienceType === 'committee' && (
            <div>
              <label htmlFor="blast-comm" className="block text-xs font-medium text-slate-700 mb-1">Committee</label>
              <select
                id="blast-comm"
                value={committee}
                onChange={(e) => setCommittee(e.target.value as CommitteeCode)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm bg-white"
              >
                {COMMITTEES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
              </select>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="inline-flex items-center gap-2 min-h-[40px]">
            <input type="checkbox" checked={channels.includes('in-app')} onChange={() => toggleChannel('in-app')} />
            In-app
          </label>
          <label className="inline-flex items-center gap-2 min-h-[40px]">
            <input type="checkbox" checked={channels.includes('email')} onChange={() => toggleChannel('email')} />
            Email (simulated, sent individually)
          </label>
          <label className="inline-flex items-center gap-2 min-h-[40px] text-red-800">
            <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
            Urgent broadcast
          </label>
        </div>

        {!preview ? (
          <button
            type="button"
            disabled={!title.trim() || !body.trim() || channels.length === 0 || (piiCheck.hasPii && !ackPii)}
            onClick={() => setPreview(true)}
            className="min-h-[44px] rounded-lg bg-slate-900 px-5 text-sm font-medium text-white disabled:opacity-40"
          >
            Preview announcement
          </button>
        ) : (
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-600">Preview · Channels: {channels.join(', ')} (individual delivery)</div>
            <div className="text-base font-bold text-slate-900">{title}</div>
            <p className="text-sm text-slate-700 whitespace-pre-wrap">{body}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSend}
                className={`min-h-[44px] flex-1 rounded-lg px-4 text-sm font-medium text-white ${
                  isOh && urgent ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {isOh && urgent ? 'Send urgent broadcast now' : 'Submit for Head approval'}
              </button>
              <button
                type="button"
                onClick={() => setPreview(false)}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium"
              >
                Edit
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        <div className="px-5 py-3 font-semibold text-sm text-slate-900 flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-slate-500" aria-hidden="true" />
          Announcement history & delivery reports
        </div>
        {broadcasts.length === 0 ? (
          <div className="p-5 text-sm text-slate-500">No announcements visible for your role.</div>
        ) : (
          broadcasts.map((b) => (
            <div key={b.id} className="p-5 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900">{b.title}</div>
                <span className="text-xs font-semibold uppercase text-slate-700">{b.status}</span>
              </div>
              <p className="text-sm text-slate-600">{b.body}</p>
              <div className="text-xs text-slate-500">
                By {b.createdByName} · {formatManilaDateTime(b.createdAt)} · Channels: {b.channels.join(', ')}
              </div>
              {b.deliveryReport && (
                <div className="text-xs font-medium text-emerald-800 tabular-nums">
                  Delivered individually: {b.deliveryReport.sent} sent · {b.deliveryReport.failed} failed (in-app: {b.deliveryReport.inAppCount}, email: {b.deliveryReport.emailCount})
                </div>
              )}
              {b.decisionReason && b.status === 'rejected' && (
                <div className="text-xs text-red-700">Rejected reason: {b.decisionReason}</div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AssetsView() {
  const event = getEventPublicInfo();
  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Brand Assets
        </h1>
        <p className="mt-1 text-sm text-slate-600">Official logos, templates, and color guidelines from Creatives.</p>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Palette className="w-5 h-5 text-blue-700" aria-hidden="true" />
          {event.name} Brand Kit
        </div>
        <p className="text-sm text-slate-600">
          Use this folder for slide decks, certificates, nametags, and social publicity graphics.
        </p>
        <a
          href={event.brandAssetsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
        >
          Open brand kit
          <ExternalLink className="w-4 h-4" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

export function FinanceView({ currentUser }: { currentUser: Person }) {
  const budgets = getVisibleBudgets(currentUser);
  const receipts = getVisibleReceipts(currentUser);
  const canEdit = currentUser.role === 'overall_head' || (currentUser.role !== 'participant' && currentUser.committee === 'FIN');
  const [comm, setComm] = useState<CommitteeCode>('LOG');
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [budgetAmt, setBudgetAmt] = useState('');
  const [msg, setMsg] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Budgets & Receipts
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {canEdit ? 'Finance view: all committee budgets and liquidation receipts.' : `Showing only ${currentUser.committee} committee budget.`}
          </p>
        </div>
        {currentUser.role === 'overall_head' && (
          <button
            type="button"
            onClick={() => {
              const csv = buildCsv(
                ['committee', 'allocated', 'spent', 'left'],
                budgets.map((b) => [b.committee, b.allocated, b.spent, b.left]),
              );
              downloadTextFile('budgets.csv', csv);
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium hover:bg-slate-50"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Export CSV
          </button>
        )}
      </div>

      {msg && <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">{msg}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {budgets.length === 0 ? (
          <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No budget set for <strong>{currentUser.committee || 'this committee'}</strong> yet. Ask Finance to set one.
          </div>
        ) : (
          budgets.map((b) => (
            <div key={b.committee} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="font-mono text-xs font-semibold text-slate-500">{b.committee}</div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900">
                PHP {b.left.toLocaleString()}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                left · spent {b.spent.toLocaleString()} / {b.allocated.toLocaleString()}
              </div>
            </div>
          ))
        )}
      </div>

      {canEdit && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = addReceipt(currentUser, { committee: comm, amount: Number(amount), purpose });
              setMsg(res.ok ? 'Receipt added to ledger.' : res.error || '');
              if (res.ok) { setAmount(''); setPurpose(''); }
            }}
            className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <h2 className="font-display text-lg font-bold text-slate-900">Log receipt</h2>
            <div className="grid grid-cols-2 gap-2">
              <select value={comm} onChange={(e) => setComm(e.target.value as CommitteeCode)} className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm bg-white">
                {COMMITTEES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
              <input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (PHP)" className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <input required value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Purpose (e.g. printed nametags)" className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm" />
            <button type="submit" className="min-h-[44px] w-full rounded-lg bg-blue-700 text-sm font-medium text-white hover:bg-blue-800">Add receipt</button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = setCommitteeBudget(currentUser, comm, Number(budgetAmt));
              setMsg(res.ok ? `Updated ${comm} budget.` : res.error || '');
              if (res.ok) setBudgetAmt('');
            }}
            className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <h2 className="font-display text-lg font-bold text-slate-900">Set committee budget</h2>
            <select value={comm} onChange={(e) => setComm(e.target.value as CommitteeCode)} className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm bg-white">
              {COMMITTEES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
            </select>
            <input type="number" min={0} required value={budgetAmt} onChange={(e) => setBudgetAmt(e.target.value)} placeholder="Allocated budget (PHP)" className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm tabular-nums" />
            <button type="submit" className="min-h-[44px] w-full rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800">Save budget</button>
          </form>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        <div className="px-5 py-3 text-sm font-semibold text-slate-900">Receipts ledger</div>
        {receipts.length === 0 ? (
          <div className="px-5 py-6 text-sm text-slate-500">
            {budgets.length === 0 && !canEdit
              ? `No budget set for ${currentUser.committee || 'this committee'} yet. Ask Finance to set one.`
              : 'No receipts logged yet.'}
          </div>
        ) : (
          receipts.map((r) => (
            <div key={r.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-900">{r.purpose}</div>
                <div className="text-xs text-slate-500">{r.committee} · {r.submittedByName} · {formatManilaDateTime(r.createdAt)}</div>
              </div>
              <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 shrink-0">
                PHP {r.amount.toLocaleString()}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function EventReportView({ currentUser }: { currentUser: Person }) {
  const report = getEventReportSummary(currentUser);
  const event = getEventPublicInfo();
  const [exportMsg, setExportMsg] = useState('');

  if (!report) {
    return (
      <div className="max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
        Not allowed. Post-event reports are limited to Programs &amp; Planning and Overall Heads.
      </div>
    );
  }

  const maxHour = Math.max(1, ...Object.values(report.checkInsByHour));
  const safetyCounts = report.safetyCategoryCounts ?? {};

  const handleExport = (kind: 'tickets' | 'incidents' | 'safety_counts', filename: string) => {
    const res = exportEventReportCsv(currentUser, kind);
    if (!res.ok || !res.csv) {
      setExportMsg(res.error || 'Could not export report.');
      return;
    }
    downloadTextFile(filename, res.csv);
    setExportMsg(`Exported ${filename} (logged to Audit Log).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Post-Event Report
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Anonymized summary metrics — contains no participant names.
            {!report.canExport && ' CSV downloads are restricted to Overall Heads.'}
          </p>
        </div>
        {report.canExport && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleExport('tickets', 'tickets-anonymized.csv')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium hover:bg-slate-50"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Tickets CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('incidents', 'incidents-anonymized.csv')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium hover:bg-slate-50"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Incidents CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('safety_counts', 'safety-category-counts.csv')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium hover:bg-slate-50"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              Safety counts CSV
            </button>
          </div>
        )}
      </div>

      {exportMsg && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          {exportMsg}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Registered / Checked in</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">
            {report.attendance.checkedIn} / {report.attendance.registered}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">{report.attendance.rate}% rate</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total tickets</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">{report.ticketsTotal}</div>
          <div className="text-xs text-slate-500">{report.incidentsCount} incidents (safety excluded)</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Median time to claim</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">
            {report.medianTimeToClaimMin !== null ? `${report.medianTimeToClaimMin} min` : '—'}
          </div>
          <div className="text-xs text-slate-500">For claimed incidents</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Blasts sent</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">{report.blastsSent}</div>
          <div className="text-xs text-slate-500">Feedback: <a className="text-blue-700 hover:underline" href={report.feedbackUrl} target="_blank" rel="noreferrer">link</a></div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900">Check-ins per hour</h2>
          <div className="space-y-2">
            {Object.entries(report.checkInsByHour).sort().map(([hr, count]) => (
              <div key={hr} className="flex items-center gap-3 text-xs">
                <span className="font-mono w-12 tabular-nums text-slate-600">{hr}</span>
                <div className="flex-1 h-6 rounded bg-slate-100 overflow-hidden">
                  <div className="h-full bg-blue-700 rounded" style={{ width: `${(count / maxHour) * 100}%` }} />
                </div>
                <span className="font-mono w-6 text-right tabular-nums text-slate-900">{count}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900">Tickets by committee &amp; guests</h2>
          <div className="space-y-1.5 text-sm">
            {Object.entries(report.ticketsByCommittee).map(([comm, count]) => (
              <div key={comm} className="flex justify-between py-1 border-b border-slate-100">
                <span className="font-mono text-xs text-slate-700">{comm}</span>
                <span className="tabular-nums font-semibold text-slate-900">{count}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 text-xs text-slate-600">
            Guests by status:{' '}
            {Object.entries(report.guestsByStatus).map(([k, v]) => `${k.replace('_', ' ')}: ${v}`).join(' · ')}
          </div>
        </div>
      </div>

      {report.canExport && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <h2 className="font-display text-lg font-bold text-slate-900">Safety reports (category counts only)</h2>
          <p className="text-xs text-slate-500">No names, locations, or descriptions are ever included in reports or exports.</p>
          {Object.keys(safetyCounts).length === 0 ? (
            <div className="text-sm text-slate-500">No safety reports logged.</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {Object.entries(safetyCounts).map(([cat, count]) => (
                <div key={cat} className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-xs text-slate-500 capitalize">{cat.replace(/_/g, ' ')}</div>
                  <div className="font-display text-xl font-bold tabular-nums text-slate-900">{count}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
        <h2 className="font-display text-lg font-bold text-slate-900">Participant feedback (anonymized)</h2>
        {report.feedbackSummary.count === 0 ? (
          <p className="text-sm text-slate-500">No feedback submissions yet. Participants see the rating card starting at {event.feedbackPromptTime}.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Responses</div>
              <div className="font-display text-xl font-bold tabular-nums text-slate-900">{report.feedbackSummary.count}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Overall</div>
              <div className="font-display text-xl font-bold tabular-nums text-slate-900">{report.feedbackSummary.overallAvg} / 5</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Sessions</div>
              <div className="font-display text-xl font-bold tabular-nums text-slate-900">{report.feedbackSummary.sessionsAvg} / 5</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Venue</div>
              <div className="font-display text-xl font-bold tabular-nums text-slate-900">{report.feedbackSummary.venueAvg} / 5</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

