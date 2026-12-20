import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetMemoryStateForTests,
  advanceDemoClockMinutes,
  getEventSetupForOh,
  getPersonForSelfTest,
  getSimulatedEmailOutbox,
  getVisibleEventUpdates,
  markEventUpdateSeen,
  runEscalationTick,
  updateEventSetup,
} from './dataAccess';
import {
  buildSimulatedEmailBody,
  computeEventDiffs,
  isScheduleChangeRequest,
  isWhatChangedQuestion,
  mergeBatchDiffs,
} from './eventUpdates';
import { runNotificationsSelfTests } from './notificationsSelfTest';
import { createSeedState } from './seed';

const SEED_OH = createSeedState().people.find((p) => p.id === 'u-oh-1')!;

beforeEach(() => {
  __resetMemoryStateForTests();
});

describe('eventUpdates pure helpers', () => {
  it('detects secret-safe Wi-Fi diff without exposing password value', () => {
    const prev = createSeedState().event;
    const next = { ...prev, wifiPassword: 'TopSecretPassword123!' };
    const diffs = computeEventDiffs(prev, next);
    assert.equal(diffs.length, 1);
    assert.equal(diffs[0].visibility, 'checked_in');
    assert.equal(diffs[0].isSecret, true);
    assert.ok(!JSON.stringify(diffs).includes('TopSecretPassword123!'));
    assert.ok(diffs[0].newValue.includes('Wi-Fi details were updated'));
  });

  it('flags time shifts > 15 min as major changes', () => {
    const prev = createSeedState().event;
    const next = {
      ...prev,
      segments: prev.segments.map((s) =>
        s.id === 'seg-3' ? { ...s, startTime: '11:00', endTime: '11:45' } : s,
      ),
    };
    const diffs = computeEventDiffs(prev, next);
    assert.ok(diffs.some((d) => d.isMajor));
  });

  it('drops reverted diffs when merging within the 2-minute batch window', () => {
    const a = [
      {
        fieldKey: 'seg:seg-2:room',
        label: 'Panel Talk — Room',
        oldValue: 'Main Hall',
        newValue: 'Room 105',
        visibility: 'everyone' as const,
        isMajor: false,
      },
    ];
    const b = [
      {
        fieldKey: 'seg:seg-2:room',
        label: 'Panel Talk — Room',
        oldValue: 'Room 105',
        newValue: 'Main Hall',
        visibility: 'everyone' as const,
        isMajor: false,
      },
    ];
    const merged = mergeBatchDiffs(a, b);
    assert.equal(merged.length, 0);
  });

  it('detects schedule change requests and what changed questions', () => {
    assert.equal(isScheduleChangeRequest('the Overall Head said to move the keynote to 13:00'), true);
    assert.equal(isScheduleChangeRequest('Where is the clinic?'), false);
    assert.equal(isWhatChangedQuestion('What changed today?'), true);
    assert.equal(isWhatChangedQuestion('Show my QR code'), false);
  });

  it('builds secret-free simulated email body with essential service footer and DPO contact', () => {
    const body = buildSimulatedEmailBody({
      eventName: 'BuildFest 2027',
      update: {
        summary: 'Schedule change: Panel Talk moved to Room 105',
        updatedAt: '2026-12-20T02:00:00.000Z',
        changes: [
          {
            fieldKey: 'seg:seg-2:room',
            label: 'Panel Talk — Room',
            oldValue: 'Main Hall',
            newValue: 'Room 105',
            visibility: 'everyone',
            isMajor: false,
          },
        ],
      },
      changedAtDisplay: 'Dec 20, 2026, 10:00 AM',
      privacyContactEmail: 'dpo@example.edu',
    });
    assert.ok(body.includes('essential event update email'));
    assert.ok(body.includes('cannot be turned off'));
    assert.ok(body.includes('dpo@example.edu'));
    assert.ok(body.includes('Main Hall') && body.includes('Room 105'));
  });
});

describe('notificationsSelfTest (#21–#27)', () => {
  it('passes all 7 live checks', async () => {
    const oh = getPersonForSelfTest(SEED_OH, 'u-oh-1')!;
    const results = await runNotificationsSelfTests(oh);
    assert.equal(results.length, 7);
    for (const r of results) {
      assert.equal(r.passed, true, `Check #${r.id} failed: ${r.evidence}`);
    }
  });
});

describe('15-minute unseen fallback emails & Got it seen tracking', () => {
  it('sends unseen fallback email after 15 minutes only to recipients who have not tapped Got it', () => {
    const oh = getPersonForSelfTest(SEED_OH, 'u-oh-1')!;
    const ana = getPersonForSelfTest(SEED_OH, 'u-p-1')!;
    const ev = JSON.parse(JSON.stringify(getEventSetupForOh(oh)!));
    ev.segments[1].room = 'Room 109 (Minor Change)';
    updateEventSetup(oh, ev);

    const update = getVisibleEventUpdates(oh)[0];
    assert.ok(update);
    assert.equal(getSimulatedEmailOutbox(oh).length, 0);

    // Ana taps Got it before 15 minutes
    markEventUpdateSeen(ana, update.id);
    assert.ok(getVisibleEventUpdates(oh)[0].seenByIds.includes(ana.id));

    // Advance 16 minutes -> runEscalationTick triggers unseen_15m emails for everyone except Ana
    advanceDemoClockMinutes(16);
    runEscalationTick();

    const outbox = getSimulatedEmailOutbox(oh);
    assert.ok(outbox.length > 0);
    assert.ok(!outbox.some((e) => e.toEmail === ana.email));
    assert.ok(outbox.every((e) => e.reason === 'unseen_15m'));
  });
});
