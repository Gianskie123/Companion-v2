import { useEffect, useRef, useState } from 'react';
import { AlertOctagon, HeartPulse, Phone, ShieldAlert, X } from 'lucide-react';
import { createTicket } from '../lib/dataAccess';
import type { Person, Ticket } from '../lib/types';

interface SosModalProps {
  currentUser: Person;
  securityPhone?: string;
  initialKind?: 'medical' | 'safety' | 'urgent';
  onClose: () => void;
  onSubmitted: (ticket: Ticket) => void;
}

export function SosModal({
  currentUser,
  securityPhone = '0917-555-0199',
  initialKind,
  onClose,
  onSubmitted,
}: SosModalProps) {
  const [kind, setKind] = useState<'medical' | 'safety' | 'urgent'>(initialKind ?? 'medical');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<Ticket | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!location.trim()) {
      setError('Please tell us where you are so help can reach you fast.');
      return;
    }
    const problemId = kind === 'safety' ? 'CORE-SAFETY' : 'CORE-MEDICAL';
    const res = createTicket(currentUser, {
      problemId,
      sosKind: kind,
      location: location.trim(),
      description:
        description.trim() ||
        (kind === 'safety'
          ? 'Confidential safety or harassment emergency.'
          : kind === 'medical'
            ? 'Medical emergency reported via SOS.'
            : 'Urgent incident reported via SOS.'),
      priorityOverride: 'P1',
    });
    if (!res.ok || !res.ticket) {
      setError(res.error || 'Could not send SOS.');
      return;
    }
    setSubmitted(res.ticket);
    onSubmitted(res.ticket);
  };

  const telHref = `tel:${securityPhone.replace(/[^\d+]/g, '')}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/60 p-0 lg:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Emergency SOS"
    >
      <div className="w-full max-w-md rounded-t-3xl lg:rounded-2xl bg-white shadow-2xl overflow-hidden border border-red-200 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between bg-red-600 px-5 py-4 text-white">
          <div className="flex items-center gap-2 font-display text-lg font-bold">
            <AlertOctagon className="w-5 h-5" aria-hidden="true" />
            Emergency SOS
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close SOS"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-red-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Campus security hotline always visible on the SOS sheet */}
          <div className="rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-red-700">
                Campus security hotline
              </div>
              <div className="font-mono text-base font-bold text-red-950 tabular-nums">
                {securityPhone}
              </div>
            </div>
            <a
              href={telHref}
              aria-label={`Call campus security at ${securityPhone}`}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3.5 text-xs font-bold text-white hover:bg-red-800 whitespace-nowrap shrink-0"
            >
              <Phone className="w-4 h-4" aria-hidden="true" />
              Call security
            </a>
          </div>

          {submitted ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-2">
                <p className="text-base font-bold text-red-900">
                  SOS sent ({submitted.number})
                </p>
                <p className="text-sm text-red-900 leading-relaxed">
                  Overall Heads have been alerted. Stay where you are if safe. Call campus security:{' '}
                  <strong className="font-mono">{securityPhone}</strong>.
                </p>
                <p className="text-xs text-red-700">
                  {submitted.sosKind === 'safety'
                    ? 'This report is private and visible only to Overall Heads. It keeps re-alerting every 2 minutes until acknowledged. This was not sent to the AI.'
                    : 'Responders are being re-alerted every 2 minutes until someone acknowledges. This was not sent to the AI.'}
                </p>
                <p className="text-xs text-red-800 font-medium">
                  Location: {submitted.location}
                </p>
              </div>
              <a
                href={telHref}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700"
              >
                <Phone className="w-4 h-4" aria-hidden="true" />
                Call security ({securityPhone})
              </a>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[46px] rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Close and track in My Tickets
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <p className="text-sm font-medium text-slate-800 mb-2">What kind of emergency?</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'medical' as const, label: 'Medical', icon: HeartPulse },
                    { id: 'safety' as const, label: 'Safety', icon: ShieldAlert },
                    { id: 'urgent' as const, label: 'Other urgent', icon: AlertOctagon },
                  ].map(({ id, label, icon: Ic }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setKind(id)}
                      className={`min-h-[64px] flex flex-col items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors ${
                        kind === id
                          ? 'border-red-600 bg-red-50 text-red-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Ic className="w-5 h-5" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
                {kind === 'safety' && (
                  <p className="mt-2 text-xs text-red-700 font-medium">
                    Private: visible only to Overall Heads — never shown to committee boards or other staff. This is never sent to the AI.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="sos-location" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Where are you?
                </label>
                <input
                  id="sos-location"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Grand Auditorium Row C, Main Lobby"
                  className="w-full min-h-[46px] rounded-lg border border-slate-300 px-3.5 text-sm focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-600/15"
                />
              </div>

              <div>
                <label htmlFor="sos-details" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Short details (optional)
                </label>
                <textarea
                  id="sos-details"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What happened?"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-red-600 focus:outline-none"
                />
              </div>

              {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[50px] rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 transition-colors"
              >
                Send Urgent Alert
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
