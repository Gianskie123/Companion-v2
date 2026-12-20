/**
 * SINGLE DATA ACCESS LAYER (RA 10173 — Transparency, Legitimate Purpose, Proportionality)
 *
 * Every screen, component, and AI tool MUST read and write data through this module.
 * Screens and AI tools may NOT import `db.ts` directly.
 *
 * PROTOTYPE NOTE:
 * In this browser-only prototype, data still resides in localStorage. In production,
 * every authorization check, field filter, audit entry, and AI redaction in this file
 * MUST be enforced on the backend server against an authenticated session and database.
 */
import * as db from './db';
import {
  PRIVACY_NOTICE_VERSION,
  buildSanitizedAiPayload,
  formatMinimalPersonName,
  hasPiiInText,
} from './privacy';
import { buildCsv, getManilaDateParts } from './rules';
import { canUserSeeEventUpdate } from './eventUpdates';
import {
  ROLE_RANK,
  type AppState,
  type AuditEntry,
  type Broadcast,
  type BroadcastAudience,
  type Budget,
  type ChatMessage,
  type CommitteeCode,
  type DocumentKind,
  type EventInfo,
  type EventUpdate,
  type EventUpdateAudience,
  type EventUpdateChannel,
  type EventUpdateType,
  type EventVersionSnapshot,
  type Guest,
  type GuestStatus,
  type Invite,
  type IssuedDocument,
  type NotificationItem,
  type Person,
  type Priority,
  type Receipt,
  type ScheduleSegment,
  type SimulatedEmail,
  type SimulatedTelegramMessage,
  type Ticket,
} from './types';

export type { RetentionPurgeSummary } from './db';

// Re-export pure clock/subscription/session primitives that expose no cross-user data
export const subscribe = db.subscribe;
export const getCurrentUser = db.getCurrentUser;
export const switchDemoUser = db.switchDemoUser;
export const logoutUser = db.logoutUser;
export const requestLoginCode = db.requestLoginCode;
export const verifyLoginCode = db.verifyLoginCode;
export const resetDemoData = db.resetDemoData;
export const getDemoNowMs = db.getDemoNowMs;
export const getDemoNowIso = db.getDemoNowIso;
export const setDemoClockTime = db.setDemoClockTime;
export const setDemoClockSpeed = db.setDemoClockSpeed;
export const advanceDemoClockMinutes = db.advanceDemoClockMinutes;
export const advanceDemoClockDays = db.advanceDemoClockDays;
export const setAppLanguage = db.setAppLanguage;
export const runEscalationTick = db.runEscalationTick;
export const checkAndRecordAiRateLimit = db.checkAndRecordAiRateLimit;
export const canScanQr = db.canScanQr;
export const canManageGuests = db.canManageGuests;
export const redeemInvite = db.redeemInvite;
export const verifyDocumentReference = db.verifyDocumentReference;
export const submitEventFeedback = db.submitEventFeedback;
export const getMyQrString = db.getMyQrString;
export const issueProofOfAttendance = db.issueProofOfAttendance;
export const issueCertificate = db.issueCertificate;
export const isPersonCheckedIn = db.isPersonCheckedIn;
export const getCheckInForPerson = db.getCheckInForPerson;

// Minimal session snapshot for UI reactivity (never exposes raw other-user PII to unauthorized roles)
export function getSessionSnapshot(): {
  user: Person | null;
  event: EventInfo;
  demoClock: AppState['demoClock'];
  language: 'en' | 'tl';
  lastRetentionPurgeAt?: string;
} {
  const s = db.loadState();
  const user = db.getCurrentUser(s);
  const canSeeWifi = Boolean(user && (user.role !== 'participant' || db.isPersonCheckedIn(user.id, s)));
  const safeCustomFields = (s.event.customFields ?? []).filter((f) => {
    if (f.visibility === 'everyone') return true;
    if (f.visibility === 'checked_in') return canSeeWifi;
    return Boolean(user && user.role !== 'participant');
  });
  // Minimize event object before giving it to UI: omit Wi-Fi password for unchecked-in participants
  const safeEvent: EventInfo = canSeeWifi
    ? { ...s.event, customFields: safeCustomFields }
    : { ...s.event, wifiSsid: '', wifiPassword: '', customFields: safeCustomFields };
  return {
    user,
    event: safeEvent,
    demoClock: s.demoClock,
    language: s.language ?? 'en',
    lastRetentionPurgeAt: s.lastRetentionPurgeAt,
  };
}

// Public event info for non-sensitive views & AI context (NEVER includes Wi-Fi password or staff-only fields)
export function getEventPublicInfo(): EventInfo {
  const s = db.loadState();
  return {
    ...s.event,
    wifiSsid: '',
    wifiPassword: '',
    securityPhone: undefined,
    customFields: (s.event.customFields ?? []).filter((f) => f.visibility === 'everyone'),
  };
}

export function getWifiCredentials(
  actor: Person,
): { ok: boolean; ssid?: string; password?: string; error?: string } {
  const s = db.loadState();
  const checkedIn = db.isPersonCheckedIn(actor.id, s);
  if (actor.role === 'participant' && !checkedIn) {
    return {
      ok: false,
      error: 'Wi-Fi details are shown only to staff and participants who are checked in.',
    };
  }
  return { ok: true, ssid: s.event.wifiSsid, password: s.event.wifiPassword };
}

// --- Demo Switcher (clearly synthetic accounts list for demo switching ONLY) ---
export function getDemoAccountChoices(): Array<Pick<Person, 'id' | 'fullName' | 'role' | 'committee' | 'email'>> {
  const s = db.loadState();
  const preferredIds = [
    'u-p-1', // Ana (checked in)
    'u-p-10', // Jerome (not checked in)
    'u-off-sec-1', // Paolo (SEC Officer)
    'u-head-sec', // Bianca (SEC Head)
    'u-head-log', // Tomas (LOG Head)
    'u-off-ext-1', // Bea (EXT Officer)
    'u-off-pub-1', // Hannah (PUB Officer)
    'u-head-pub', // Sofia (PUB Head)
    'u-head-fin', // Kenji (FIN Head)
    'u-head-pbn', // Mikaela (PBN Head)
    'u-oh-1', // Andrea (Overall Head)
  ];
  return preferredIds
    .map((id) => s.people.find((p) => p.id === id))
    .filter((p): p is Person => Boolean(p))
    .map(({ id, fullName, role, committee, email }) => ({ id, fullName, role, committee, email }));
}

export function getAllKnownNamesForRedaction(): string[] {
  const s = db.loadState();
  return s.people.filter((p) => !p.deidentified).map((p) => p.fullName);
}

export function getOtherPeopleForOutputFilter(actor: Person): Array<Pick<Person, 'id' | 'fullName' | 'email' | 'studentId'>> {
  const s = db.loadState();
  return s.people
    .filter((p) => p.id !== actor.id && !p.deidentified)
    .map(({ id, fullName, email, studentId }) => ({ id, fullName, email, studentId }));
}

export function getPublicContactEmails(): string[] {
  const s = db.loadState();
  const emails = s.event.contacts.map((c) => c.email);
  if (s.event.privacyContactEmail) emails.push(s.event.privacyContactEmail);
  return emails;
}

// --- Tickets (Strict Role, Safety & Excuse-Letter Isolation + Field Minimization) ---
function minimizeTicketForViewer(viewer: Person, ticket: Ticket): Ticket {
  // Own ticket or Overall Head viewing specific record: keep display name (OH detail view logs audit!)
  if (ticket.reporterId === viewer.id || viewer.role === 'overall_head') {
    return ticket;
  }
  // Officers & Committee Heads see reporter FIRST NAME + LAST INITIAL only (never email/studentId)
  const minimalName = formatMinimalPersonName(ticket.reporterName);
  return {
    ...ticket,
    reporterName: minimalName,
    events: ticket.events.map((ev) =>
      ev.actorId === ticket.reporterId ? { ...ev, actorName: minimalName } : ev,
    ),
  };
}

function canViewTicketStrict(viewer: Person, ticket: Ticket): boolean {
  // Safety/harassment reports: Overall Heads ONLY (plus own confirmation for reporter)
  if (ticket.overallHeadOnly || ticket.problemId === 'CORE-SAFETY') {
    return viewer.role === 'overall_head' || ticket.reporterId === viewer.id;
  }
  // Excuse letters: ONLY requester and approving Head / Overall Head (hidden from officers!)
  if (ticket.problemId === 'SEC-EXCUSE') {
    if (ticket.reporterId === viewer.id) return true;
    if (viewer.role === 'overall_head') return true;
    if (viewer.role === 'head' && viewer.committee === 'SEC') return true;
    return false;
  }
  return db.canViewTicket(viewer, ticket);
}

export function getVisibleTickets(viewer: Person): Ticket[] {
  const s = db.loadState();
  return s.tickets
    .filter((t) => canViewTicketStrict(viewer, t))
    .map((t) => minimizeTicketForViewer(viewer, t));
}

export function getMyOwnTickets(viewer: Person): Ticket[] {
  const s = db.loadState();
  return s.tickets.filter((t) => t.reporterId === viewer.id);
}

export function getOpenTicketCountForViewer(viewer: Person): number {
  return getVisibleTickets(viewer).filter(
    (t) => t.status !== 'DONE' && t.status !== 'APPROVED' && t.status !== 'REJECTED',
  ).length;
}

// Viewing a specific ticket detail as Overall Head audits PERSONAL_DATA_VIEWED (RA 10173 Section A.2 & G.28)
export function getTicketDetail(
  viewer: Person,
  ticketId: string,
  opts?: { logViewAudit?: boolean },
): { ok: boolean; ticket?: Ticket; error?: string } {
  const s = db.loadState();
  const ticket = s.tickets.find((t) => t.id === ticketId || t.number.toUpperCase() === ticketId.toUpperCase());
  if (!ticket) return { ok: false, error: 'Ticket not found.' };
  if (!canViewTicketStrict(viewer, ticket)) {
    return { ok: false, error: 'Not allowed. You do not have permission to view this ticket.' };
  }
  if (opts?.logViewAudit !== false && viewer.role === 'overall_head' && ticket.reporterId !== viewer.id) {
    db.logAuditEvent(
      viewer,
      'PERSONAL_DATA_VIEWED',
      `Opened ticket ${ticket.number} details (personal record access logged).`,
    );
  }
  return { ok: true, ticket: minimizeTicketForViewer(viewer, ticket) };
}

export function getReporterContactForOh(
  actor: Person,
  ticketId: string,
): { ok: boolean; fullName?: string; email?: string; studentId?: string; error?: string } {
  if (actor.role !== 'overall_head') {
    return { ok: false, error: 'Only Overall Heads can view full reporter contact details on a specific ticket.' };
  }
  const s = db.loadState();
  const ticket = s.tickets.find((t) => t.id === ticketId);
  if (!ticket) return { ok: false, error: 'Ticket not found.' };
  const person = s.people.find((p) => p.id === ticket.reporterId);
  if (!person) return { ok: false, error: 'Reporter record not available (may be de-identified).' };
  db.logAuditEvent(actor, 'PERSONAL_DATA_VIEWED', `Viewed contact details on ticket ${ticket.number}.`);
  return {
    ok: true,
    fullName: person.fullName,
    email: person.email,
    studentId: person.studentId,
  };
}

export function createTicket(
  actor: Person,
  input: Parameters<typeof db.createTicket>[1],
) {
  return db.createTicket(actor, input);
}

export function claimTicket(actor: Person, ticketId: string) {
  return db.claimTicket(actor, ticketId);
}

export function completeTicket(actor: Person, ticketId: string, note?: string) {
  return db.completeTicket(actor, ticketId, note);
}

export function reopenTicket(actor: Person, ticketId: string, reason: string) {
  const s = db.loadState();
  const t = s.tickets.find((x) => x.id === ticketId);
  if (!t) return { ok: false, error: 'Ticket not found.' };
  if (actor.role === 'participant' && t.reporterId !== actor.id) {
    return { ok: false, error: 'Not allowed. You can only reopen your own ticket.' };
  }
  return db.reopenTicket(actor, ticketId, reason);
}

export function escalateTicketManually(actor: Person, ticketId: string, reason?: string) {
  return db.escalateTicketManually(actor, ticketId, reason);
}

export function reassignTicket(actor: Person, ticketId: string, targetPersonId: string, note?: string) {
  return db.reassignTicket(actor, ticketId, targetPersonId, note);
}

export function matchLostFoundItems(actor: Person, lostId: string, foundId: string) {
  return db.matchLostFoundItems(actor, lostId, foundId);
}

export function markLostFoundReturned(actor: Person, ticketId: string) {
  return db.markLostFoundReturned(actor, ticketId);
}

// --- Approvals (Strict Committee Head & Role Check) ---
export function getPendingApprovals(viewer: Person): Ticket[] {
  return db.getPendingApprovals(viewer).map((t) => minimizeTicketForViewer(viewer, t));
}

export function decideApproval(
  actor: Person,
  ticketId: string,
  decision: 'APPROVED' | 'REJECTED',
  reason: string,
) {
  // db.decideApproval strictly verifies Head/OH role & matching committee ownership
  return db.decideApproval(actor, ticketId, decision, reason);
}

// --- Attendees & Check-In (Data Minimization!) ---
export interface MinimalAttendeeRow {
  id: string;
  fullName: string;
  registrationStatus: 'active' | 'cancelled';
  checkedIn: boolean;
  checkedInAt?: string;
  method?: 'qr' | 'walk_in';
}

export function getAttendanceStats() {
  return db.getAttendanceStats();
}

// Returns name + check-in status ONLY (NO email, NO student ID)
export function getAttendeesList(actor: Person): {
  ok: boolean;
  rows: MinimalAttendeeRow[];
  error?: string;
} {
  const allowed = actor.role === 'overall_head' || (actor.role !== 'participant' && actor.committee === 'SEC');
  if (!allowed) {
    return { ok: false, rows: [], error: 'Only Secretariat staff and Overall Heads can view attendees.' };
  }
  const s = db.loadState();
  const rows: MinimalAttendeeRow[] = s.people
    .filter((p) => p.role === 'participant' && !p.deidentified)
    .map((p) => {
      const ci = db.getCheckInForPerson(p.id, s);
      return {
        id: p.id,
        fullName: p.fullName,
        registrationStatus: p.registrationStatus,
        checkedIn: Boolean(ci),
        checkedInAt: ci?.checkedInAt,
        method: ci?.method,
      };
    });
  return { ok: true, rows };
}

export function getCommitteeStaffForReassign(
  actor: Person,
  committee: CommitteeCode,
): Array<{ id: string; fullName: string; role: Person['role'] }> {
  if (actor.role === 'participant') return [];
  if (actor.role !== 'overall_head' && actor.committee !== committee) return [];
  const s = db.loadState();
  return s.people
    .filter((p) => p.role !== 'participant' && p.committee === committee)
    .map(({ id, fullName, role }) => ({ id, fullName, role }));
}

export function getRecentCheckInsCount(actor: Person): Array<{ id: string; attendeeName: string; checkedInAt: string; method: string }> {
  if (!canScanQr(actor)) return [];
  const s = db.loadState();
  return s.checkIns.slice(0, 8).map((ci) => {
    const p = s.people.find((x) => x.id === ci.personId);
    return {
      id: ci.id,
      attendeeName: p ? formatMinimalPersonName(p.fullName) : 'Attendee',
      checkedInAt: ci.checkedInAt,
      method: ci.method,
    };
  });
}

export const scanQrCode = db.scanQrCode;
export const registerWalkIn = db.registerWalkIn;
export const importParticipantsCsv = db.importParticipantsCsv;
export const cancelMyRegistration = db.cancelMyRegistration;
export const uncancelRegistration = db.uncancelRegistration;

// Exports: Overall Head ONLY. Anonymized by default; including names requires a reason (audited!).
export function exportAttendeesCsv(
  actor: Person,
  opts?: { includeNames?: boolean; reason?: string },
): { ok: boolean; csv?: string; error?: string } {
  if (actor.role !== 'overall_head') {
    return { ok: false, error: 'Only Overall Heads can export attendee data.' };
  }
  const includeNames = Boolean(opts?.includeNames);
  if (includeNames && !(opts?.reason ?? '').trim()) {
    return { ok: false, error: 'Please provide a reason before exporting personal names.' };
  }
  const s = db.loadState();
  const participants = s.people.filter((p) => p.role === 'participant');
  if (!includeNames) {
    db.logAuditEvent(actor, 'DATA_EXPORTED', 'Exported anonymized attendee status CSV (counts/status only).');
    const rows = participants.map((p, idx) => {
      const ci = db.getCheckInForPerson(p.id, s);
      return [`A-${String(idx + 1).padStart(3, '0')}`, p.registrationStatus, ci ? 'checked_in' : 'not_checked_in', ci?.method ?? ''];
    });
    return { ok: true, csv: buildCsv(['anon_id', 'registration_status', 'check_in_status', 'method'], rows) };
  }
  db.logAuditEvent(actor, 'DATA_EXPORTED', `Exported named attendee CSV (reason recorded).`);
  const rows = participants.map((p) => {
    const ci = db.getCheckInForPerson(p.id, s);
    return [p.fullName, p.registrationStatus, ci ? 'checked_in' : 'not_checked_in', ci?.checkedInAt ?? '', ci?.method ?? ''];
  });
  return { ok: true, csv: buildCsv(['full_name', 'registration_status', 'check_in_status', 'checked_in_at', 'method'], rows) };
}

// --- Post-Event Report (Export restricted to Overall Head; safety as category counts only) ---
export function getEventReportSummary(viewer: Person) {
  const canView =
    viewer.role === 'overall_head' || (viewer.role !== 'participant' && viewer.committee === 'PBN');
  if (!canView) return null;
  const rep = db.buildAnonymizedEventReport();
  const isOh = viewer.role === 'overall_head';
  // Return full counts; restrict safety report counts and downloadable CSV strings to Overall Head ONLY
  return {
    ...rep,
    safetyCategoryCounts: isOh ? rep.safetyCategoryCounts : {},
    safetyTotal: isOh ? rep.safetyTotal : 0,
    canExport: isOh,
    ticketsCsv: isOh ? rep.ticketsCsv : '',
    incidentsCsv: isOh ? rep.incidentsCsv : '',
    safetySummaryCsv: isOh ? rep.safetySummaryCsv : '',
  };
}

export function exportEventReportCsv(
  actor: Person,
  kind: 'tickets' | 'incidents' | 'safety_counts',
  opts?: { includeNames?: boolean; reason?: string },
): { ok: boolean; csv?: string; error?: string } {
  if (actor.role !== 'overall_head') {
    return { ok: false, error: 'Only Overall Heads can export event reports.' };
  }
  const rep = db.buildAnonymizedEventReport();
  if (opts?.includeNames && !(opts.reason ?? '').trim()) {
    return { ok: false, error: 'Please state a reason to include names in an export.' };
  }
  if (kind === 'safety_counts') {
    db.logAuditEvent(actor, 'DATA_EXPORTED', 'Exported safety summary counts by category (no personal data).');
    return { ok: true, csv: rep.safetySummaryCsv };
  }
  if (kind === 'incidents') {
    db.logAuditEvent(actor, 'DATA_EXPORTED', 'Exported anonymized incidents CSV.');
    return { ok: true, csv: rep.incidentsCsv };
  }
  db.logAuditEvent(actor, 'DATA_EXPORTED', 'Exported anonymized tickets CSV.');
  return { ok: true, csv: rep.ticketsCsv };
}

// --- Documents (Excuse letters hidden from non-approving officers) ---
export function getMyDocuments(actor: Person): IssuedDocument[] {
  const s = db.loadState();
  return s.documents.filter((d) => d.holderId === actor.id);
}

// --- Guests (EXT & Overall Head only) ---
export function getGuests(actor: Person): Guest[] {
  if (!canManageGuests(actor)) return [];
  return db.loadState().guests;
}

export function getExtOfficers(actor: Person): Array<{ id: string; fullName: string }> {
  if (!canManageGuests(actor)) return [];
  return db
    .loadState()
    .people.filter((p) => p.role !== 'participant' && p.committee === 'EXT')
    .map(({ id, fullName }) => ({ id, fullName }));
}

export const upsertGuest = db.upsertGuest;
export const updateGuestStatus = db.updateGuestStatus;
export const requestGuestGatePass = db.requestGuestGatePass;

// --- Broadcasts (PUB & Overall Head only; individual delivery, PII warning check) ---
export function getBroadcasts(actor: Person): Broadcast[] {
  const allowed = actor.role === 'overall_head' || (actor.role !== 'participant' && actor.committee === 'PUB');
  if (!allowed) return [];
  return db.loadState().broadcasts;
}

export function checkBroadcastForPii(text: string): { hasPii: boolean; found: string[] } {
  return hasPiiInText(text, getAllKnownNamesForRedaction());
}

export function createBroadcast(
  actor: Person,
  input: {
    title: string;
    body: string;
    imageDataUrl?: string;
    audience: BroadcastAudience;
    channels: Array<'in-app' | 'email'>;
    urgent: boolean;
    acknowledgePiiWarning?: boolean;
  },
): { ok: boolean; broadcast?: Broadcast; piiWarning?: string[]; error?: string } {
  const piiCheck = checkBroadcastForPii(`${input.title} ${input.body}`);
  if (piiCheck.hasPii && !input.acknowledgePiiWarning) {
    return {
      ok: false,
      piiWarning: piiCheck.found,
      error: `Possible personal data detected in announcement (${piiCheck.found.join(', ')}). Remove it before sending.`,
    };
  }
  return db.createBroadcast(actor, input);
}

// --- Finance (FIN sees all; Heads see own committee only) ---
export function getVisibleBudgets(viewer: Person): Array<Budget & { spent: number; left: number }> {
  return db.getVisibleBudgets(viewer);
}

export function getVisibleReceipts(viewer: Person): Receipt[] {
  const s = db.loadState();
  if (viewer.role === 'overall_head' || (viewer.role !== 'participant' && viewer.committee === 'FIN')) {
    return s.receipts;
  }
  if (viewer.role === 'head' && viewer.committee) {
    return s.receipts.filter((r) => r.committee === viewer.committee);
  }
  return [];
}

export const setCommitteeBudget = db.setCommitteeBudget;
export const addReceipt = db.addReceipt;

// --- Members & Invites (Head sees own committee WORK emails only; OH sees staff) ---
export interface MinimalMemberRow {
  id: string;
  fullName: string;
  email: string; // work email only for Heads/OH
  role: Person['role'];
  committee?: CommitteeCode;
  isOwner?: boolean;
}

export function getVisibleMembers(actor: Person): MinimalMemberRow[] {
  if (ROLE_RANK[actor.role] < ROLE_RANK.head) return [];
  const s = db.loadState();
  const list = s.people.filter((p) => {
    if (p.role === 'participant') return false;
    if (actor.role === 'overall_head') return true;
    return p.committee === actor.committee;
  });
  return list.map(({ id, fullName, email, role, committee, isOwner }) => ({
    id,
    fullName,
    email,
    role,
    committee,
    isOwner,
  }));
}

export function getVisibleInvites(actor: Person): Invite[] {
  if (ROLE_RANK[actor.role] < ROLE_RANK.head) return [];
  const s = db.loadState();
  if (actor.role === 'overall_head') return s.invites;
  return s.invites.filter((inv) => inv.committee === actor.committee);
}

export const createInvite = db.createInvite;
export const revokeInvite = db.revokeInvite;
export const removeMember = db.removeMember;

// --- Dashboard Aggregates (Overall Head ONLY — zero raw PII in overview) ---
export function getDashboardSnapshot(actor: Person) {
  if (actor.role !== 'overall_head') return null;
  const s = db.loadState();
  const attendance = db.getAttendanceStats(s);
  const openTickets = s.tickets.filter(
    (t) => t.status !== 'DONE' && t.status !== 'APPROVED' && t.status !== 'REJECTED',
  );
  const urgentUnclaimed = openTickets.filter(
    (t) =>
      (t.priority === 'P1' && !t.acknowledgedAt) ||
      (t.escalationLevel === 2 && !t.overallHeadOnly && !t.acknowledgedAt),
  );
  const urgentInProgress = openTickets.filter((t) => t.priority === 'P1' && Boolean(t.acknowledgedAt));
  const byCommittee: Record<string, number> = {};
  openTickets.forEach((t) => {
    const key = t.overallHeadOnly ? 'OH_CONFIDENTIAL' : t.ownerCommittee || 'UNASSIGNED';
    byCommittee[key] = (byCommittee[key] ?? 0) + 1;
  });
  const pendingApprovals = db.getPendingApprovals(actor, s);
  const dataIncidents = openTickets.filter((t) => t.isDataIncident);
  return {
    attendance,
    openTicketsCount: openTickets.length,
    urgentUnclaimed,
    urgentInProgress,
    byCommittee,
    pendingApprovalsCount: pendingApprovals.length,
    dataIncidentsCount: dataIncidents.length,
    recentGuests: s.guests.slice(0, 4).map((g) => ({ id: g.id, name: g.name, type: g.type, status: g.status })),
  };
}

// --- Event Setup & Retention (Overall Head ONLY) ---
export function getEventSetupForOh(actor: Person): EventInfo | null {
  if (actor.role !== 'overall_head') return null;
  return db.loadState().event;
}

export const updateEventSetup = db.updateEventSetup;
export const deleteScheduleSegment = db.deleteScheduleSegment;
export const undoDeleteScheduleSegment = db.undoDeleteScheduleSegment;
export const commitPendingSegmentDelete = db.commitPendingSegmentDelete;
export const restoreEventVersion = db.restoreEventVersion;
export const requestOrApplyScheduleChange = db.requestOrApplyScheduleChange;

export function getPendingDeletedSegment(actor: Person): { segment: ScheduleSegment; deletedAt: string } | null {
  if (actor.role !== 'overall_head') return null;
  const p = db.loadState().pendingDeletedSegment;
  return p ? { segment: p.segment, deletedAt: p.deletedAt } : null;
}

export function getEventVersionsForOh(actor: Person): EventVersionSnapshot[] {
  if (actor.role !== 'overall_head') return [];
  return db.loadState().eventVersions ?? [];
}

// --- Event Updates (strictly filtered by role & check-in eligibility!) ---
export function getVisibleEventUpdates(actor: Person): EventUpdate[] {
  const s = db.loadState();
  const checkedIn = db.isPersonCheckedIn(actor.id, s);
  const all = s.eventUpdates ?? [];
  if (actor.role === 'overall_head') return all;
  return all.filter((u) => canUserSeeEventUpdate(u, actor, checkedIn));
}

export function getActiveBannerUpdate(actor: Person): EventUpdate | null {
  const s = db.loadState();
  const checkedIn = db.isPersonCheckedIn(actor.id, s);
  const updates = s.eventUpdates ?? [];
  return (
    updates.find(
      (u) =>
        u.status === 'sent' &&
        canUserSeeEventUpdate(u, actor, checkedIn) &&
        !u.dismissedBannerByIds.includes(actor.id),
    ) ?? null
  );
}

export function getSegmentChangesForToday(
  actor: Person,
): Record<string, Array<{ field: string; oldValue: string; newValue: string; updatedAt: string }>> {
  const todayManila = getManilaDateParts(db.getDemoNowMs()).dateStr;
  const visible = getVisibleEventUpdates(actor).filter(
    (u) =>
      u.status === 'sent' &&
      getManilaDateParts(new Date(u.updatedAt).getTime()).dateStr === todayManila,
  );
  const map: Record<string, Array<{ field: string; oldValue: string; newValue: string; updatedAt: string }>> = {};
  // Process oldest to newest so we preserve earliest old -> latest new
  [...visible].reverse().forEach((u) => {
    for (const c of u.changes) {
      if (!c.segmentId || !c.segmentField || c.isSecret) continue;
      if (!map[c.segmentId]) map[c.segmentId] = [];
      const existing = map[c.segmentId].find((x) => x.field === c.segmentField);
      if (existing) {
        existing.newValue = c.newValue;
        existing.updatedAt = u.updatedAt;
      } else {
        map[c.segmentId].push({
          field: c.segmentField,
          oldValue: c.oldValue,
          newValue: c.newValue,
          updatedAt: u.updatedAt,
        });
      }
    }
  });
  // Drop fields whose net change reverted back to the original value today
  for (const segId of Object.keys(map)) {
    const net = map[segId].filter((d) => d.oldValue !== d.newValue);
    if (net.length === 0) delete map[segId];
    else map[segId] = net;
  }
  return map;
}

export function markEventUpdateSeen(actor: Person, updateId: string): void {
  db.markEventUpdateSeen(actor.id, updateId);
}

export function dismissEventUpdateBanner(actor: Person, updateId: string): void {
  db.dismissEventUpdateBanner(actor.id, updateId);
}

export function resendEventUpdateToUnseen(actor: Person, updateId: string) {
  return db.resendEventUpdateToUnseen(actor, updateId);
}

export function createManualEventUpdate(
  actor: Person,
  input: {
    type: EventUpdateType;
    summary: string;
    audience: EventUpdateAudience;
    audienceCommittee?: CommitteeCode;
    channels: EventUpdateChannel[];
    scheduledFor?: string;
    urgent?: boolean;
  },
) {
  return db.createManualEventUpdate(actor, input);
}

// --- Simulated Email & Telegram Outbox (Overall Head ONLY!) ---
export function getSimulatedEmailOutbox(actor: Person): SimulatedEmail[] {
  if (actor.role !== 'overall_head') return [];
  return db.loadState().emailOutbox ?? [];
}

export function getSimulatedTelegramOutbox(actor: Person): SimulatedTelegramMessage[] {
  if (actor.role !== 'overall_head') return [];
  return db.loadState().telegramOutbox ?? [];
}

export const runRetentionPurge = (actor: Person) => {
  if (actor.role !== 'overall_head') {
    throw new Error('Only Overall Heads can run retention purges.');
  }
  return db.runRetentionPurge(actor);
};

// --- Audit Log (Overall Head ONLY; viewing itself is audited!) ---
export function getAuditLog(actor: Person, opts?: { recordView?: boolean }): AuditEntry[] {
  if (actor.role !== 'overall_head') return [];
  if (opts?.recordView !== false) {
    db.logAuditEvent(actor, 'AUDIT_LOG_VIEWED', 'Viewed audit log.');
  }
  return db.loadState().auditLog;
}

export function logPrivacyEvent(
  actor: Person,
  action: 'AI_REFUSAL' | 'AI_OUTPUT_BLOCKED',
  code: string,
): void {
  // Never store chat content or blocked PII text — code/category metadata only!
  db.logAuditEvent(actor, action, `Guardrail triggered (${code}).`);
}

// --- Notifications (Strictly own notifications only) ---
export function getMyNotifications(actor: Person): NotificationItem[] {
  return db.loadState().notifications.filter((n) => n.userId === actor.id);
}

export function getUnreadNotificationsCount(actor: Person): number {
  return db.loadState().notifications.filter((n) => n.userId === actor.id && !n.read).length;
}

export const markNotificationRead = db.markNotificationRead;
export const markAllNotificationsRead = db.markAllNotificationsRead;

// --- Per-User Chat History (Strictly own user ONLY — staff cannot read participant chats) ---
export function getMyChatHistory(actor: Person): ChatMessage[] {
  return db.loadState().chatByUser[actor.id] ?? [];
}

export function appendChatMessage(actor: Person, message: ChatMessage): void {
  db.appendChatMessage(actor.id, message);
}

export function updateChatMessage(
  actor: Person,
  messageId: string,
  updater: (msg: ChatMessage) => ChatMessage,
): void {
  db.updateChatMessage(actor.id, messageId, updater);
}

// Report a bad AI reply to TEC — sends ONLY the reply text, never the user's private chat history
export function reportAiAnswerToTec(
  actor: Person,
  replyText: string,
): { ok: boolean; ticketNumber?: string; error?: string } {
  const res = db.createTicket(actor, {
    problemId: 'TEC-CHATBOT',
    titleOverride: 'Reported AI assistant answer',
    description: `Reported reply text (no user prompt or chat history attached):\n\n"${replyText.slice(0, 600)}"`,
    priorityOverride: 'P3',
    ownerOverride: 'TEC',
    allowDuplicate: true,
  });
  return res.ok ? { ok: true, ticketNumber: res.ticket?.number } : { ok: false, error: res.error };
}

// --- Consent & Data Subject Rights (Profile → My data) ---
export function hasValidConsent(user: Person | null): boolean {
  if (!user) return false;
  return Boolean(user.consent && user.consent.version === PRIVACY_NOTICE_VERSION);
}

export function savePrivacyConsent(
  actor: Person,
  optional: { mediaPhotos: boolean; emailAnnouncements: boolean; improveAnswers: boolean },
) {
  return db.saveUserConsent(actor, PRIVACY_NOTICE_VERSION, optional);
}

export function updateOptionalConsent(
  actor: Person,
  optional: { mediaPhotos: boolean; emailAnnouncements: boolean; improveAnswers: boolean },
) {
  return db.updateUserOptionalConsents(actor, optional, PRIVACY_NOTICE_VERSION);
}

export function getMyPersonalDataSummary(actor: Person) {
  const s = db.loadState();
  const me = s.people.find((p) => p.id === actor.id) ?? actor;
  const checkIn = db.getCheckInForPerson(actor.id, s);
  const myDocs = s.documents.filter((d) => d.holderId === actor.id).map((d) => ({
    ref: d.ref,
    kind: d.kind,
    issuedAt: d.issuedAt,
    eventName: d.eventName,
  }));
  const myTickets = s.tickets.filter((t) => t.reporterId === actor.id).map((t) => ({
    number: t.number,
    title: t.overallHeadOnly ? 'Confidential report' : t.title,
    status: t.status,
    createdAt: t.createdAt,
  }));
  const myChatCount = (s.chatByUser[actor.id] ?? []).length;
  const myNotifCount = s.notifications.filter((n) => n.userId === actor.id).length;

  db.logAuditEvent(actor, 'PERSONAL_DATA_VIEWED', 'Viewed own personal data summary.');

  return {
    profile: {
      fullName: me.fullName,
      email: me.email,
      role: me.role,
      committee: me.committee,
      studentId: me.studentId,
      yearCourse: me.yearCourse,
      registrationStatus: me.registrationStatus,
      deletionScheduledFor: me.deletionScheduledFor,
      consent: me.consent,
    },
    checkIn: checkIn ? { checkedInAt: checkIn.checkedInAt, method: checkIn.method } : null,
    documents: myDocs,
    tickets: myTickets,
    chatMessageCount: myChatCount,
    notificationCount: myNotifCount,
  };
}

export function downloadMyPersonalDataJson(actor: Person): string {
  const s = db.loadState();
  const me = s.people.find((p) => p.id === actor.id) ?? actor;
  const payload = {
    exportedAt: db.getDemoNowIso(s),
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    profile: {
      id: me.id,
      fullName: me.fullName,
      email: me.email,
      role: me.role,
      committee: me.committee,
      studentId: me.studentId,
      yearCourse: me.yearCourse,
      registrationStatus: me.registrationStatus,
      consent: me.consent,
      deletionScheduledFor: me.deletionScheduledFor,
    },
    checkIn: db.getCheckInForPerson(actor.id, s),
    documents: s.documents.filter((d) => d.holderId === actor.id),
    tickets: s.tickets
      .filter((t) => t.reporterId === actor.id)
      .map((t) => ({
        number: t.number,
        title: t.overallHeadOnly ? 'Confidential report' : t.title,
        status: t.status,
        priority: t.priority,
        createdAt: t.createdAt,
      })),
    chatHistory: s.chatByUser[actor.id] ?? [],
    notifications: s.notifications.filter((n) => n.userId === actor.id),
  };
  db.logAuditEvent(actor, 'DATA_DOWNLOADED', 'Downloaded own data copy (JSON).');
  return JSON.stringify(payload, null, 2);
}

export function deleteMyChat(actor: Person) {
  return db.deleteUserChatHistory(actor);
}

export function requestMyAccountDeletion(actor: Person) {
  return db.requestUserAccountDeletion(actor);
}

// --- Data Privacy Incident (Heads & Overall Heads) ---
export function submitDataIncident(
  actor: Person,
  input: { summary: string; affectedScope: string; discoveredAt: string; immediateAction?: string },
) {
  return db.createDataIncidentRecord(actor, input);
}

export function updateIncidentChecklist(
  actor: Person,
  ticketId: string,
  key: string,
  checked: boolean,
) {
  return db.updateDataIncidentChecklist(actor, ticketId, key, checked);
}

// --- AI Payload Helper (used by Chat Pipeline & Privacy Self-Test) ---
export function buildAiPayloadForActor(
  actor: Person,
  rawMessage: string,
  allowedProblemIds: string[],
  allowedTools: string[],
) {
  const s = db.loadState();
  return buildSanitizedAiPayload({
    rawMessage,
    actor,
    isCheckedIn: db.isPersonCheckedIn(actor.id, s),
    event: getEventPublicInfo(),
    knownNames: getAllKnownNamesForRedaction(),
    allowedProblemIds,
    allowedTools,
  });
}

// Isolated self-test runner helper (Overall Head only) — ensures live tests run real dataAccess functions without corrupting session data
export const runWithIsolatedState = db.runWithIsolatedState;
export function getPersonForSelfTest(actor: Person, targetId: string): Person | null {
  if (actor.role !== 'overall_head') return null;
  return db.loadState().people.find((p) => p.id === targetId) ?? null;
}

// Re-export test helper strictly for unit tests
export const __resetMemoryStateForTests = db.__resetMemoryStateForTests;
