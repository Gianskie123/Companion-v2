import { useState } from 'react';
import { AlertTriangle, ArrowRight, Mail, ShieldCheck, X } from 'lucide-react';
import { redeemInvite, requestLoginCode, verifyLoginCode } from '../lib/dataAccess';
import { PROTOTYPE_DISCLAIMER } from '../lib/privacy';
import { formatManilaTime } from '../lib/rules';
import type { EventInfo } from '../lib/types';

interface LoginViewProps {
  event: EventInfo;
  onSuccess: () => void;
}

export function LoginView({ event, onSuccess }: LoginViewProps) {
  const [mode, setMode] = useState<'signin' | 'invite'>('signin');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [error, setError] = useState('');
  const [notRegistered, setNotRegistered] = useState(false);
  const [demoInbox, setDemoInbox] = useState<{ email: string; code: string; expiresAt: string } | null>(null);

  // Invite form
  const [inviteToken, setInviteToken] = useState('');
  const [fullName, setFullName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');

  const secContact = event.contacts.find((c) => c.committee === 'SEC');

  const handleRequestCode = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotRegistered(false);
    const res = requestLoginCode(email);
    if (!res.ok) {
      setError(res.error || 'Could not send login code.');
      if (res.notRegistered) setNotRegistered(true);
      return;
    }
    setDemoInbox({ email: email.trim().toLowerCase(), code: res.code!, expiresAt: res.expiresAt! });
    setStep('code');
  };

  const handleVerifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = verifyLoginCode(email, code);
    if (!res.ok) {
      setError(res.error || 'Incorrect code.');
      return;
    }
    onSuccess();
  };

  const handleRedeemInvite = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = redeemInvite(inviteToken, fullName, inviteEmail);
    if (!res.ok) {
      setError(res.error || 'Could not redeem invite.');
      return;
    }
    onSuccess();
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto">
        <div className="mb-8">
          <div className="flex items-center gap-2.5 text-blue-700 font-display text-2xl font-bold tracking-tight">
            <img src="/icon.svg" alt="" className="w-9 h-9 rounded-xl" />
            Companion
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900">
            {event.name}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {event.venueName} · {event.date} (Asia/Manila)
          </p>
        </div>

        <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{PROTOTYPE_DISCLAIMER}</span>
        </div>

        {demoInbox && (
          <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950" role="status">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <Mail className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                Demo inbox (simulated email)
              </div>
              <button
                type="button"
                aria-label="Dismiss demo inbox"
                onClick={() => setDemoInbox(null)}
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-md text-blue-700 hover:bg-blue-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-blue-900">
              Code for <span className="font-mono">{demoInbox.email}</span>:
            </p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="font-mono text-2xl font-semibold tracking-widest text-blue-900 tabular-nums">
                {demoInbox.code}
              </span>
              <span className="text-xs text-blue-800">
                Expires {formatManilaTime(demoInbox.expiresAt)}
              </span>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 mb-6" role="tablist" aria-label="Sign in mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => { setMode('signin'); setError(''); }}
              className={`min-h-[40px] rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'signin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Email sign-in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'invite'}
              onClick={() => { setMode('invite'); setError(''); }}
              className={`min-h-[40px] rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'invite' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Redeem invite
            </button>
          </div>

          {mode === 'signin' ? (
            step === 'email' ? (
              <form onSubmit={handleRequestCode} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Registered email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ana.bautista@example.edu"
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                  />
                </div>
                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                    <p>{error}</p>
                    {notRegistered && secContact && (
                      <p className="mt-1 text-xs text-red-700">
                        Secretariat: {secContact.leadName} · {secContact.email} · {secContact.location}
                      </p>
                    )}
                  </div>
                )}
                <button
                  type="submit"
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
                >
                  Send 6-digit code
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <p className="text-xs text-slate-500">
                  Demo tip: try <span className="font-mono">ana.bautista@example.edu</span>,{' '}
                  <span className="font-mono">paolo.sec@example.edu</span>, or{' '}
                  <span className="font-mono">andrea.oh@example.edu</span>.
                </p>
              </form>
            ) : (
              <form onSubmit={handleVerifyCode} className="space-y-4">
                <p className="text-sm text-slate-600">
                  Enter the 6-digit code sent to <strong className="text-slate-900">{email}</strong>.
                </p>
                <div>
                  <label htmlFor="login-code" className="block text-sm font-medium text-slate-800 mb-1.5">
                    6-digit code
                  </label>
                  <input
                    id="login-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full min-h-[48px] rounded-lg border border-slate-300 bg-white px-3.5 text-center font-mono text-xl tracking-[0.35em] text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                  />
                </div>
                {error && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
                >
                  Sign in
                </button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => { setStep('email'); setCode(''); setError(''); }}
                    className="min-h-[36px] text-slate-600 hover:text-slate-900 underline"
                  >
                    Use a different email
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestCode}
                    className="min-h-[36px] text-blue-700 hover:text-blue-900 font-medium"
                  >
                    Request new code
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handleRedeemInvite} className="space-y-4">
              <div>
                <label htmlFor="invite-token" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Invite code
                </label>
                <input
                  id="invite-token"
                  type="text"
                  required
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="JOIN-LOG-2027"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm uppercase text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="invite-name" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Full name
                </label>
                <input
                  id="invite-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Juan Dela Cruz"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="invite-email" className="block text-sm font-medium text-slate-800 mb-1.5">
                  School email
                </label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="juan@example.edu"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Redeem invite & join
              </button>
              <p className="text-xs text-slate-500">
                Invites expire after 72 hours and never lower an existing account’s rank.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
