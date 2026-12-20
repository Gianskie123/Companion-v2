import { useState } from 'react';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  Mail,
  Megaphone,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  createManualEventUpdate,
  getEventPublicInfo,
  getSimulatedEmailOutbox,
  getSimulatedTelegramOutbox,
  getVisibleEventUpdates,
  resendEventUpdateToUnseen,
} from '../lib/dataAccess';
import {
  UPDATE_AUDIENCE_LABEL,
  UPDATE_TYPE_LABEL,
} from '../lib/eventUpdates';
import { formatManilaDateTime } from '../lib/rules';
import {
  COMMITTEES,
  type CommitteeCode,
  type EventUpdateAudience,
  type EventUpdateChannel,
  type EventUpdateType,
  type Person,
} from '../lib/types';

const UPDATE_TYPES: EventUpdateType[] = [
  'schedule_change',
  'delay',
  'room_change',
  'cancellation',
  'general_notice',
  'advisory',
];

const AUDIENCE_OPTIONS: EventUpdateAudience[] = [
  'everyone',
  'participants',
  'checked_in_and_staff',
  'staff',
  'committee',
];

const CHANNEL_LABEL: Record<EventUpdateChannel, string> = {
  'in-app': 'In-app',
  push: 'Browser push',
  email: 'Email (simulated)',
  telegram: 'Telegram (simulated)',
};

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  sent: { label: 'Sent', cls: 'bg-emerald-100 text-emerald-800' },
  scheduled: { label: 'Scheduled', cls: 'bg-blue-100 text-blue-800' },
  pending_approval: { label: 'Pending OH approval', cls: 'bg-amber-100 text-amber-900' },
  rejected: { label: 'Rejected', cls: 'bg-rose-100 text-rose-800' },
};

export function EventUpdatesView({ currentUser }: { currentUser: Person }) {
  const isOh = currentUser.role === 'overall_head';
  const isHead = currentUser.role === 'head';
  const event = getEventPublicInfo();
  const updates = isOh ? getVisibleEventUpdates(currentUser) : [];

  const [type, setType] = useState<EventUpdateType>('schedule_change');
  const [summary, setSummary] = useState('');
  const [audience, setAudience] = useState<EventUpdateAudience>('everyone');
  const [audienceCommittee, setAudienceCommittee] = useState<CommitteeCode>(
    currentUser.committee ?? 'SEC',
  );
  const [channels, setChannels] = useState<EventUpdateChannel[]>(['in-app', 'push']);
  const [scheduledFor, setScheduledFor] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [pushPerm, setPushPerm] = useState<string>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );

  if (!isOh && !isHead) {
    return (
      <div className="max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
        Not allowed. Only Heads and Overall Heads can open Event updates.
      </div>
    );
  }

  const toggleChannel = (ch: EventUpdateChannel) => {
    if (ch === 'in-app') return;
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch],
    );
  };

  const handleRequestPush = async () => {
    if (typeof Notification === 'undefined') return;
    const res = await Notification.requestPermission();
    setPushPerm(res);
  };

  const handleConfirmSend = () => {
    setFeedback(null);
    const res = createManualEventUpdate(currentUser, {
      type,
      summary: summary.trim(),
      audience,
      audienceCommittee: audience === 'committee' ? audienceCommittee : undefined,
      channels,
      scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
      urgent: isOh ? urgent : false,
    });
    if (!res.ok) {
      setFeedback({ text: res.error || 'Could not create event update.', isError: true });
      return;
    }
    setPreviewOpen(false);
    setSummary('');
    setScheduledFor('');
    setUrgent(false);
    if (res.needsApproval) {
      setFeedback({
        text: 'Submitted adjustment for Overall Head approval. Nobody is notified until approved.',
      });
    } else if (scheduledFor) {
      setFeedback({
        text: `Scheduled event update for ${formatManilaDateTime(new Date(scheduledFor).toISOString())}.`,
      });
    } else {
      setFeedback({
        text: `Event update sent to ${res.notifiedCount ?? 0} recipient(s).`,
      });
    }
  };

  const handleResend = (updateId: string) => {
    setFeedback(null);
    const res = resendEventUpdateToUnseen(currentUser, updateId);
    if (!res.ok) {
      setFeedback({ text: res.error || 'Could not resend update.', isError: true });
      return;
    }
    setFeedback({
      text:
        res.resentCount && res.resentCount > 0
          ? `Resent update to ${res.resentCount} recipient(s) who had not tapped Got it yet.`
          : 'Everyone in this update’s audience has already seen it.',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Event updates
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isOh
              ? 'Automatic change logs, recipient seen counts, and manual adjustment announcements.'
              : 'Draft an event adjustment announcement. Overall Head approval is required before delivery.'}
          </p>
        </div>
        {pushPerm === 'default' && (
          <button
            type="button"
            onClick={() => void handleRequestPush()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <BellRing className="w-4 h-4" aria-hidden="true" />
            Enable browser push
          </button>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.isError ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.isError
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Manual "Announce an adjustment" composer */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Announce an adjustment
            </h2>
            <p className="text-xs text-slate-500">
              {isOh
                ? 'Major updates and urgent advisories send immediately after preview.'
                : 'Your draft goes to the Overall Head approvals inbox before anyone is notified.'}
            </p>
          </div>
        </div>

        {!previewOpen ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!summary.trim()) {
                setFeedback({ text: 'Enter a clear adjustment message first.', isError: true });
                return;
              }
              setFeedback(null);
              setPreviewOpen(true);
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="eu-type" className="block text-xs font-medium text-slate-700 mb-1">
                  Update type
                </label>
                <select
                  id="eu-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as EventUpdateType)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {UPDATE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {UPDATE_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="eu-aud" className="block text-xs font-medium text-slate-700 mb-1">
                  Audience
                </label>
                <select
                  id="eu-aud"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as EventUpdateAudience)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {AUDIENCE_OPTIONS.map((a) => (
                    <option key={a} value={a}>
                      {UPDATE_AUDIENCE_LABEL[a]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {audience === 'committee' && (
              <div>
                <label htmlFor="eu-comm" className="block text-xs font-medium text-slate-700 mb-1">
                  Target committee
                </label>
                <select
                  id="eu-comm"
                  value={audienceCommittee}
                  onChange={(e) => setAudienceCommittee(e.target.value as CommitteeCode)}
                  className="w-full sm:w-64 min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {COMMITTEES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="eu-msg" className="block text-xs font-medium text-slate-700 mb-1">
                Message (no passwords or personal data of others)
              </label>
              <textarea
                id="eu-msg"
                rows={3}
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="e.g. Afternoon Panel Talk moved to Room 105 due to AC maintenance."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700">Channels</div>
              <div className="flex flex-wrap gap-2">
                {(['in-app', 'push', 'email', 'telegram'] as EventUpdateChannel[]).map((ch) => {
                  const active = channels.includes(ch);
                  return (
                    <label
                      key={ch}
                      className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3 text-xs font-medium cursor-pointer ${
                        active
                          ? 'border-blue-300 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      } ${ch === 'in-app' ? 'opacity-80 cursor-not-allowed' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        disabled={ch === 'in-app'}
                        onChange={() => toggleChannel(ch)}
                      />
                      {CHANNEL_LABEL[ch]}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label htmlFor="eu-sched" className="block text-xs font-medium text-slate-700 mb-1">
                  Schedule send time (optional)
                </label>
                <input
                  id="eu-sched"
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              {isOh && (
                <label className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={urgent}
                    onChange={(e) => setUrgent(e.target.checked)}
                  />
                  Mark as urgent advisory (stays pinned)
                </label>
              )}
            </div>

            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Preview update
            </button>
          </form>
        ) : (
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-blue-800">
              Preview before sending
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-900">
                  {UPDATE_TYPE_LABEL[type]}
                  {urgent ? ' · Urgent' : ''}
                </span>
                <span className="text-xs text-slate-500">
                  {UPDATE_AUDIENCE_LABEL[audience]}
                  {audience === 'committee' ? ` (${audienceCommittee})` : ''}
                </span>
              </div>
              <p className="text-slate-700 whitespace-pre-wrap">{summary}</p>
              <div className="text-xs text-slate-500 pt-1 border-t border-slate-100">
                Channels: {channels.map((c) => CHANNEL_LABEL[c]).join(', ')}
                {scheduledFor ? ` · Scheduled for ${formatManilaDateTime(new Date(scheduledFor).toISOString())}` : ' · Send immediately'}
              </div>
              {channels.includes('email') && (
                <div className="text-xs text-slate-600">
                  Email subject: <span className="font-mono font-medium">{event.name} — Schedule update</span> (1 simulated email per recipient; no visible recipient list)
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleConfirmSend}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {isHead
                  ? 'Submit for OH approval'
                  : scheduledFor
                    ? 'Schedule update'
                    : 'Send now'}
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Edit draft
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Update History (Overall Head only) */}
      {isOh && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Update history ({updates.length})
            </h2>
          </div>

          {updates.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No event updates yet. Edit a room, time, or venue in Event Setup, or announce an adjustment above.
            </div>
          ) : (
            <div className="space-y-3">
              {updates.map((u) => {
                const statusInfo = STATUS_STYLE[u.status] ?? { label: u.status, cls: 'bg-slate-100 text-slate-700' };
                const totalRecipients = u.recipientIds.length;
                const seenCount = u.seenByIds.length;
                const unseenCount = Math.max(0, totalRecipients - seenCount);
                return (
                  <article key={u.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`rounded-full px-2 py-0.5 font-semibold ${statusInfo.cls}`}>
                            {statusInfo.label}
                          </span>
                          <span className="font-medium text-slate-600">{UPDATE_TYPE_LABEL[u.type]}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600">
                            {UPDATE_AUDIENCE_LABEL[u.audience]}
                            {u.audienceCommittee ? ` (${u.audienceCommittee})` : ''}
                          </span>
                          {(u.type === 'advisory' || u.isMajor) && (
                            <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                              {u.type === 'advisory' ? 'Advisory' : 'Major'}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900">{u.summary}</h3>
                      </div>
                      <div className="text-right text-xs text-slate-500 tabular-nums shrink-0">
                        {u.status === 'sent' && (
                          <div className="font-semibold text-slate-800">
                            {seenCount} of {totalRecipients} seen
                          </div>
                        )}
                        <div>{formatManilaDateTime(u.updatedAt)}</div>
                      </div>
                    </div>

                    {u.changes.length > 0 && (
                      <div className="rounded-xl bg-slate-50 border border-slate-100 divide-y divide-slate-100">
                        {u.changes.map((c, idx) => (
                          <div key={idx} className="px-3 py-2 text-xs flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-700">{c.label}:</span>
                            {c.isSecret ? (
                              <span className="text-teal-800 font-medium">{c.newValue}</span>
                            ) : (
                              <>
                                <span className="line-through text-slate-500">{c.oldValue}</span>
                                <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                <span className="font-semibold text-blue-800">{c.newValue}</span>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>By {u.createdByName}</span>
                        <span>Channels: {u.channels.map((c) => CHANNEL_LABEL[c]).join(', ')}</span>
                        {u.status === 'scheduled' && u.scheduledFor && (
                          <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            Scheduled {formatManilaDateTime(u.scheduledFor)}
                          </span>
                        )}
                      </div>
                      {u.status === 'sent' && unseenCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleResend(u.id)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          Resend to people who haven’t seen it ({unseenCount})
                        </button>
                      )}
                      {u.status === 'sent' && totalRecipients > 0 && unseenCount === 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          All seen
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function EmailOutboxView({ currentUser }: { currentUser: Person }) {
  const [tab, setTab] = useState<'email' | 'telegram'>('email');

  if (currentUser.role !== 'overall_head') {
    return (
      <div className="max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
        Not allowed. Only Overall Heads can inspect the simulated email and Telegram outbox.
      </div>
    );
  }

  const emails = getSimulatedEmailOutbox(currentUser);
  const telegrams = getSimulatedTelegramOutbox(currentUser);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Email outbox
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Prototype only — no real emails or Telegram messages are sent. Each email is addressed to one recipient with no visible recipient list.
        </p>
      </div>

      <div className="flex gap-1.5 rounded-lg bg-slate-100 p-1 w-fit" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'email'}
          onClick={() => setTab('email')}
          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-md px-3.5 text-xs font-semibold ${
            tab === 'email' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Mail className="w-3.5 h-3.5" aria-hidden="true" />
          Emails ({emails.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'telegram'}
          onClick={() => setTab('telegram')}
          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-md px-3.5 text-xs font-semibold ${
            tab === 'telegram' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          Telegram ({telegrams.length})
        </button>
      </div>

      {tab === 'email' && (
        emails.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No simulated emails queued yet. Major changes (date, venue, cancellation, time shift &gt; 15 min, or advisory) and 15-minute unseen fallbacks appear here.
          </div>
        ) : (
          <div className="space-y-3">
            {emails.map((em) => (
              <article key={em.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div>
                      <span className="text-slate-500">To:</span>{' '}
                      <span className="font-mono font-semibold text-slate-900">{em.toEmail}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Subject:</span>{' '}
                      <span className="font-semibold text-slate-900">{em.subject}</span>
                    </div>
                  </div>
                  <div className="text-right space-y-0.5 shrink-0">
                    <span className="inline-block rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                      Status: Simulated
                    </span>
                    <div className="text-slate-500 tabular-nums">{formatManilaDateTime(em.createdAt)}</div>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700">
                  {em.body}
                </pre>
                <div className="text-[11px] text-slate-500">
                  Reason:{' '}
                  {em.reason === 'major_change'
                    ? 'Major schedule change'
                    : em.reason === 'unseen_15m'
                      ? 'Unseen after 15 min fallback'
                      : em.reason === 'manual_announcement'
                        ? 'Manual adjustment announcement'
                        : 'Manual resend'}
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {tab === 'telegram' && (
        telegrams.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No simulated Telegram messages yet. Users with a linked demo handle receive messages here when an update includes Telegram.
          </div>
        ) : (
          <div className="space-y-3">
            {telegrams.map((tg) => (
              <article key={tg.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-slate-500">Handle:</span>{' '}
                    <span className="font-mono font-semibold text-slate-900">{tg.telegramHandle}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                      Status: Simulated
                    </span>
                    <span className="text-slate-500 tabular-nums">{formatManilaDateTime(tg.createdAt)}</span>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700">
                  {tg.text}
                </pre>
              </article>
            ))}
          </div>
        )
      )}
    </div>
  );
}
