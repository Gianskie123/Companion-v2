/**
 * Pure Event Update diffing, batching, summary formatting, and intent helpers.
 * Zero storage imports — fully unit-testable in Node.
 */
import type {
  EventChangeDiff,
  EventInfo,
  EventUpdate,
  EventUpdateAudience,
  EventUpdateType,
  FieldVisibility,
} from './types';

export const EVENT_UPDATE_BATCH_WINDOW_MS = 2 * 60 * 1000; // 2 minutes
export const EVENT_UPDATE_UNSEEN_EMAIL_DELAY_MS = 15 * 60 * 1000; // 15 minutes

export function parseHhMmMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function diffMinutesAbs(a: string, b: string): number {
  const ma = parseHhMmMinutes(a);
  const mb = parseHhMmMinutes(b);
  if (ma === null || mb === null) return 0;
  return Math.abs(mb - ma);
}

/**
 * Computes field-level diffs grouped by audience scope.
 * Never places Wi-Fi passwords or secret values into any diff text!
 */
export function computeEventDiffs(prev: EventInfo, next: EventInfo): EventChangeDiff[] {
  const diffs: EventChangeDiff[] = [];

  // Core public fields (everyone)
  if (prev.date !== next.date) {
    diffs.push({
      fieldKey: 'event.date',
      label: 'Event date',
      oldValue: prev.date,
      newValue: next.date,
      visibility: 'everyone',
      isMajor: true,
    });
  }
  if (prev.venueName !== next.venueName) {
    diffs.push({
      fieldKey: 'event.venueName',
      label: 'Venue',
      oldValue: prev.venueName,
      newValue: next.venueName,
      visibility: 'everyone',
      isMajor: true,
    });
  }
  if (prev.venueAddress !== next.venueAddress) {
    diffs.push({
      fieldKey: 'event.venueAddress',
      label: 'Venue address',
      oldValue: prev.venueAddress,
      newValue: next.venueAddress,
      visibility: 'everyone',
      isMajor: true,
    });
  }
  if (prev.dressCode !== next.dressCode) {
    diffs.push({
      fieldKey: 'event.dressCode',
      label: 'Dress code',
      oldValue: prev.dressCode,
      newValue: next.dressCode,
      visibility: 'everyone',
      isMajor: false,
    });
  }
  if (prev.feedbackPromptTime !== next.feedbackPromptTime) {
    const major = diffMinutesAbs(prev.feedbackPromptTime, next.feedbackPromptTime) > 15;
    diffs.push({
      fieldKey: 'event.feedbackPromptTime',
      label: 'Closing / feedback time',
      oldValue: prev.feedbackPromptTime,
      newValue: next.feedbackPromptTime,
      visibility: 'everyone',
      isMajor: major,
    });
  }

  // Committee contacts (everyone)
  const prevContacts = new Map(prev.contacts.map((c) => [c.committee, c]));
  for (const nc of next.contacts) {
    const pc = prevContacts.get(nc.committee);
    if (!pc) {
      diffs.push({
        fieldKey: `contact.${nc.committee}`,
        label: `${nc.committee} contact`,
        oldValue: 'None',
        newValue: `${nc.location} (${nc.email})`,
        visibility: 'everyone',
      });
    } else if (pc.location !== nc.location || pc.email !== nc.email || pc.leadName !== nc.leadName) {
      diffs.push({
        fieldKey: `contact.${nc.committee}`,
        label: `${nc.committee} contact`,
        oldValue: `${pc.location} (${pc.email})`,
        newValue: `${nc.location} (${nc.email})`,
        visibility: 'everyone',
      });
    }
  }

  // Wi-Fi credentials (checked_in only + staff) — NEVER expose password text!
  if (prev.wifiSsid !== next.wifiSsid || prev.wifiPassword !== next.wifiPassword) {
    diffs.push({
      fieldKey: 'event.wifi',
      label: 'Wi-Fi details',
      oldValue: 'Previous credentials',
      newValue: 'Wi-Fi details were updated — open the app (checked-in only)',
      visibility: 'checked_in',
      isSecret: true,
      isMajor: false,
    });
  }

  // Staff-only operational field
  if ((prev.securityPhone ?? '') !== (next.securityPhone ?? '')) {
    diffs.push({
      fieldKey: 'event.securityPhone',
      label: 'Campus security hotline',
      oldValue: 'Previous number',
      newValue: 'Security hotline updated — check Event Info (staff only)',
      visibility: 'staff',
      isSecret: true,
      isMajor: false,
    });
  }

  // Custom fields with explicit visibility scope
  const prevCfMap = new Map((prev.customFields ?? []).map((f) => [f.id, f]));
  const nextCfMap = new Map((next.customFields ?? []).map((f) => [f.id, f]));
  for (const nf of next.customFields ?? []) {
    const pf = prevCfMap.get(nf.id);
    if (!pf) {
      diffs.push({
        fieldKey: `custom.${nf.id}`,
        label: nf.label,
        oldValue: 'None',
        newValue: nf.value,
        visibility: nf.visibility,
      });
    } else if (pf.value !== nf.value || pf.label !== nf.label) {
      diffs.push({
        fieldKey: `custom.${nf.id}`,
        label: nf.label,
        oldValue: pf.value,
        newValue: nf.value,
        visibility: nf.visibility,
      });
    }
  }
  for (const pf of prev.customFields ?? []) {
    if (!nextCfMap.has(pf.id)) {
      diffs.push({
        fieldKey: `custom.${pf.id}`,
        label: pf.label,
        oldValue: pf.value,
        newValue: 'Removed',
        visibility: pf.visibility,
      });
    }
  }

  // Schedule segments
  const prevSegs = new Map(prev.segments.map((s) => [s.id, s]));
  const nextSegs = new Map(next.segments.map((s) => [s.id, s]));

  for (const ns of next.segments) {
    const ps = prevSegs.get(ns.id);
    if (!ps) {
      diffs.push({
        fieldKey: `seg.${ns.id}.added`,
        label: `New session: ${ns.title}`,
        oldValue: 'None',
        newValue: `${ns.startTime}–${ns.endTime} · ${ns.room}`,
        segmentId: ns.id,
        visibility: 'everyone',
        isMajor: true,
      });
      continue;
    }
    if (ps.title !== ns.title) {
      diffs.push({
        fieldKey: `seg.${ns.id}.title`,
        label: 'Session title',
        oldValue: ps.title,
        newValue: ns.title,
        segmentId: ns.id,
        segmentField: 'title',
        visibility: 'everyone',
      });
    }
    if (ps.room !== ns.room) {
      diffs.push({
        fieldKey: `seg.${ns.id}.room`,
        label: `${ns.title} room`,
        oldValue: ps.room,
        newValue: ns.room,
        segmentId: ns.id,
        segmentField: 'room',
        visibility: 'everyone',
        isMajor: false,
      });
    }
    if (ps.startTime !== ns.startTime) {
      const shifted = diffMinutesAbs(ps.startTime, ns.startTime);
      diffs.push({
        fieldKey: `seg.${ns.id}.startTime`,
        label: `${ns.title} start time`,
        oldValue: ps.startTime,
        newValue: ns.startTime,
        segmentId: ns.id,
        segmentField: 'startTime',
        visibility: 'everyone',
        isMajor: shifted > 15,
      });
    }
    if (ps.endTime !== ns.endTime) {
      const shifted = diffMinutesAbs(ps.endTime, ns.endTime);
      diffs.push({
        fieldKey: `seg.${ns.id}.endTime`,
        label: `${ns.title} end time`,
        oldValue: ps.endTime,
        newValue: ns.endTime,
        segmentId: ns.id,
        segmentField: 'endTime',
        visibility: 'everyone',
        isMajor: shifted > 15,
      });
    }
    if ((ps.speaker ?? '') !== (ns.speaker ?? '')) {
      diffs.push({
        fieldKey: `seg.${ns.id}.speaker`,
        label: `${ns.title} speaker`,
        oldValue: ps.speaker || 'TBA',
        newValue: ns.speaker || 'TBA',
        segmentId: ns.id,
        segmentField: 'speaker',
        visibility: 'everyone',
      });
    }
    if (ps.techNotes !== ns.techNotes) {
      diffs.push({
        fieldKey: `seg.${ns.id}.techNotes`,
        label: `${ns.title} tech notes`,
        oldValue: 'Previous notes',
        newValue: 'Tech notes updated — check Schedule (staff only)',
        segmentId: ns.id,
        visibility: 'staff',
      });
    }
  }

  for (const ps of prev.segments) {
    if (!nextSegs.has(ps.id)) {
      diffs.push({
        fieldKey: `seg.${ps.id}.removed`,
        label: `Removed session: ${ps.title}`,
        oldValue: `${ps.startTime}–${ps.endTime} · ${ps.room}`,
        newValue: 'Cancelled / removed',
        segmentId: ps.id,
        visibility: 'everyone',
        isMajor: true,
      });
    }
  }

  return diffs;
}

export function groupDiffsByVisibility(
  diffs: EventChangeDiff[],
): Record<FieldVisibility, EventChangeDiff[]> {
  return {
    everyone: diffs.filter((d) => d.visibility === 'everyone'),
    checked_in: diffs.filter((d) => d.visibility === 'checked_in'),
    staff: diffs.filter((d) => d.visibility === 'staff'),
  };
}

export function visibilityToAudience(vis: FieldVisibility): EventUpdateAudience {
  if (vis === 'checked_in') return 'checked_in_and_staff';
  if (vis === 'staff') return 'staff';
  return 'everyone';
}

export function inferUpdateType(diffs: EventChangeDiff[]): EventUpdateType {
  if (diffs.some((d) => d.fieldKey.endsWith('.removed'))) return 'cancellation';
  if (diffs.every((d) => d.segmentField === 'room')) return 'room_change';
  if (diffs.some((d) => d.segmentId)) return 'schedule_change';
  return 'general_notice';
}

export function mergeBatchDiffs(
  existing: EventChangeDiff[],
  incoming: EventChangeDiff[],
): EventChangeDiff[] {
  const byKey = new Map<string, EventChangeDiff>();
  for (const d of existing) {
    byKey.set(d.fieldKey, { ...d });
  }
  for (const d of incoming) {
    const prev = byKey.get(d.fieldKey);
    if (!prev) {
      byKey.set(d.fieldKey, { ...d });
    } else {
      const merged: EventChangeDiff = {
        ...d,
        oldValue: prev.oldValue,
        newValue: d.newValue,
        isMajor: Boolean(prev.isMajor || d.isMajor),
      };
      // If a non-secret field reverted back to its original value within the batch window, drop it
      if (!merged.isSecret && merged.oldValue === merged.newValue) {
        byKey.delete(d.fieldKey);
      } else {
        byKey.set(d.fieldKey, merged);
      }
    }
  }
  return Array.from(byKey.values());
}

export function buildEventUpdateSummary(diffs: EventChangeDiff[]): string {
  if (diffs.length === 0) return 'Event information updated.';
  const wifiOnly = diffs.length === 1 && diffs[0].fieldKey === 'event.wifi';
  if (wifiOnly) {
    return 'Wi-Fi details were updated — open the app (checked-in only)';
  }
  if (diffs.some((d) => d.fieldKey === 'event.wifi') && diffs.every((d) => d.isSecret)) {
    return 'Wi-Fi details were updated — open the app (checked-in only)';
  }

  const first = diffs[0];
  if (diffs.length === 1) {
    if (first.isSecret) return first.newValue;
    if (first.fieldKey.endsWith('.removed')) {
      return `Schedule change: ${first.label.replace(/^Removed session:\s*/, '')} was cancelled/removed.`;
    }
    if (first.segmentField === 'room') {
      return `Room change: ${first.label.replace(/ room$/, '')} is now in ${first.newValue} (was ${first.oldValue}).`;
    }
    if (first.segmentField === 'startTime' || first.segmentField === 'endTime') {
      return `Schedule change: ${first.label} is now ${first.newValue} (was ${first.oldValue}).`;
    }
    return `Event update: ${first.label} changed from ${first.oldValue} to ${first.newValue}.`;
  }

  const segDiff = diffs.find((d) => d.segmentId);
  if (segDiff) {
    const segName = segDiff.label
      .replace(/ (room|start time|end time|speaker|tech notes)$/, '')
      .replace(/^(Removed|New) session:\s*/, '');
    return `Schedule update (${diffs.length} changes): ${segName} and other details were updated.`;
  }
  return `Event update: ${diffs.length} items updated (${diffs.map((d) => d.label).slice(0, 3).join(', ')}).`;
}

export function formatEventUpdateBodyLines(
  update: Pick<EventUpdate, 'summary' | 'changes' | 'updatedAt'>,
  changedAtDisplay: string,
): string {
  const lines: string[] = [update.summary];
  if (update.changes.length > 0) {
    lines.push('');
    lines.push('Changes:');
    for (const c of update.changes) {
      if (c.isSecret) {
        lines.push(`• ${c.label}: ${c.newValue}`);
      } else {
        lines.push(`• ${c.label}: ${c.oldValue} → ${c.newValue}`);
      }
    }
  }
  lines.push('');
  lines.push(`Updated: ${changedAtDisplay} (Asia/Manila)`);
  lines.push('Link: Open schedule in Companion');
  return lines.join('\n');
}

export function buildSimulatedEmailBody(params: {
  eventName: string;
  update: Pick<EventUpdate, 'summary' | 'changes' | 'updatedAt'>;
  changedAtDisplay: string;
  privacyContactEmail: string;
}): string {
  const core = formatEventUpdateBodyLines(params.update, params.changedAtDisplay);
  return [
    core,
    '',
    '---',
    `You received this essential event update email because you are registered for ${params.eventName}.`,
    'Schedule and major event-change emails are required service updates and cannot be turned off.',
    `Privacy contact (DPO): ${params.privacyContactEmail || 'dpo@example.edu'}`,
  ].join('\n');
}

export function isScheduleChangeRequest(rawText: string): boolean {
  const q = rawText.toLowerCase();
  return /\b(move|reschedule|shift|delay|postpone|cancel|change\s+(?:the\s+)?(?:room|venue|time|schedule|date|keynote|panel|workshop|session|segment)|push\s+back)\b/.test(
    q,
  );
}

export function isWhatChangedQuestion(rawText: string): boolean {
  const q = rawText.toLowerCase();
  return /\b(what changed|what'?s changed|any changes|any updates|schedule changes?|event updates?|latest updates?|what was updated|ano(?:'ng| ang)?\s+nagbago|may bago)\b/.test(
    q,
  );
}

export function canUserSeeEventUpdate(
  update: EventUpdate,
  user: { id: string; role: string; committee?: string },
  isCheckedIn: boolean,
): boolean {
  if (update.status !== 'sent') return false;
  if (user.role === 'overall_head') return true;
  if (update.recipientIds.includes(user.id)) return true;
  if (update.audience === 'everyone') return true;
  if (update.audience === 'participants') return user.role === 'participant';
  if (update.audience === 'staff') return user.role !== 'participant';
  if (update.audience === 'checked_in_and_staff') return user.role !== 'participant' || isCheckedIn;
  if (update.audience === 'committee') return Boolean(update.audienceCommittee && user.committee === update.audienceCommittee);
  return false;
}

export const UPDATE_TYPE_LABEL: Record<EventUpdateType, string> = {
  schedule_change: 'Schedule change',
  delay: 'Delay',
  room_change: 'Room change',
  cancellation: 'Cancellation',
  general_notice: 'General notice',
  advisory: 'Weather / emergency advisory',
};

export const UPDATE_AUDIENCE_LABEL: Record<EventUpdateAudience, string> = {
  everyone: 'Everyone (participants + staff)',
  participants: 'All participants',
  staff: 'Staff only',
  committee: 'One committee',
  checked_in_and_staff: 'Checked-in participants + staff',
};
