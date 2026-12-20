import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CheckCircle2, Copy, Download, Eye, EyeOff, Maximize2, Plus, RotateCcw, Search, X, XCircle } from 'lucide-react';
import {
  canScanQr,
  exportAttendeesCsv,
  getAttendanceStats,
  getAttendeesList,
  getCheckInForPerson,
  getEventPublicInfo,
  getExtOfficers,
  getGuests,
  getMyQrString,
  importParticipantsCsv,
  registerWalkIn,
  requestGuestGatePass,
  scanQrCode,
  uncancelRegistration,
  updateGuestStatus,
  upsertGuest,
} from '../lib/dataAccess';
import { downloadTextFile, formatManilaDateTime, formatManilaTime } from '../lib/rules';
import type { Guest, GuestStatus, GuestType, Person } from '../lib/types';

function playCheckInBeep() {
  try {
    navigator.vibrate?.([100]);
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    osc.onended = () => void ctx.close().catch(() => {});
  } catch {
    // ignore audio errors
  }
}

export function MyQrView({ currentUser }: { currentUser: Person }) {
  const publicEvent = getEventPublicInfo();
  const [payload, setPayload] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fullCanvasRef = useRef<HTMLCanvasElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const checkIn = getCheckInForPerson(currentUser.id);
  const cancelled = currentUser.registrationStatus === 'cancelled';

  useEffect(() => {
    let active = true;
    void getMyQrString(currentUser).then((p) => {
      if (!active) return;
      setPayload(p);
      if (canvasRef.current && !cancelled) {
        void QRCode.toCanvas(canvasRef.current, p, { width: 240, margin: 2 });
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser, cancelled]);

  useEffect(() => {
    if (fullScreen && payload && fullCanvasRef.current && !cancelled) {
      void QRCode.toCanvas(fullCanvasRef.current, payload, { width: 300, margin: 2 });
      closeBtnRef.current?.focus();
    }
  }, [fullScreen, payload, cancelled]);

  return (
    <div className="max-w-md mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          My QR Pass
        </h1>
        <p className="mt-1 text-sm text-slate-600">Show this at the Secretariat desk to check in.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-4">
        {cancelled ? (
          <div className="py-10 space-y-2">
            <XCircle className="w-10 h-10 text-red-600 mx-auto" aria-hidden="true" />
            <div className="font-semibold text-red-900">Registration cancelled</div>
            <p className="text-sm text-slate-600">
              {currentUser.cancelledAt
                ? `Cancelled on ${formatManilaDateTime(currentUser.cancelledAt)}. `
                : ''}
              This QR pass is no longer valid for check-in.
            </p>
          </div>
        ) : (
          <>
            <canvas ref={canvasRef} className="mx-auto rounded-lg border border-slate-100 bg-white" aria-label="Signed event QR code" />
            <div>
              <div className="font-display text-xl font-bold text-slate-900">{currentUser.fullName}</div>
              <div className="text-sm text-slate-500">{currentUser.email}</div>
            </div>
            {checkIn ? (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm font-medium text-emerald-900">
                Checked in at {formatManilaTime(checkIn.checkedInAt)} ({publicEvent.timezone})
              </div>
            ) : (
              <div className="text-xs text-slate-500">Not checked in yet · Check in unlocks Wi-Fi & Proof of Attendance</div>
            )}

            <button
              type="button"
              onClick={() => setFullScreen(true)}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
              Brighten screen / full-screen QR
            </button>

            <div className="pt-2 border-t border-slate-100 text-left">
              <button
                type="button"
                onClick={() => setShowCode((s) => !s)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 min-h-[36px]"
              >
                {showCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showCode ? 'Hide code' : 'Show code'}
              </button>
              {showCode && (
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="flex-1 truncate rounded bg-slate-100 px-2 py-1.5 font-mono text-[11px] text-slate-700">
                    {payload}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(payload);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2000);
                    }}
                    aria-label="Copy QR payload"
                    className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {fullScreen && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen bright QR pass"
        >
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => setFullScreen(false)}
            aria-label="Close full-screen QR"
            className="absolute top-4 right-4 min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full border border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
          >
            <X className="w-6 h-6" />
          </button>
          <div className="text-center space-y-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{publicEvent.name}</div>
            <canvas ref={fullCanvasRef} className="mx-auto bg-white" aria-label="Full-screen QR code" />
            <div className="font-display text-2xl font-bold text-slate-950">{currentUser.fullName}</div>
            <div className="text-sm text-slate-600">{currentUser.email}</div>
            <p className="text-xs text-slate-500">Turn up your phone brightness if the scanner has trouble reading.</p>
          </div>
        </div>
      )}
    </div>
  );
}

export function ScanView({ currentUser }: { currentUser: Person }) {
  const [manual, setManual] = useState('');
  const [result, setResult] = useState<{ status: string; message: string; ok: boolean } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [camError, setCamError] = useState('');
  const [walkName, setWalkName] = useState('');
  const [walkEmail, setWalkEmail] = useState('');
  const [walkErrors, setWalkErrors] = useState<{ name?: string; email?: string }>({});
  const [confirmWalkInPerson, setConfirmWalkInPerson] = useState<Person | null>(null);
  const [showWalkIn, setShowWalkIn] = useState(true);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerStartedRef = useRef(false);

  const allowed = canScanQr(currentUser);

  const safeStopScanner = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance && scannerStartedRef.current) {
      scannerStartedRef.current = false;
      try {
        await instance.stop();
      } catch {
        // html5-qrcode throws if never started or already paused
      }
    } else {
      scannerStartedRef.current = false;
    }
  };

  useEffect(() => {
    return () => {
      void safeStopScanner();
    };
  }, []);

  if (!allowed) {
    return (
      <div className="max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
        Not allowed. Only Secretariat staff and Overall Heads can scan QR codes.
      </div>
    );
  }

  const processQr = async (code: string) => {
    const res = await scanQrCode(currentUser, code);
    setResult({ ok: res.ok, status: res.status, message: res.message });
    if (res.status === 'checked_in') {
      playCheckInBeep();
    }
    if (res.status === 'not_registered' || res.status === 'invalid') {
      setShowWalkIn(true);
    }
  };

  const toggleCamera = async () => {
    setCamError('');
    if (scanning) {
      await safeStopScanner();
      setScanning(false);
      return;
    }
    try {
      const qr = new Html5Qrcode('qr-reader-region');
      scannerRef.current = qr;
      setScanning(true);
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void processQr(decodedText);
          void safeStopScanner();
          setScanning(false);
        },
        () => {},
      );
      scannerStartedRef.current = true;
    } catch {
      scannerStartedRef.current = false;
      scannerRef.current = null;
      setCamError('Camera unavailable or permission denied in this browser/device. Paste a QR string below or use walk-in registration.');
      setScanning(false);
    }
  };

  const handleWalkIn = (e: React.FormEvent, confirmExistingId?: string) => {
    e.preventDefault();
    setWalkErrors({});
    const res = registerWalkIn(currentUser, walkName, walkEmail, confirmExistingId ? { confirmExistingId } : undefined);
    if (res.status === 'needs_confirm' && res.existingPerson) {
      setConfirmWalkInPerson(res.existingPerson);
      setResult({
        ok: false,
        status: 'needs_confirm',
        message: res.error || `Email already registered to ${res.existingPerson.fullName}. Confirm to check them in.`,
      });
      return;
    }
    setConfirmWalkInPerson(null);
    if (res.ok && res.person) {
      playCheckInBeep();
      setResult({
        ok: true,
        status: 'checked_in',
        message: `Checked in: ${res.person.fullName} (${res.person.email})`,
      });
      setWalkName('');
      setWalkEmail('');
    } else {
      if (res.fieldErrors) setWalkErrors(res.fieldErrors);
      setResult({
        ok: false,
        status: res.status || 'invalid',
        message: res.error || 'Walk-in failed.',
      });
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Scan QR Check-In
        </h1>
        <p className="mt-1 text-sm text-slate-600">First scan checks in · Repeat scans display original check-in time</p>
      </div>

      {result && (
        <div
          role="status"
          className={`rounded-2xl border-2 p-5 text-sm font-medium flex flex-col gap-3 ${
            result.status === 'checked_in'
              ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
              : result.status === 'already_checked_in' || result.status === 'needs_confirm'
                ? 'border-amber-500 bg-amber-50 text-amber-950'
                : 'border-red-500 bg-red-50 text-red-950'
          }`}
        >
          <div className="flex items-start gap-3">
            {result.ok ? (
              <CheckCircle2 className="w-6 h-6 shrink-0 text-emerald-700" aria-hidden="true" />
            ) : (
              <XCircle className={`w-6 h-6 shrink-0 ${result.status === 'already_checked_in' || result.status === 'needs_confirm' ? 'text-amber-700' : 'text-red-700'}`} aria-hidden="true" />
            )}
            <div className="flex-1">
              <div className="text-xs font-bold uppercase tracking-wide opacity-80">
                {result.status === 'checked_in'
                  ? 'Checked in'
                  : result.status === 'already_checked_in'
                    ? 'Already checked in'
                    : result.status === 'needs_confirm'
                      ? 'Confirm existing registration'
                      : 'Check-in refused'}
              </div>
              <div className="mt-0.5 text-base font-semibold">{result.message}</div>
            </div>
          </div>
          {result.status === 'needs_confirm' && confirmWalkInPerson && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={(e) => handleWalkIn(e, confirmWalkInPerson.id)}
                className="min-h-[44px] rounded-xl bg-amber-700 px-4 text-sm font-semibold text-white hover:bg-amber-800"
              >
                Check in {confirmWalkInPerson.fullName}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmWalkInPerson(null);
                  setResult(null);
                }}
                className="min-h-[44px] rounded-xl border border-amber-400 bg-white px-4 text-sm font-medium text-amber-900 hover:bg-amber-100"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div id="qr-reader-region" className={scanning ? 'rounded-xl overflow-hidden bg-slate-900 min-h-[240px]' : 'hidden'} />
        {!scanning && (
          <p className="text-xs text-slate-500">
            Your browser will ask for camera access to scan attendee QR passes.
          </p>
        )}
        <button
          type="button"
          onClick={() => void toggleCamera()}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-medium text-white hover:bg-blue-800"
        >
          <Camera className="w-4 h-4" aria-hidden="true" />
          {scanning ? 'Stop camera' : 'Start camera scanner'}
        </button>
        {camError && <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{camError}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) void processQr(manual);
          }}
          className="pt-3 border-t border-slate-100 space-y-2"
        >
          <label htmlFor="manual-qr" className="block text-xs font-medium text-slate-700">
            Verify QR string manually
          </label>
          <div className="flex gap-2">
            <input
              id="manual-qr"
              type="text"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="EVB1.u-p-10.cdw-2027.…"
              className="flex-1 min-h-[44px] rounded-lg border border-slate-300 px-3 font-mono text-xs"
            />
            <button type="submit" className="min-h-[44px] rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800">
              Verify
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900">Walk-in registration</h2>
          <button
            type="button"
            onClick={() => setShowWalkIn(!showWalkIn)}
            className="text-xs font-medium text-blue-700 hover:underline min-h-[36px]"
          >
            {showWalkIn ? 'Hide' : 'Open form'}
          </button>
        </div>
        {showWalkIn && (
          <form onSubmit={(e) => handleWalkIn(e)} noValidate className="space-y-3">
            <div>
              <label htmlFor="walk-name" className="sr-only">Full name</label>
              <input
                id="walk-name"
                type="text"
                value={walkName}
                onChange={(e) => {
                  setWalkName(e.target.value);
                  if (walkErrors.name) setWalkErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="Full name"
                className={`w-full min-h-[44px] rounded-lg border px-3 text-sm ${walkErrors.name ? 'border-red-500 ring-1 ring-red-200' : 'border-slate-300'}`}
              />
              {walkErrors.name && <p className="mt-1 text-xs text-red-700">{walkErrors.name}</p>}
            </div>
            <div>
              <label htmlFor="walk-email" className="sr-only">Email address</label>
              <input
                id="walk-email"
                type="email"
                value={walkEmail}
                onChange={(e) => {
                  setWalkEmail(e.target.value);
                  if (walkErrors.email) setWalkErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="Email address"
                className={`w-full min-h-[44px] rounded-lg border px-3 text-sm ${walkErrors.email ? 'border-red-500 ring-1 ring-red-200' : 'border-slate-300'}`}
              />
              {walkErrors.email && <p className="mt-1 text-xs text-red-700">{walkErrors.email}</p>}
            </div>
            <button type="submit" className="min-h-[44px] w-full rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800">
              Register & check in walk-in
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function AttendeesView({ currentUser }: { currentUser: Person }) {
  const stats = getAttendanceStats();
  const listRes = getAttendeesList(currentUser);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'checked_in' | 'pending' | 'cancelled'>('all');
  const [msg, setMsg] = useState('');
  const [csvText, setCsvText] = useState('full_name,email\nAlex Rivera,alex.rivera@example.edu\nAna Bautista,ana.bautista@example.edu\nbad-row-no-email');
  const [summary, setSummary] = useState<{ created: number; duplicates: number; invalidRows: string[] } | null>(null);
  const [showNamedExport, setShowNamedExport] = useState(false);
  const [exportReason, setExportReason] = useState('');
  const isOh = currentUser.role === 'overall_head';
  const canRestore = isOh || (currentUser.role === 'head' && currentUser.committee === 'SEC');

  const participants = listRes.rows.filter((p) => {
    if (statusFilter === 'cancelled' && p.registrationStatus !== 'cancelled') return false;
    if (statusFilter === 'checked_in' && (p.registrationStatus === 'cancelled' || !p.checkedIn)) return false;
    if (statusFilter === 'pending' && (p.registrationStatus === 'cancelled' || p.checkedIn)) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return p.fullName.toLowerCase().includes(q);
  });

  const handleImport = (e: React.FormEvent) => {
    e.preventDefault();
    const res = importParticipantsCsv(currentUser, csvText);
    if (res.ok) setSummary({ created: res.created, duplicates: res.duplicates, invalidRows: res.invalidRows });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Attendees
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {stats.checkedIn} / {stats.registered} checked in ({stats.rate}%) · {stats.cancelled} cancelled · Names & status only (no emails/IDs shown)
          </p>
        </div>
        {isOh && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const res = exportAttendeesCsv(currentUser, { includeNames: false });
                if (res.ok && res.csv) {
                  downloadTextFile('attendees-anonymized.csv', res.csv);
                  setMsg('Exported anonymized attendee CSV (audited).');
                }
              }}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Export anonymized CSV
            </button>
            <button
              type="button"
              onClick={() => setShowNamedExport((v) => !v)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 text-sm font-medium text-amber-900 hover:bg-amber-100"
            >
              Export with names…
            </button>
          </div>
        )}
      </div>

      {isOh && showNamedExport && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
          <p className="text-xs font-semibold text-amber-900">
            Named exports are audited under RA 10173. Enter a legitimate purpose to proceed:
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={exportReason}
              onChange={(e) => setExportReason(e.target.value)}
              placeholder="e.g. Official school attendance filing"
              className="flex-1 min-w-[200px] min-h-[40px] rounded-lg border border-amber-300 bg-white px-3 text-sm"
            />
            <button
              type="button"
              onClick={() => {
                const res = exportAttendeesCsv(currentUser, { includeNames: true, reason: exportReason });
                if (!res.ok) {
                  setMsg(res.error || 'Reason required.');
                  return;
                }
                if (res.csv) downloadTextFile('attendees-named.csv', res.csv);
                setExportReason('');
                setShowNamedExport(false);
                setMsg('Exported named attendee CSV (reason audited).');
              }}
              className="min-h-[40px] rounded-lg bg-amber-700 px-4 text-sm font-medium text-white hover:bg-amber-800"
            >
              Download named CSV
            </button>
          </div>
        </div>
      )}

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {msg}
        </div>
      )}

      <form onSubmit={handleImport} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">Import participants (CSV)</h2>
        <p className="text-xs text-slate-500">Format: <span className="font-mono">full_name,email</span></p>
        <textarea
          aria-label="CSV participant rows"
          rows={4}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"
        />
        <button type="submit" className="min-h-[44px] rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800">
          Import CSV
        </button>
        {summary && (
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
            <div>
              <strong>Created:</strong> {summary.created} · <strong>Duplicates:</strong> {summary.duplicates} · <strong>Invalid rows:</strong> {summary.invalidRows.length}
            </div>
            {summary.invalidRows.map((r, i) => (
              <div key={i} className="text-red-700">{r}</div>
            ))}
          </div>
        )}
      </form>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search attendee name…"
            className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm"
          />
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {([
            ['all', 'All'],
            ['checked_in', 'Checked in'],
            ['pending', 'Pending'],
            ['cancelled', 'Cancelled'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`min-h-[36px] px-3 rounded-md text-xs font-medium whitespace-nowrap ${
                statusFilter === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        {participants.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No attendees match your filters.</div>
        ) : (
          participants.map((p) => (
            <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 truncate">{p.fullName}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-xs whitespace-nowrap tabular-nums">
                  {p.registrationStatus === 'cancelled' ? (
                    <span className="text-red-700 font-medium">Cancelled</span>
                  ) : p.checkedIn && p.checkedInAt ? (
                    <span className="text-emerald-700 font-medium">In · {formatManilaTime(p.checkedInAt)}</span>
                  ) : (
                    <span className="text-slate-400">Pending</span>
                  )}
                </div>
                {p.registrationStatus === 'cancelled' && canRestore && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = uncancelRegistration(currentUser, p.id);
                      setMsg(res.ok ? `Restored registration for ${p.fullName}.` : res.error || 'Could not restore.');
                    }}
                    className="min-h-[34px] inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Restore
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function GuestsView({ currentUser }: { currentUser: Person }) {
  const [typeFilter, setTypeFilter] = useState<'all' | GuestType>('all');
  const [briefingGuest, setBriefingGuest] = useState<Guest | null>(null);
  const [adding, setAdding] = useState(false);
  const [gName, setGName] = useState('');
  const [gOrg, setGOrg] = useState('');
  const [gType, setGType] = useState<GuestType>('speaker');
  const [gCall, setGCall] = useState('10:00');
  const [gEmail, setGEmail] = useState('');
  const [gTech, setGTech] = useState('');
  const [etaMap, setEtaMap] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  const event = getEventPublicInfo();
  const extOfficers = getExtOfficers(currentUser);
  const filtered = getGuests(currentUser).filter((g) => typeFilter === 'all' || g.type === typeFilter);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const res = upsertGuest(currentUser, {
      name: gName,
      organization: gOrg,
      type: gType,
      email: gEmail || 'guest@example.org',
      phone: '',
      assignedOfficerId: extOfficers[0]?.id || currentUser.id,
      status: 'expected',
      callTime: gCall,
      techNeeds: gTech || 'TBD',
      presentationSubmitted: false,
      notes: '',
    });
    if (res.ok) {
      setAdding(false);
      setGName('');
      setGOrg('');
      setGTech('');
      setMsg('Guest added.');
    }
  };

  const buildBriefingText = (g: Guest) => {
    const seg = event.segments.find((s) => s.id === g.segmentId);
    const officer = extOfficers.find((p) => p.id === g.assignedOfficerId);
    return [
      `Guest Briefing — ${event.name}`,
      `Guest: ${g.name} (${g.organization}, ${g.type})`,
      `Date: ${event.date} (Asia/Manila)`,
      `Call Time: ${g.callTime}`,
      seg ? `Session: ${seg.startTime}–${seg.endTime} · ${seg.title} (${seg.room})` : 'Session: Courtyard / Main Campus',
      `Tech Needs: ${g.techNeeds}`,
      `Point Person: ${officer?.fullName || 'Externals Team'} (ext@example.edu)`,
      `Venue: ${event.venueName}, ${event.venueAddress}`,
    ].join('\n');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Guests (Guest Relations)
          </h1>
          <p className="mt-1 text-sm text-slate-600">External guests never log in — EXT manages arrivals and briefings here.</p>
        </div>
        <button
          type="button"
          onClick={() => setAdding(!adding)}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add guest
        </button>
      </div>

      {msg && <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">{msg}</div>}

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(['all', 'speaker', 'partner', 'sponsor', 'concessionaire'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium capitalize whitespace-nowrap shrink-0 ${
              typeFilter === t ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {adding && (
        <form onSubmit={handleAdd} className="rounded-2xl border border-slate-200 bg-white p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input required placeholder="Guest name" value={gName} onChange={(e) => setGName(e.target.value)} className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm" />
          <input required placeholder="Organization" value={gOrg} onChange={(e) => setGOrg(e.target.value)} className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm" />
          <select value={gType} onChange={(e) => setGType(e.target.value as GuestType)} className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm bg-white">
            <option value="speaker">Speaker</option>
            <option value="partner">Partner</option>
            <option value="sponsor">Sponsor</option>
            <option value="concessionaire">Concessionaire</option>
          </select>
          <input type="time" value={gCall} onChange={(e) => setGCall(e.target.value)} className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm" />
          <input placeholder="Email" value={gEmail} onChange={(e) => setGEmail(e.target.value)} className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm" />
          <input placeholder="Tech needs" value={gTech} onChange={(e) => setGTech(e.target.value)} className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm" />
          <button type="submit" className="sm:col-span-2 min-h-[44px] rounded-lg bg-slate-900 text-sm font-medium text-white">Save guest</button>
        </form>
      )}

      <div className="space-y-3">
        {filtered.map((g) => {
          const officer = extOfficers.find((p) => p.id === g.assignedOfficerId);
          return (
            <div key={g.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">{g.name}</div>
                  <div className="text-xs text-slate-500">
                    {g.organization} · {g.type} · Call {g.callTime} · Officer: {officer?.fullName || 'Unassigned'}
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-800 uppercase">{g.status.replace('_', ' ')}</span>
              </div>
              <div className="text-xs text-slate-600">
                Tech: {g.techNeeds} {g.eta ? `· ETA ${g.eta}` : ''}
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  onClick={() => {
                    updateGuestStatus(currentUser, g.id, 'arrived');
                    setMsg(`Marked ${g.name} arrived. Assigned officer${g.type === 'speaker' ? ' and PRG' : ''} notified.`);
                  }}
                  className="min-h-[40px] rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800"
                >
                  Arrived
                </button>
                <div className="flex gap-1 items-center">
                  <input
                    type="time"
                    aria-label={`ETA for ${g.name}`}
                    value={etaMap[g.id] ?? ''}
                    onChange={(e) => setEtaMap({ ...etaMap, [g.id]: e.target.value })}
                    className="min-h-[40px] rounded-lg border border-slate-300 px-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      updateGuestStatus(currentUser, g.id, 'late', etaMap[g.id] || undefined);
                      setMsg(`Marked ${g.name} late. P2 incident routed to EXT + PRG.`);
                    }}
                    className="min-h-[40px] rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-medium text-amber-900"
                  >
                    Late (P2)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateGuestStatus(currentUser, g.id, 'pres_received' as GuestStatus);
                    setMsg(`Updated ${g.name} status.`);
                  }}
                  className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-medium hover:bg-slate-50"
                >
                  Deck received
                </button>
                <button
                  type="button"
                  onClick={() => {
                    requestGuestGatePass(currentUser, g.id);
                    setMsg(`Gate pass request sent to LOG for ${g.name}.`);
                  }}
                  className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-medium hover:bg-slate-50"
                >
                  Gate pass
                </button>
                <button
                  type="button"
                  onClick={() => setBriefingGuest(g)}
                  className="min-h-[40px] rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-blue-800 hover:bg-blue-100"
                >
                  Briefing
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {briefingGuest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Guest briefing">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 shadow-xl border border-slate-200">
            <h2 className="font-display text-lg font-bold text-slate-900">Guest Briefing</h2>
            <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-800 font-mono">
              {buildBriefingText(briefingGuest)}
            </pre>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(buildBriefingText(briefingGuest));
                  setMsg('Briefing copied to clipboard.');
                }}
                className="min-h-[44px] flex-1 rounded-lg bg-blue-700 text-sm font-medium text-white hover:bg-blue-800"
              >
                Copy briefing
              </button>
              <button
                type="button"
                onClick={() => setBriefingGuest(null)}
                className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-sm font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
