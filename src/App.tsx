import { useEffect, useRef, useState } from 'react';
import { AlertOctagon, Bell, ChevronRight, Lock, Menu, X } from 'lucide-react';
import {
  getCapabilitiesForPerson,
  getPrimaryTabsForPerson,
  NAV_GROUPS,
  type NavGroup,
} from './lib/capabilities';
import {
  getMyNotifications,
  getSessionSnapshot,
  getUnreadNotificationsCount,
  hasValidConsent,
  runEscalationTick,
  subscribe,
  switchDemoUser,
} from './lib/dataAccess';
import { ROLE_LABEL, type ScreenId } from './lib/types';
import { AppIcon } from './components/Icon';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAInstall';
import { LoginView } from './components/LoginView';
import { DemoSwitcher } from './components/DemoSwitcher';
import { SosModal } from './components/SosModal';
import { ChatView } from './components/ChatView';
import { HelpView, InfoView, NotificationsView, ScheduleView } from './components/InfoViews';
import {
  ApprovalsView,
  DashboardView,
  LostFoundView,
  ReportView,
  RequestView,
  TicketsView,
} from './components/TicketViews';
import { AttendeesView, GuestsView, MyQrView, ScanView } from './components/AttendanceGuestViews';
import { AssetsView, BlastsView, EventReportView, FinanceView } from './components/OpsViews';
import {
  AuditLogView,
  DocumentsView,
  EventSetupView,
  MembersView,
  ProfileView,
  VerifyDocView,
} from './components/AdminDocViews';
import {
  DataIncidentView,
  PrivacyCenterView,
  PrivacyConsentGate,
  PrivacySelfTestView,
} from './components/PrivacyViews';
import { EmailOutboxView, EventUpdatesView } from './components/EventUpdatesViews';

const TOUR_STEPS: Array<{
  userId: string;
  screen: ScreenId;
  title: string;
  description: string;
}> = [
  {
    userId: 'u-p-1',
    screen: 'report',
    title: 'Step 1 of 4 — Participant reports an issue',
    description: 'Viewing as Ana (checked-in participant). Plain titles only — no committee codes or priority jargon.',
  },
  {
    userId: 'u-off-sec-1',
    screen: 'tickets',
    title: 'Step 2 of 4 — Officer claims a ticket',
    description: 'Viewing as Paolo (Secretariat officer). Claim, complete, escalate, or hand over to a peer.',
  },
  {
    userId: 'u-head-sec',
    screen: 'approvals',
    title: 'Step 3 of 4 — Head decides approvals',
    description: 'Viewing as Bianca (Secretariat Head). See Old → New diffs and verified check-in badges before approving.',
  },
  {
    userId: 'u-oh-1',
    screen: 'dashboard',
    title: 'Step 4 of 4 — Overall Head monitors live',
    description: 'Viewing as Andrea (Overall Head). Safety reports stay private here with 2-step acknowledgement.',
  },
];

function navLabel(label: string, screen: ScreenId): string {
  if (screen === 'notifications') return 'Notifications';
  if (screen === 'request') return 'Requests';
  if (screen === 'attendees') return 'Attendees & CSV';
  if (screen === 'blasts') return 'Announcements';
  return label
    .replace(' (Guest Relations)', '')
    .replace(' (No Names)', '')
    .replace(' (What Can I Do?)', '');
}

export default function App() {
  const [session, setSession] = useState(() => getSessionSnapshot());
  const [activeScreen, setActiveScreen] = useState<ScreenId>('chat');
  const [reportPrefill, setReportPrefill] = useState<{ problemId?: string; description?: string } | undefined>();
  const [initialVerifyRef, setInitialVerifyRef] = useState<string | undefined>();
  const [directTicketId, setDirectTicketId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const t = params.get('ticket');
    if (t) return t;
    const m = /^\/tickets\/([^/]+)$/.exec(window.location.pathname);
    return m ? m[1] : null;
  });
  const [moreOpen, setMoreOpen] = useState(false);
  const [sosModal, setSosModal] = useState<{ open: boolean; kind?: 'medical' | 'safety' | 'urgent' }>({ open: false });
  const [toast, setToast] = useState<{ title: string; body: string; urgent?: boolean } | null>(null);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const seenNotifIds = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsub = subscribe(() => setSession(getSessionSnapshot()));
    return unsub;
  }, []);

  // Escalation timer loop tied to demo clock speed
  useEffect(() => {
    const timer = window.setInterval(() => {
      runEscalationTick();
    }, 2000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const currentUser = session.user;

  // Toast on newly arriving notifications — show ONLY latest; auto-dismiss non-urgent after 4s
  useEffect(() => {
    if (!currentUser) return;
    const mine = getMyNotifications(currentUser);
    if (seenNotifIds.current.size === 0) {
      mine.forEach((n) => seenNotifIds.current.add(n.id));
      return;
    }
    const fresh = mine.find((n) => !n.read && !seenNotifIds.current.has(n.id));
    mine.forEach((n) => seenNotifIds.current.add(n.id));
    if (fresh) {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToast({ title: fresh.title, body: fresh.body, urgent: fresh.urgent });
      // Fire browser push notification ONLY when permission is already granted
      if (
        fresh.eventUpdateId &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(fresh.title, { body: fresh.body });
        } catch {
          // Ignore environments blocking Notification constructor
        }
      }
      if (!fresh.urgent) {
        toastTimerRef.current = window.setTimeout(() => {
          setToast(null);
          toastTimerRef.current = null;
        }, 4000);
      }
    }
  }, [session, currentUser]);

  // If URL requested a direct ticket, navigate to ticket view
  useEffect(() => {
    if (directTicketId && currentUser) {
      setActiveScreen(currentUser.role === 'participant' ? 'my_tickets' : 'tickets');
    }
  }, [directTicketId, currentUser]);

  if (!currentUser) {
    return (
      <>
        <LoginView
          event={session.event}
          onSuccess={() => {
            seenNotifIds.current.clear();
            setActiveScreen('chat');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  // First sign-in blocking Privacy Notice & Consent Gate (RA 10173 Section B.6)
  if (!hasValidConsent(currentUser)) {
    return (
      <>
        <PrivacyConsentGate
          user={currentUser}
          onAccepted={() => setSession(getSessionSnapshot())}
        />
        <OfflineIndicator />
      </>
    );
  }

  const allCaps = getCapabilitiesForPerson(currentUser);
  const primaryTabs = getPrimaryTabsForPerson(currentUser);
  const unreadCount = getUnreadNotificationsCount(currentUser);

  // Group capabilities under Me / Event / My committee / Admin, hiding empty groups
  const groupedCaps = NAV_GROUPS.map((group: NavGroup) => ({
    group,
    items: allCaps.filter((c) => c.navGroup === group),
  })).filter((g) => g.items.length > 0);

  const navigate = (
    screen: ScreenId,
    prefill?: { problemId?: string; description?: string; openExcuse?: boolean; ticketId?: string },
  ) => {
    if (prefill?.problemId || prefill?.description) {
      setReportPrefill({ problemId: prefill.problemId, description: prefill.description });
    }
    if (prefill?.ticketId) {
      setDirectTicketId(prefill.ticketId);
    } else {
      setDirectTicketId(null);
    }
    if (screen !== 'verify') {
      setInitialVerifyRef(undefined);
    }
    setActiveScreen(screen);
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
  };

  const openTicketById = (ticketId: string) => {
    const targetScreen: ScreenId = currentUser.role === 'participant' ? 'my_tickets' : 'tickets';
    navigate(targetScreen, { ticketId });
  };

  const openVerifyRef = (ref: string) => {
    setInitialVerifyRef(ref);
    setActiveScreen('verify');
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
  };

  const goToTourStep = (stepIdx: number) => {
    const step = TOUR_STEPS[stepIdx];
    if (!step) {
      setTourStep(null);
      return;
    }
    seenNotifIds.current.clear();
    switchDemoUser(step.userId);
    setDirectTicketId(null);
    setActiveScreen(step.screen);
    setTourStep(stepIdx);
    window.scrollTo({ top: 0 });
  };

  // Fallback if switched role doesn't have access to current screen
  const allowedScreens = new Set<ScreenId>([...allCaps.map((c) => c.screen), 'privacy']);
  const currentScreen: ScreenId = allowedScreens.has(activeScreen) ? activeScreen : 'chat';

  const renderScreen = () => {
    switch (currentScreen) {
      case 'chat':
        return (
          <ChatView
            currentUser={currentUser}
            onNavigate={navigate}
            onOpenSos={(kind) => setSosModal({ open: true, kind })}
          />
        );
      case 'schedule':
        return <ScheduleView currentUser={currentUser} />;
      case 'info':
        return <InfoView currentUser={currentUser} onNavigate={navigate} />;
      case 'notifications':
        return <NotificationsView currentUser={currentUser} onNavigate={navigate} />;
      case 'help':
        return <HelpView currentUser={currentUser} onNavigate={navigate} />;
      case 'privacy':
        return <PrivacyCenterView onNavigate={(s) => navigate(s)} />;
      case 'data_incident':
        return (
          <DataIncidentView
            user={currentUser}
            onNavigate={(s, id) => navigate(s, id ? { ticketId: id } : undefined)}
            onToast={(m) => setToast({ title: 'Data incident', body: m, urgent: true })}
          />
        );
      case 'privacy_selftest':
        return <PrivacySelfTestView user={currentUser} />;
      case 'qr':
        return <MyQrView currentUser={currentUser} />;
      case 'report':
        return (
          <ReportView
            currentUser={currentUser}
            prefill={reportPrefill}
            onCreated={() => {
              setReportPrefill(undefined);
            }}
            onOpenTicket={openTicketById}
          />
        );
      case 'lostfound':
        return <LostFoundView currentUser={currentUser} />;
      case 'my_tickets':
        return (
          <TicketsView
            currentUser={currentUser}
            mode="mine"
            directTicketId={directTicketId}
            onClearDirectTicket={() => setDirectTicketId(null)}
          />
        );
      case 'tickets':
        return (
          <TicketsView
            currentUser={currentUser}
            mode="board"
            directTicketId={directTicketId}
            onClearDirectTicket={() => setDirectTicketId(null)}
          />
        );
      case 'request':
        return <RequestView currentUser={currentUser} onCreated={() => {}} />;
      case 'approvals':
        return <ApprovalsView currentUser={currentUser} />;
      case 'dashboard':
        return <DashboardView currentUser={currentUser} onNavigate={navigate} />;
      case 'scan':
        return <ScanView currentUser={currentUser} />;
      case 'attendees':
        return <AttendeesView currentUser={currentUser} />;
      case 'guests':
        return <GuestsView currentUser={currentUser} />;
      case 'blasts':
        return <BlastsView currentUser={currentUser} />;
      case 'assets':
        return <AssetsView />;
      case 'finance':
        return <FinanceView currentUser={currentUser} />;
      case 'event_report':
        return <EventReportView currentUser={currentUser} />;
      case 'documents':
        return (
          <DocumentsView
            currentUser={currentUser}
            onOpenTicket={openTicketById}
            onNavigateToVerify={allowedScreens.has('verify') ? openVerifyRef : undefined}
          />
        );
      case 'verify':
        return <VerifyDocView initialRef={initialVerifyRef} />;
      case 'members':
        return <MembersView currentUser={currentUser} />;
      case 'event_setup':
        return <EventSetupView currentUser={currentUser} />;
      case 'event_updates':
        return <EventUpdatesView currentUser={currentUser} />;
      case 'email_outbox':
        return <EmailOutboxView currentUser={currentUser} />;
      case 'audit_log':
        return <AuditLogView currentUser={currentUser} />;
      case 'profile':
        return (
          <ProfileView
            currentUser={currentUser}
            onLoggedOut={() => {
              seenNotifIds.current.clear();
              setTourStep(null);
              setActiveScreen('chat');
            }}
            onStartTour={() => goToTourStep(0)}
            onNavigate={(s) => navigate(s)}
          />
        );
      default:
        return (
          <ChatView
            currentUser={currentUser}
            onNavigate={navigate}
            onOpenSos={(kind) => setSosModal({ open: true, kind })}
          />
        );
    }
  };

  const handleSwitched = () => {
    seenNotifIds.current.clear();
    setDirectTicketId(null);
    setTourStep(null);
    setActiveScreen('chat');
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 flex">
      {/* Desktop Left Sidebar (>=1024px) grouped by Me / Event / My committee / Admin */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('chat')}
            className="flex items-center gap-2 font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            <img src="/icon.svg" alt="" className="w-7 h-7 rounded-lg" />
            Companion
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4" aria-label="Primary navigation">
          {groupedCaps.map(({ group, items }) => (
            <div key={group} className="space-y-0.5">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group}
              </div>
              {items.map((cap) => {
                const active = currentScreen === cap.screen;
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => navigate(cap.screen)}
                    className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-lg px-3 text-sm font-medium transition-colors text-left ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <AppIcon name={cap.icon} className="w-4 h-4 shrink-0" />
                      <span className="truncate">{navLabel(cap.label, cap.screen)}</span>
                    </span>
                    {cap.screen === 'notifications' && unreadCount > 0 && (
                      <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">{unreadCount}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <button
            type="button"
            onClick={() => setSosModal({ open: true })}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 transition-colors"
          >
            <AlertOctagon className="w-4 h-4" aria-hidden="true" />
            SOS Emergency
          </button>
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="flex-1 min-w-0 text-left py-1 rounded-lg hover:bg-slate-50"
            >
              <div className="text-sm font-semibold text-slate-900 truncate">{currentUser.fullName}</div>
              <div className="text-xs text-slate-500 truncate">
                {ROLE_LABEL[currentUser.role]}
                {currentUser.committee ? ` · ${currentUser.committee}` : ''}
              </div>
            </button>
            <button
              type="button"
              onClick={() => navigate('privacy')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline shrink-0"
            >
              <Lock className="w-3 h-3" aria-hidden="true" />
              Privacy
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Top Header Bar (>=1024px) holding inline Demo Switcher + Bell */}
        <header className="hidden lg:flex sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-8 items-center justify-between gap-4">
          <div className="text-sm font-medium text-slate-600 truncate">
            {session.event.name} · <span className="font-mono text-xs text-slate-500">{session.event.date}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <DemoSwitcher currentUser={currentUser} onSwitched={handleSwitched} />
            <button
              type="button"
              aria-label={`Notifications, ${unreadCount} unread`}
              onClick={() => navigate('notifications')}
              className="relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-blue-700 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Mobile & Tablet Sticky Header (<1024px) with inline Demo Switcher */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {/* Tablet menu button (768px-1023px) replaces bottom bar */}
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Open navigation menu"
              className="hidden md:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('chat')}
              className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap min-h-[44px]"
            >
              <img src="/icon.svg" alt="" className="w-7 h-7 rounded-lg shrink-0" />
              <span className="text-base sm:text-lg">Companion</span>
            </button>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <DemoSwitcher currentUser={currentUser} compact onSwitched={handleSwitched} />
            <button
              type="button"
              aria-label={`Notifications, ${unreadCount} unread`}
              onClick={() => navigate('notifications')}
              className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-blue-700 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label="Emergency SOS"
              onClick={() => setSosModal({ open: true })}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-bold text-white hover:bg-red-700 whitespace-nowrap"
            >
              <AlertOctagon className="w-4 h-4" aria-hidden="true" />
              SOS
            </button>
          </div>
        </header>

        {/* Guided Demo Tour Banner */}
        {tourStep !== null && TOUR_STEPS[tourStep] && (
          <div className="bg-blue-900 text-white px-4 py-3">
            <div className="max-w-[960px] mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs">
                <div className="font-bold">{TOUR_STEPS[tourStep].title}</div>
                <div className="text-blue-100 mt-0.5">{TOUR_STEPS[tourStep].description}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {tourStep < TOUR_STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToTourStep(tourStep + 1)}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-white px-3 text-xs font-bold text-blue-900 hover:bg-blue-50"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTourStep(null)}
                    className="min-h-[36px] rounded-lg bg-emerald-500 px-3 text-xs font-bold text-white hover:bg-emerald-600"
                  >
                    Finish tour
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTourStep(null)}
                  aria-label="Exit guided tour"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-blue-200 hover:text-white hover:bg-blue-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Screen Container — centered ~960px on desktop, safe top padding */}
        <main className="flex-1 w-full max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 md:pb-12 scroll-mt-16">
          <ErrorBoundary key={`${currentScreen}-${currentUser.id}`}>
            {renderScreen()}
          </ErrorBoundary>
        </main>

        {/* Mobile Bottom Tab Bar — ONLY below 768px (md:hidden) */}
        <nav
          aria-label="Bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
        >
          {primaryTabs.map((cap) => {
            const active = currentScreen === cap.screen;
            return (
              <button
                key={cap.id}
                type="button"
                onClick={() => navigate(cap.screen)}
                className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <AppIcon name={cap.icon} className="w-5 h-5" />
                <span className="truncate max-w-full px-1">{cap.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More screens"
            className="h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-500 hover:text-slate-900"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>
      </div>

      {/* Grouped "More" Drawer Sheet (mobile & tablet) */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center bg-black/40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="All available screens"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div className="w-full md:max-w-lg max-h-[82vh] flex flex-col rounded-t-3xl md:rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <div className="font-display text-lg font-bold text-slate-900">{currentUser.fullName}</div>
                <div className="text-xs text-slate-500">
                  {ROLE_LABEL[currentUser.role]}
                  {currentUser.committee ? ` · ${currentUser.committee}` : ''}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMoreOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-4 space-y-5">
              {groupedCaps.map(({ group, items }) => (
                <div key={group} className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                    {group}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {items.map((cap) => (
                      <button
                        key={cap.id}
                        type="button"
                        onClick={() => navigate(cap.screen)}
                        className={`min-h-[50px] flex items-center gap-2.5 rounded-xl border px-3 text-left text-xs font-medium ${
                          currentScreen === cap.screen
                            ? 'border-blue-300 bg-blue-50 text-blue-900'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <AppIcon name={cap.icon} className="w-4 h-4 shrink-0" />
                        <span className="truncate">{cap.shortLabel}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-xs text-slate-500 px-1">
                <span>Philippine Data Privacy Act (RA 10173)</span>
                <button
                  type="button"
                  onClick={() => navigate('privacy')}
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  Privacy Notice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Single latest Toast Notification — auto-dismiss non-urgent after 4s; urgent stays until dismissed */}
      {toast && (
        <div
          role={toast.urgent ? 'alert' : 'status'}
          className={`fixed top-16 right-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-xl border p-4 shadow-lg flex items-start gap-3 ${
            toast.urgent
              ? 'border-red-300 bg-red-600 text-white'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold">{toast.title}</div>
            <div className={`mt-0.5 text-xs ${toast.urgent ? 'text-red-50' : 'text-slate-600'}`}>
              {toast.body}
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => {
              if (toastTimerRef.current) {
                window.clearTimeout(toastTimerRef.current);
                toastTimerRef.current = null;
              }
              setToast(null);
            }}
            className={`min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg shrink-0 ${
              toast.urgent ? 'text-red-100 hover:bg-red-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Emergency SOS Modal */}
      {sosModal.open && (
        <SosModal
          currentUser={currentUser}
          initialKind={sosModal.kind}
          securityPhone={session.event.securityPhone}
          onClose={() => setSosModal({ open: false })}
          onSubmitted={() => {}}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

