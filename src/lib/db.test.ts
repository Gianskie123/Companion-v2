import test from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetMemoryStateForTests,
  buildAnonymizedEventReport,
  cancelMyRegistration,
  canViewTicket,
  claimTicket,
  createInvite,
  createTicket,
  decideApproval,
  getMyQrString,
  getTicketById,
  getVisibleBudgets,
  issueCertificate,
  loadState,
  redeemInvite,
  registerWalkIn,
  requestLoginCode,
  revokeInvite,
  scanQrCode,
  setDemoClockTime,
  submitEventFeedback,
  uncancelRegistration,
  updateGuestStatus,
  verifyDocumentReference,
  verifyLoginCode,
} from './db';
import { getCapabilitiesForPerson, getPrimaryTabsForPerson } from './capabilities';
import { toManilaIso } from './rules';
import { EVENT_DATE } from './seed';
import { executeAssistantTool } from './tools';

test('login refuses unregistered email and locks after 5 wrong tries', () => {
  __resetMemoryStateForTests();
  const bad = requestLoginCode('stranger@example.edu');
  assert.equal(bad.ok, false);
  assert.equal(bad.notRegistered, true);

  const ok = requestLoginCode('ana.bautista@example.edu');
  assert.equal(ok.ok, true);
  assert.equal(ok.code?.length, 6);

  for (let i = 0; i < 4; i++) {
    const attempt = verifyLoginCode('ana.bautista@example.edu', '000000');
    assert.equal(attempt.ok, false);
    assert.equal(attempt.locked, false);
  }
  const fifth = verifyLoginCode('ana.bautista@example.edu', '000000');
  assert.equal(fifth.ok, false);
  assert.equal(fifth.locked, true);

  const afterLock = verifyLoginCode('ana.bautista@example.edu', ok.code!);
  assert.equal(afterLock.ok, false);
});

test('roles see different tab sets and Help lists only allowed actions', () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const participant = state.people.find((p) => p.id === 'u-p-1')!;
  const secOfficer = state.people.find((p) => p.id === 'u-off-sec-1')!;
  const logOfficer = state.people.find((p) => p.id === 'u-off-log-1')!;
  const overallHead = state.people.find((p) => p.id === 'u-oh-1')!;

  assert.equal(getCapabilitiesForPerson(secOfficer).some((c) => c.screen === 'scan'), true);
  assert.equal(getCapabilitiesForPerson(logOfficer).some((c) => c.screen === 'scan'), false);
  assert.equal(getCapabilitiesForPerson(participant).some((c) => c.screen === 'audit_log'), false);
  assert.equal(getCapabilitiesForPerson(overallHead).some((c) => c.screen === 'event_setup'), true);
  assert.notEqual(
    getPrimaryTabsForPerson(participant).map((t) => t.screen).join(','),
    getPrimaryTabsForPerson(secOfficer).map((t) => t.screen).join(','),
  );
});

test('CORE-SAFETY is visible ONLY to Overall Heads (and reporter) and ack hides name', () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const safety = state.tickets.find((t) => t.problemId === 'CORE-SAFETY')!;
  const oh = state.people.find((p) => p.id === 'u-oh-1')!;
  const logHead = state.people.find((p) => p.id === 'u-head-log')!;
  const secOff = state.people.find((p) => p.id === 'u-off-sec-1')!;
  const ana = state.people.find((p) => p.id === 'u-p-1')!;

  assert.equal(canViewTicket(oh, safety), true);
  assert.equal(canViewTicket(logHead, safety), false);
  assert.equal(canViewTicket(secOff, safety), false);
  assert.equal(canViewTicket(ana, safety), false);

  // Participant cannot view another participant's ticket
  const otherTicket = getTicketById(ana, 't-1002');
  assert.equal(otherTicket.ok, false);

  // Acknowledge P1 safety report: audits SAFETY_ACKNOWLEDGED and hides OH name from reporter notif
  const ack = claimTicket(oh, safety.id);
  assert.equal(ack.ok, true);
  const afterState = loadState();
  assert.ok(afterState.auditLog.some((e) => e.action === 'SAFETY_ACKNOWLEDGED'));
  const reporterNotif = afterState.notifications.find(
    (n) => n.userId === safety.reporterId && n.body.includes('An organizer has seen your report.'),
  );
  assert.ok(reporterNotif);
  assert.equal(reporterNotif!.body.includes(oh.fullName), false);
});

test('rejection requires a reason and decideApproval is strictly idempotent', async () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const secHead = state.people.find((p) => p.id === 'u-head-sec')!;
  const noReason = await decideApproval(secHead, 't-1002', 'REJECTED', '   ');
  assert.equal(noReason.ok, false);
  const withReason = await decideApproval(secHead, 't-1002', 'REJECTED', 'Please attach school ID.');
  assert.equal(withReason.ok, true);
  const updated = loadState().tickets.find((t) => t.id === 't-1002')!;
  assert.equal(updated.status, 'REJECTED');
  assert.equal(updated.decisionReason, 'Please attach school ID.');

  // Double-tap / repeat decision is rejected idempotently
  const second = await decideApproval(secHead, 't-1002', 'APPROVED', 'Changed mind');
  assert.equal(second.ok, false);
  assert.equal(second.alreadyDecided, true);
  assert.equal(loadState().tickets.find((t) => t.id === 't-1002')!.status, 'REJECTED');
});

test('excuse letter enforces check-in & event date; duplicate open ticket blocked', () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const ana = state.people.find((p) => p.id === 'u-p-1')!; // checked in
  const jerome = state.people.find((p) => p.id === 'u-p-10')!; // NOT checked in

  const notCheckedIn = createTicket(jerome, {
    problemId: 'SEC-EXCUSE',
    description: 'Excuse for CS 101',
    approvalPayload: { className: 'CS 101', date: EVENT_DATE, professor: 'Prof. Reyes' },
  });
  assert.equal(notCheckedIn.ok, false);

  const wrongDate = createTicket(ana, {
    problemId: 'SEC-EXCUSE',
    description: 'Excuse for wrong day',
    approvalPayload: { className: 'CS 101', date: '2020-01-01', professor: 'Prof. Reyes' },
  });
  assert.equal(wrongDate.ok, false);

  const first = createTicket(ana, {
    problemId: 'SEC-EXCUSE',
    description: 'Excuse for CS 101',
    approvalPayload: { className: 'CS 101', date: EVENT_DATE, professor: 'Prof. Reyes' },
  });
  assert.equal(first.ok, true);
  assert.equal(first.ticket?.approvalPayload?.checkedIn, 'true');

  const dup = createTicket(ana, {
    problemId: 'SEC-EXCUSE',
    description: 'Duplicate excuse request',
    approvalPayload: { className: 'CS 101', date: EVENT_DATE, professor: 'Prof. Reyes' },
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.existingTicket?.id, first.ticket?.id);
});

test('walk-in validation, existing-email confirm without overwrite, cancel & restore', () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const secOff = state.people.find((p) => p.id === 'u-off-sec-1')!;
  const secHead = state.people.find((p) => p.id === 'u-head-sec')!;
  const jerome = state.people.find((p) => p.id === 'u-p-10')!; // active, not checked in

  const invalid = registerWalkIn(secOff, '', 'not-an-email');
  assert.equal(invalid.ok, false);
  assert.ok(invalid.fieldErrors?.name);
  assert.ok(invalid.fieldErrors?.email);

  // Active existing email requires confirmation and does NOT overwrite existing name
  const needsConfirm = registerWalkIn(secOff, 'Different Name', jerome.email);
  assert.equal(needsConfirm.status, 'needs_confirm');
  assert.equal(needsConfirm.existingPerson?.id, jerome.id);

  const confirmed = registerWalkIn(secOff, 'Different Name', jerome.email, { confirmExistingId: jerome.id });
  assert.equal(confirmed.ok, true);
  assert.equal(confirmed.status, 'checked_in');
  assert.equal(loadState().people.find((p) => p.id === jerome.id)!.fullName, jerome.fullName);

  // Cancel & uncancel
  const cRes = cancelMyRegistration(jerome);
  assert.equal(cRes.ok, true);
  const afterCancel = loadState().people.find((p) => p.id === jerome.id)!;
  assert.equal(afterCancel.registrationStatus, 'cancelled');
  assert.ok(afterCancel.cancelledAt);

  const rRes = uncancelRegistration(secHead, jerome.id);
  assert.equal(rRes.ok, true);
  assert.equal(loadState().people.find((p) => p.id === jerome.id)!.registrationStatus, 'active');
});

test('revoked invite cannot be redeemed', () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const secHead = state.people.find((p) => p.id === 'u-head-sec')!;
  const created = createInvite(secHead, 'officer', 'SEC');
  assert.equal(created.ok, true);
  const rev = revokeInvite(secHead, created.invite!.id);
  assert.equal(rev.ok, true);
  const attempt = redeemInvite(created.invite!.token, 'New Person', 'new.sec@example.edu');
  assert.equal(attempt.ok, false);
});

test('Wi-Fi tool refuses unchecked-in participant and allows checked-in', async () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const jerome = state.people.find((p) => p.id === 'u-p-10')!;
  const ana = state.people.find((p) => p.id === 'u-p-1')!;
  const denied = await executeAssistantTool(jerome, 'getEventInfo', { section: 'wifi' });
  assert.equal(denied.summary.includes(state.event.wifiPassword), false);
  const allowed = await executeAssistantTool(ana, 'getEventInfo', { section: 'wifi' });
  assert.equal(allowed.summary.includes(state.event.wifiPassword), true);
});

test('QR check-in scans once, repeat shows first time, non-SEC refused, speaker arrival notifies PRG', async () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const secOff = state.people.find((p) => p.id === 'u-off-sec-1')!;
  const logOff = state.people.find((p) => p.id === 'u-off-log-1')!;
  const jerome = state.people.find((p) => p.id === 'u-p-10')!; // NOT checked in yet
  const qr = await getMyQrString(jerome);

  const forbidden = await scanQrCode(logOff, qr);
  assert.equal(forbidden.status, 'forbidden');

  const first = await scanQrCode(secOff, qr);
  assert.equal(first.status, 'checked_in');

  const repeat = await scanQrCode(secOff, qr);
  assert.equal(repeat.status, 'already_checked_in');

  const extOff = state.people.find((p) => p.id === 'u-off-ext-1')!;
  const res = updateGuestStatus(extOff, 'g-2', 'arrived'); // speaker Dr. Liza Mendoza
  assert.equal(res.ok, true);
  const prgNotifs = loadState().notifications.filter(
    (n) => n.userId === 'u-head-prg' && n.title.includes('Dr. Liza Mendoza'),
  );
  assert.equal(prgNotifs.length > 0, true);
});

test('budget isolation: LOG Head sees only LOG, FIN sees all', () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const logHead = state.people.find((p) => p.id === 'u-head-log')!;
  const finHead = state.people.find((p) => p.id === 'u-head-fin')!;
  assert.deepEqual(
    getVisibleBudgets(logHead, state).map((b) => b.committee),
    ['LOG'],
  );
  assert.equal(getVisibleBudgets(finHead, state).length, 4);
});

test('certificate time gate, verify document tamper check, feedback summary, and anonymized report', async () => {
  __resetMemoryStateForTests();
  const state = loadState();
  const ana = state.people.find((p) => p.id === 'u-p-1')!; // checked in

  const before = await issueCertificate(ana);
  assert.equal(before.ok, false);

  setDemoClockTime(new Date(toManilaIso(EVENT_DATE, '17:05')).getTime());
  const after = await issueCertificate(ana);
  assert.equal(after.ok, true);
  assert.ok(after.doc);

  const validVerify = await verifyDocumentReference(after.doc!.ref);
  assert.equal(validVerify.valid, true);

  const tamperedRef = after.doc!.ref.slice(0, -1) + (after.doc!.ref.endsWith('0') ? '1' : '0');
  const badVerify = await verifyDocumentReference(tamperedRef);
  assert.equal(badVerify.valid, false);

  const fb = submitEventFeedback(ana, { overall: 5, sessions: 4, venue: 5, comment: 'Great!' });
  assert.equal(fb.ok, true);

  const rep = buildAnonymizedEventReport(loadState());
  assert.equal(rep.ticketsCsv.includes('Ana Bautista'), false);
  assert.equal(rep.incidentsCsv.includes('Paolo Fernandez'), false);
  assert.equal(rep.feedbackSummary.count, 1);
  assert.equal(rep.feedbackSummary.overallAvg, 5);
});
