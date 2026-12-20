import { useState } from 'react';
import { ArrowRight, Bell, Check, ChevronDown, ChevronUp, Edit3, ExternalLink, Lock, MapPin, Wifi, X } from 'lucide-react';
import { getCapabilitiesForPerson } from '../lib/capabilities';
import {
  getDemoNowMs,
  getEventPublicInfo,
  getMyNotifications,
  getSegmentChangesForToday,
  getWifiCredentials,
  markAllNotificationsRead,
  markEventUpdateSeen,
  markNotificationRead,
  requestOrApplyScheduleChange,
} from '../lib/dataAccess';
import { formatManilaDateTime, formatManilaTime, getCurrentAndNextSegment, timeAgoLabel } from '../lib/rules';
import { COMMITTEE_MAP, type Person, type ScheduleSegment, type ScreenId } from '../lib/types';

export function ScheduleView({ currentUser }: { currentUser: Person }) {
  const event = getEventPublicInfo();
  const nowMs = getDemoNowMs();
  const { current, next } = getCurrentAndNextSegment(event.segments, nowMs, event.date);
  const isStaff = currentUser.role !== 'participant';
  const isOh = currentUser.role === 'overall_head';
  const segmentChanges = getSegmentChangesForToday(currentUser);

  const [editingSeg, setEditingSeg] = useState<ScheduleSegment | null>(null);
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const openEditor = (seg: ScheduleSegment) => {
    setEditingSeg(seg);
    setNewStart(seg.startTime);
    setNewEnd(seg.endTime);
    setNewRoom(seg.room);
    setReason('');
    setFeedback(null);
  };

  const handleSubmitChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSeg) return;
    const res = requestOrApplyScheduleChange(currentUser, {
      segmentId: editingSeg.id,
      newStartTime: newStart !== editingSeg.startTime ? newStart : undefined,
      newEndTime: newEnd !== editingSeg.endTime ? newEnd : undefined,
      newRoom: newRoom !== editingSeg.room ? newRoom : undefined,
      reason: reason.trim() || 'Schedule adjustment',
    });
    if (!res.ok) {
      setFeedback({ text: res.error || 'Could not update schedule.', isError: true });
      return;
    }
    setEditingSeg(null);
    if (res.applied) {
      setFeedback({
        text: `Updated "${editingSeg.title}". Notified ${res.notifiedCount ?? 0} recipient(s).`,
      });
    } else {
      setFeedback({
        text: `Change request ${res.ticket?.number ?? ''} submitted to the Overall Head. The schedule stays unchanged until approved.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Schedule
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {event.date} · Asia/Manila · Now {formatManilaTime(nowMs)}
          </p>
        </div>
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

      {(current || next) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {current && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
              <div className="text-xs font-semibold text-blue-800">Happening now</div>
              <div className="mt-1 font-display text-lg font-bold text-slate-900">{current.title}</div>
              <div className="mt-1 text-xs text-slate-700 font-mono tabular-nums">
                {current.startTime}–{current.endTime} · {current.room}
              </div>
            </div>
          )}
          {next && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">Up next</div>
              <div className="mt-1 font-display text-lg font-bold text-slate-900">{next.title}</div>
              <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                {next.startTime}–{next.endTime} · {next.room}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        {event.segments.map((seg) => {
          const isCurrent = current?.id === seg.id;
          const isNext = next?.id === seg.id;
          const diffs = segmentChanges[seg.id] ?? [];
          return (
            <div
              key={seg.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-5 ${
                isCurrent ? 'bg-blue-50/40' : ''
              }`}
            >
              <div className="font-mono text-sm font-medium text-slate-700 tabular-nums sm:w-28 shrink-0">
                {seg.startTime}–{seg.endTime}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-semibold text-slate-900">{seg.title}</span>
                  {isCurrent && <span className="text-xs font-semibold text-blue-700">· Current</span>}
                  {isNext && <span className="text-xs font-semibold text-slate-500">· Next</span>}
                  {diffs.length > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                      Changed
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  {seg.room}
                  {seg.speaker ? ` · ${seg.speaker}` : ''}
                </div>
                {diffs.length > 0 && (
                  <div className="mt-2 space-y-0.5 rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-1.5 text-xs text-amber-950">
                    {diffs.map((d, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium capitalize">{d.field === 'startTime' ? 'Start' : d.field === 'endTime' ? 'End' : d.field}:</span>
                        <span className="line-through opacity-75">{d.oldValue}</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        <span className="font-semibold">{d.newValue}</span>
                      </div>
                    ))}
                  </div>
                )}
                {isStaff && seg.techNotes && (
                  <div className="mt-1.5 text-xs text-slate-500">
                    Tech notes: {seg.techNotes}
                  </div>
                )}
              </div>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => openEditor(seg)}
                  className="self-start min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  {isOh ? 'Edit' : 'Request change'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Inline modal for OH direct edit / Staff approval request */}
      {editingSeg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isOh ? 'Edit schedule segment' : 'Request schedule change'}
        >
          <form onSubmit={handleSubmitChange} className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {isOh ? 'Edit segment' : 'Request schedule change'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">{editingSeg.title}</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setEditingSeg(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {!isOh && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                This creates an approval ticket for the Overall Head. The schedule will not change until approved.
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start time (HH:MM)</label>
                <input
                  required
                  value={newStart}
                  onChange={(e) => setNewStart(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End time (HH:MM)</label>
                <input
                  required
                  value={newEnd}
                  onChange={(e) => setNewEnd(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Room</label>
              <input
                required
                value={newRoom}
                onChange={(e) => setNewRoom(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason (optional)</label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Speaker flight delayed by 30 minutes"
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800"
              >
                {isOh ? 'Apply & notify' : 'Submit for OH approval'}
              </button>
              <button
                type="button"
                onClick={() => setEditingSeg(null)}
                className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function InfoView({
  currentUser,
  onNavigate,
}: {
  currentUser: Person;
  onNavigate: (s: ScreenId) => void;
}) {
  const [section, setSection] = useState<'venue' | 'facilities' | 'faq' | 'wifi' | 'contacts'>('venue');
  const event = getEventPublicInfo();
  const wifi = getWifiCredentials(currentUser);
  const canSeeWifi = wifi.ok;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Event Info
        </h1>
        <p className="mt-1 text-sm text-slate-600">{event.name} · Official details</p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Event info sections">
        {[
          { id: 'venue' as const, label: 'Venue & Dress' },
          { id: 'facilities' as const, label: 'Facilities' },
          { id: 'faq' as const, label: 'FAQ' },
          { id: 'wifi' as const, label: 'Wi-Fi' },
          { id: 'contacts' as const, label: 'Contacts' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={section === tab.id}
            onClick={() => setSection(tab.id)}
            className={`min-h-[42px] px-4 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
              section === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {section === 'venue' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">Venue</h2>
            <p className="text-sm font-semibold text-slate-900">{event.venueName}</p>
            <p className="text-sm text-slate-600">{event.venueAddress}</p>
            <a
              href={event.venueMapUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
              Open campus map
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Dress code</h2>
              <p className="mt-1 text-sm text-slate-600">{event.dressCode}</p>
            </div>
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-sm font-semibold text-slate-900">Helpful links</div>
              <a
                href={event.feedbackUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between min-h-[44px] text-sm text-blue-700 hover:underline"
              >
                Evaluation & feedback form
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
              <a
                href={event.photosUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between min-h-[44px] text-sm text-blue-700 hover:underline"
              >
                Official event photos
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}

      {section === 'facilities' && (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          {event.facilities.map((fac) => (
            <div key={fac.id} className="p-5">
              <h2 className="text-sm font-semibold text-slate-900">{fac.name}</h2>
              <p className="mt-1 text-sm text-slate-700">{fac.location}</p>
              <p className="mt-1 text-xs text-slate-500">{fac.notes}</p>
            </div>
          ))}
        </div>
      )}

      {section === 'faq' && (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          {event.faqs.map((faq) => (
            <div key={faq.id} className="p-5">
              <h2 className="text-sm font-semibold text-slate-900">{faq.question}</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
            </div>
          ))}
        </div>
      )}

      {section === 'wifi' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 max-w-lg">
          {canSeeWifi ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                <Wifi className="w-4 h-4" aria-hidden="true" />
                Wi-Fi access unlocked
              </div>
              <div className="grid grid-cols-1 gap-3 pt-1">
                <div>
                  <div className="text-xs text-slate-500">Network name (SSID)</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900">
                    {wifi.ssid}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Password</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900">
                    {wifi.password}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <Lock className="w-4 h-4 text-slate-500" aria-hidden="true" />
                Check in to view Wi-Fi details
              </div>
              <p className="text-sm text-slate-600">
                Wi-Fi credentials are shown only to staff and to participants who have checked in at the Secretariat desk.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('qr')}
                className="min-h-[44px] rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
              >
                Show My QR
              </button>
            </div>
          )}
        </div>
      )}

      {section === 'contacts' && (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          {event.contacts.map((c) => {
            const info = COMMITTEE_MAP[c.committee];
            return (
              <div key={c.committee} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {info.code} · {info.name}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {c.leadName} · {c.location}
                  </div>
                </div>
                <a
                  href={`mailto:${c.email}`}
                  className="text-sm font-mono text-blue-700 hover:underline min-h-[36px] inline-flex items-center"
                >
                  {c.email}
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function NotificationsView({
  currentUser,
  onNavigate,
}: {
  currentUser: Person;
  onNavigate: (s: ScreenId, prefill?: { ticketId?: string }) => void;
}) {
  const mine = getMyNotifications(currentUser);
  const unread = mine.filter((n) => !n.read).length;
  const nowMs = getDemoNowMs();

  const grouped = mine.reduce<Array<{ day: string; items: typeof mine }>>((acc, n) => {
    const day = new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(n.createdAt));
    const found = acc.find((g) => g.day === day);
    if (found) found.items.push(n);
    else acc.push({ day, items: [n] });
    return acc;
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {unread} unread · Channels show production delivery (“in-app” or “email”)
          </p>
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={() => markAllNotificationsRead(currentUser.id)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            Mark all read
          </button>
        )}
      </div>

      {mine.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          <Bell className="w-6 h-6 mx-auto mb-2 text-slate-400" aria-hidden="true" />
          No notifications yet.
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((g) => (
            <div key={g.day} className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 px-1">
                {g.day}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
                {g.items.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 transition-colors ${
                      n.urgent && !n.read ? 'bg-red-50/70' : !n.read ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        markNotificationRead(currentUser.id, n.id);
                        if (n.linkScreen) {
                          onNavigate(
                            n.linkScreen as ScreenId,
                            n.linkEntityId && (n.linkScreen === 'my_tickets' || n.linkScreen === 'tickets')
                              ? { ticketId: n.linkEntityId }
                              : undefined,
                          );
                        }
                      }}
                      className="w-full text-left hover:opacity-90"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="text-sm font-semibold text-slate-900">
                          {n.title}
                          {!n.read && <span className="ml-2 text-xs font-semibold text-blue-700">New</span>}
                        </div>
                        <span className="text-xs text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                          {timeAgoLabel(n.createdAt, nowMs)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600 whitespace-pre-wrap">{n.body}</p>
                      <div className="mt-1.5 text-xs text-slate-500">
                        Channel: {n.channel} · {formatManilaDateTime(n.createdAt)}
                      </div>
                    </button>
                    {n.eventUpdateId && !n.read && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => markEventUpdateSeen(currentUser, n.eventUpdateId!)}
                          className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Got it
                        </button>
                        {n.linkScreen === 'schedule' && (
                          <button
                            type="button"
                            onClick={() => {
                              markEventUpdateSeen(currentUser, n.eventUpdateId!);
                              onNavigate('schedule');
                            }}
                            className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Open schedule
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function HelpView({
  currentUser,
  onNavigate,
}: {
  currentUser: Person;
  onNavigate: (s: ScreenId) => void;
}) {
  const caps = getCapabilitiesForPerson(currentUser);
  const [expanded, setExpanded] = useState<string | null>(caps[0]?.id ?? null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          What can I do?
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Generated strictly from your role permissions ({caps.length} available actions).
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        {caps.map((cap) => {
          const isOpen = expanded === cap.id;
          return (
            <div key={cap.id} className="p-4">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setExpanded(isOpen ? null : cap.id)}
                  className="flex-1 text-left min-h-[44px] flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{cap.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{cap.summary}</div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(cap.screen)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Open
                </button>
              </div>
              {isOpen && (
                <ol className="mt-3 pl-5 list-decimal space-y-1 text-sm text-slate-600">
                  {cap.steps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ol>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
