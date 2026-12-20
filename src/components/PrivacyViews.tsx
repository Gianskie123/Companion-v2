import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  getEventPublicInfo,
  savePrivacyConsent,
  submitDataIncident,
} from '../lib/dataAccess';
import {
  BREACH_CHECKLIST_ITEMS,
  PRIVACY_NOTICE_SECTIONS,
  PRIVACY_NOTICE_VERSION,
  PROTOTYPE_DISCLAIMER,
} from '../lib/privacy';
import { runNotificationsSelfTests } from '../lib/notificationsSelfTest';
import { runPrivacySelfTests, type SelfTestCheckResult } from '../lib/privacySelfTest';
import type { Person, ScreenId } from '../lib/types';

export function PrivacyConsentGate({
  user,
  onAccepted,
}: {
  user: Person;
  onAccepted: () => void;
}) {
  const publicEvent = getEventPublicInfo();
  const [mediaPhotos, setMediaPhotos] = useState(false);
  const [emailAnnouncements, setEmailAnnouncements] = useState(false);
  const [improveAnswers, setImproveAnswers] = useState(false);

  const handleAgree = () => {
    savePrivacyConsent(user, { mediaPhotos, emailAnnouncements, improveAnswers });
    onAccepted();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2.5 text-teal-800">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            <div>
              <h1 className="text-lg font-bold text-slate-900">Privacy Notice & Consent</h1>
              <p className="text-xs text-slate-600">
                Philippine Data Privacy Act of 2012 (RA 10173) · Notice v{PRIVACY_NOTICE_VERSION}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm text-slate-700">
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>{PROTOTYPE_DISCLAIMER}</span>
          </div>

          <p className="text-slate-700">
            Welcome, <span className="font-semibold text-slate-900">{user.fullName}</span>. Before using Companion, please review how your data is handled for <span className="font-medium">{publicEvent.name}</span>.
          </p>

          <div className="space-y-3">
            {PRIVACY_NOTICE_SECTIONS.map((sec) => (
              <div key={sec.title} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">{sec.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{sec.body}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 p-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">Privacy contact (DPO): </span>
            {publicEvent.privacyContactEmail || 'dpo@example.edu'}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-800">
              Optional consents (all OFF by default — editable anytime in Profile)
            </p>
            <label className="flex items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={mediaPhotos}
                onChange={(e) => setMediaPhotos(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
              />
              <span>I agree to appear in official event photos or videos published by Media.</span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={emailAnnouncements}
                onChange={(e) => setEmailAnnouncements(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
              />
              <span>I agree to receive optional event announcement emails.</span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={improveAnswers}
                onChange={(e) => setImproveAnswers(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
              />
              <span>I opt in to allowing de-identified question topics to improve future event FAQs.</span>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={handleAgree}
            className="w-full rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 sm:w-auto"
          >
            I understand and agree
          </button>
        </div>
      </div>
    </div>
  );
}

export function PrivacyCenterView({
  onNavigate,
}: {
  onNavigate: (s: ScreenId) => void;
}) {
  const publicEvent = getEventPublicInfo();
  const policy = publicEvent.retentionPolicy ?? {
    chatDays: 30,
    ticketsDays: 90,
    docsDays: 365,
    auditDays: 365,
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Privacy Notice & Rights</h1>
          <p className="text-sm text-slate-600">
            Philippine Data Privacy Act of 2012 (RA 10173) · Version {PRIVACY_NOTICE_VERSION}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="shrink-0 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
        >
          Manage My Data
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <span>{PROTOTYPE_DISCLAIMER}</span>
      </div>

      <div className="space-y-3">
        {PRIVACY_NOTICE_SECTIONS.map((sec) => (
          <section key={sec.title} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-slate-900">
              <Lock className="h-4 w-4 text-teal-700" />
              <h2 className="text-sm font-bold">{sec.title}</h2>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{sec.body}</p>
          </section>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-900">Retention Schedule</h2>
        <div className="mt-2 grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-3">Chat history: <span className="font-semibold">{policy.chatDays} days</span> after event</div>
          <div className="rounded-xl bg-slate-50 p-3">Operational tickets: <span className="font-semibold">{policy.ticketsDays} days</span></div>
          <div className="rounded-xl bg-slate-50 p-3">Check-ins & issued docs: <span className="font-semibold">{policy.docsDays} days</span></div>
          <div className="rounded-xl bg-slate-50 p-3">Safety reports: <span className="font-semibold">De-identified</span> for accountability</div>
          <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">Audit log (metadata only): <span className="font-semibold">{policy.auditDays} days</span></div>
        </div>
        <p className="mt-3 text-xs text-slate-600">
          Questions or data requests? Contact the Data Protection Officer at{' '}
          <span className="font-semibold text-teal-800">{publicEvent.privacyContactEmail || 'dpo@example.edu'}</span>.
        </p>
      </section>
    </div>
  );
}

export function DataIncidentView({
  user,
  onNavigate,
  onToast,
}: {
  user: Person;
  onNavigate: (s: ScreenId, entityId?: string) => void;
  onToast: (msg: string) => void;
}) {
  const [summary, setSummary] = useState('');
  const [affectedScope, setAffectedScope] = useState('');
  const [discoveredAt, setDiscoveredAt] = useState(new Date().toISOString().slice(0, 16));
  const [immediateAction, setImmediateAction] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (user.role === 'participant' || user.role === 'officer') {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
        Only Heads and Overall Heads can report a data incident.
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = submitDataIncident(user, {
      summary,
      affectedScope,
      discoveredAt,
      immediateAction,
    });
    if (!res.ok) {
      setError(res.error || 'Could not submit data incident.');
      return;
    }
    onToast(`Confidential P1 data incident ${res.ticket?.number} sent to Overall Heads.`);
    setSummary('');
    setAffectedScope('');
    setImmediateAction('');
    onNavigate(user.role === 'overall_head' ? 'dashboard' : 'chat');
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-center gap-2.5">
        <ShieldAlert className="h-6 w-6 text-rose-700" />
        <div>
          <h1 className="text-xl font-bold text-slate-900">Report a data incident</h1>
          <p className="text-sm text-slate-600">
            Creates a confidential P1 ticket for Overall Heads with an RA 10173 breach response checklist.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
        Do <span className="font-semibold">not</span> paste leaked personal data, passwords, emails, or student IDs here. Describe the category and approximate count only.
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700">What happened?</label>
          <textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            rows={3}
            placeholder="e.g. Unintended spreadsheet link shared in committee group chat."
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            required
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Affected data types & approximate count</label>
          <input
            type="text"
            value={affectedScope}
            onChange={(e) => setAffectedScope(e.target.value)}
            placeholder="e.g. Attendance check-in status, approx. 12 records"
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            required
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">When discovered</label>
          <input
            type="datetime-local"
            value={discoveredAt}
            onChange={(e) => setDiscoveredAt(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Immediate containment taken (optional)</label>
          <input
            type="text"
            value={immediateAction}
            onChange={(e) => setImmediateAction(e.target.value)}
            placeholder="e.g. Revoked link sharing permission"
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
        {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
        <button
          type="submit"
          className="rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
        >
          Escalate confidential P1 incident
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-900">RA 10173 Breach Response Checklist</h2>
        <p className="mt-1 text-xs text-slate-600">
          Overall Heads can check off each step inside the created P1 incident ticket.
        </p>
        <ul className="mt-3 space-y-2 text-xs text-slate-700">
          {BREACH_CHECKLIST_ITEMS.map((item) => (
            <li key={item.key} className="rounded-xl bg-slate-50 p-2.5">
              <p className="font-semibold text-slate-900">{item.label}</p>
              <p className="mt-0.5 text-slate-600">{item.help}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function PrivacySelfTestView({ user }: { user: Person }) {
  const [tab, setTab] = useState<'privacy' | 'notifications'>('privacy');
  const [privacyResults, setPrivacyResults] = useState<SelfTestCheckResult[] | null>(null);
  const [notifResults, setNotifResults] = useState<SelfTestCheckResult[] | null>(null);
  const [running, setRunning] = useState(false);

  if (user.role !== 'overall_head') {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
        Only Overall Heads can access the Privacy &amp; Notifications self-test screen.
      </div>
    );
  }

  const handleRun = async () => {
    setRunning(true);
    try {
      const pOut = await runPrivacySelfTests(user);
      const nOut = await runNotificationsSelfTests(user);
      setPrivacyResults(pOut);
      setNotifResults(nOut);
    } finally {
      setRunning(false);
    }
  };

  const results = tab === 'privacy' ? privacyResults : notifResults;
  const passCount = results ? results.filter((r) => r.passed).length : 0;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900">Privacy &amp; Notifications self-test</h1>
          <p className="text-sm text-slate-600">
            Executes 10 privacy checks and 7 event-update notification checks live against the real data access layer, redaction pipeline, and chat rules inside an isolated snapshot.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRun}
          disabled={running}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          {running ? 'Running checks…' : 'Run all checks'}
        </button>
      </div>

      <div className="flex gap-1.5 rounded-lg bg-slate-100 p-1 w-fit" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'privacy'}
          onClick={() => setTab('privacy')}
          className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold ${
            tab === 'privacy' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Privacy checks {privacyResults ? `(${privacyResults.filter((r) => r.passed).length}/${privacyResults.length})` : '(10)'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'notifications'}
          onClick={() => setTab('notifications')}
          className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold ${
            tab === 'notifications' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Notifications self-test {notifResults ? `(${notifResults.filter((r) => r.passed).length}/${notifResults.length})` : '(7)'}
        </button>
      </div>

      {results && (
        <div
          className={`flex items-center justify-between rounded-2xl border p-4 ${
            passCount === results.length
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {passCount === results.length ? (
              <ShieldCheck className="h-6 w-6 text-emerald-700" />
            ) : (
              <ShieldAlert className="h-6 w-6 text-rose-700" />
            )}
            <div>
              <p className="text-base font-bold">
                {passCount} / {results.length} {tab === 'privacy' ? 'privacy' : 'notification'} checks passed
              </p>
              <p className="text-xs opacity-80">
                Live session data was not modified (executed inside an isolated snapshot).
              </p>
            </div>
          </div>
        </div>
      )}

      {!results && !running && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          Tap <span className="font-semibold text-slate-900">Run all checks</span> to verify RA 10173 privacy isolation, secret-safe event updates, 2-minute batching, approval gates, segment Undo, and simulated email outbox delivery.
        </div>
      )}

      {results && (
        <div className="space-y-2.5">
          {results.map((r) => (
            <div
              key={r.id}
              className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5"
            >
              {r.passed ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    #{r.id}. {r.title}
                  </p>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                      r.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {r.passed ? 'Pass' : 'Fail'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{r.evidence}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
