import { canUseTool } from './capabilities';
import {
  cancelMyRegistration,
  claimTicket,
  completeTicket,
  decideApproval,
  getAttendanceStats,
  getEventPublicInfo,
  getEventReportSummary,
  getGuests,
  getMyOwnTickets,
  getMyQrString,
  getPendingApprovals,
  getVisibleBudgets,
  getVisibleEventUpdates,
  getVisibleTickets,
  getWifiCredentials,
  isPersonCheckedIn,
  issueCertificate,
  issueProofOfAttendance,
  requestOrApplyScheduleChange,
  updateGuestStatus,
} from './dataAccess';
import type { Person, ScreenId } from './types';

export interface ToolExecutionResult {
  ok: boolean;
  summary: string;
  navigateTo?: ScreenId;
  prefill?: { problemId?: string; description?: string; sosKind?: 'medical' | 'safety' | 'urgent'; openExcuse?: boolean };
  data?: unknown;
}

export async function executeAssistantTool(
  actor: Person,
  toolName: string,
  args: Record<string, unknown> = {},
): Promise<ToolExecutionResult> {
  if (!canUseTool(actor, toolName)) {
    return {
      ok: false,
      summary: 'Not allowed. Your current role does not have access to this action.',
    };
  }

  const publicEvent = getEventPublicInfo();
  const checkedIn = isPersonCheckedIn(actor.id);

  switch (toolName) {
    case 'getSchedule': {
      const lines = publicEvent.segments.map((s) => `${s.startTime}–${s.endTime}: ${s.title} (${s.room})`);
      return {
        ok: true,
        summary: `Schedule for ${publicEvent.name}:\n${lines.join('\n')}`,
        navigateTo: 'schedule',
      };
    }

    case 'getEventInfo': {
      const section = String(args.section ?? 'venue').toLowerCase();
      if (section === 'wifi') {
        const wifi = getWifiCredentials(actor);
        if (!wifi.ok) {
          return {
            ok: false,
            summary: wifi.error || 'Wi-Fi details are only available to staff and checked-in participants.',
          };
        }
        return {
          ok: true,
          summary: `Wi-Fi: ${wifi.ssid} · Password: ${wifi.password}`,
          navigateTo: 'info',
        };
      }
      if (section === 'facilities') {
        return {
          ok: true,
          summary: publicEvent.facilities.map((f) => `${f.name}: ${f.location}`).join('\n'),
          navigateTo: 'info',
        };
      }
      if (section === 'dress') {
        return { ok: true, summary: publicEvent.dressCode, navigateTo: 'info' };
      }
      return {
        ok: true,
        summary: `${publicEvent.venueName} — ${publicEvent.venueAddress}`,
        navigateTo: 'info',
      };
    }

    case 'getMyRegistration':
      return {
        ok: true,
        summary: `${actor.fullName} · Status: ${actor.registrationStatus} · ${checkedIn ? 'Checked in' : 'Not yet checked in'}.`,
        navigateTo: 'profile',
      };

    case 'getMyQr': {
      if (actor.registrationStatus === 'cancelled') {
        return { ok: false, summary: 'Your registration is cancelled, so your QR code is invalid.' };
      }
      const qr = await getMyQrString(actor);
      return {
        ok: true,
        summary: `Opened your signed QR pass (${qr.slice(0, 18)}…). Show it at the Secretariat desk.`,
        navigateTo: 'qr',
        data: { qr },
      };
    }

    case 'cancelMyRegistration': {
      const res = cancelMyRegistration(actor);
      return res.ok
        ? {
            ok: true,
            summary: 'Your registration has been cancelled, your QR code is now invalid, and personal data deletion is scheduled under our retention policy.',
            navigateTo: 'profile',
          }
        : { ok: false, summary: res.error || 'Could not cancel registration.' };
    }

    case 'listMyTickets': {
      const mine = getMyOwnTickets(actor);
      if (mine.length === 0) {
        return { ok: true, summary: 'You have no submitted tickets yet.', navigateTo: actor.role === 'participant' ? 'my_tickets' : 'tickets' };
      }
      const lines = mine.slice(0, 8).map((t) => `${t.number} · ${t.status} · ${t.overallHeadOnly ? 'Confidential report' : t.title}`);
      return {
        ok: true,
        summary: `Your tickets (${mine.length}):\n${lines.join('\n')}`,
        navigateTo: actor.role === 'participant' ? 'my_tickets' : 'tickets',
      };
    }

    case 'startReport':
      return {
        ok: true,
        summary: 'Opening the problem report form.',
        navigateTo: 'report',
        prefill: {
          problemId: args.problemId ? String(args.problemId) : undefined,
          description: args.prefill ? String(args.prefill) : undefined,
        },
      };

    case 'startSos':
      return {
        ok: true,
        summary: 'Opening the emergency SOS card.',
        prefill: {
          sosKind: (args.kind as 'medical' | 'safety' | 'urgent') || 'medical',
        },
      };

    case 'requestProof': {
      const res = await issueProofOfAttendance(actor);
      if (!res.ok) return { ok: false, summary: res.error || 'Cannot generate proof.' };
      return {
        ok: true,
        summary: `Proof of Attendance ready (${res.doc?.ref}). Opening Documents.`,
        navigateTo: 'documents',
        data: res.doc,
      };
    }

    case 'requestCertificate': {
      const res = await issueCertificate(actor);
      if (!res.ok) return { ok: false, summary: res.error || 'Cannot generate certificate.' };
      return {
        ok: true,
        summary: `Certificate ready (${res.doc?.ref}). Opening Documents.`,
        navigateTo: 'documents',
        data: res.doc,
      };
    }

    case 'startExcuseRequest':
      return {
        ok: true,
        summary: 'Opening Documents → Excuse Letter form.',
        navigateTo: 'documents',
        prefill: { openExcuse: true },
      };

    case 'getContacts': {
      const lines = publicEvent.contacts.map((c) => `${c.committee}: ${c.location} (${c.email})`);
      return { ok: true, summary: lines.join('\n'), navigateTo: 'info' };
    }

    case 'getFeedbackLink':
      return { ok: true, summary: `Feedback form: ${publicEvent.feedbackUrl}`, navigateTo: 'info' };

    case 'listCommitteeTickets': {
      // Uses dataAccess.getVisibleTickets — hides safety reports AND excuse letters from officers!
      const visible = getVisibleTickets(actor).filter(
        (t) => t.status !== 'DONE' && t.status !== 'APPROVED' && t.status !== 'REJECTED',
      );
      if (visible.length === 0) {
        return { ok: true, summary: 'No open tickets visible for your committee right now.', navigateTo: 'tickets' };
      }
      const lines = visible.slice(0, 8).map((t) => `${t.number} · ${t.priority} · ${t.status} · ${t.title}`);
      return {
        ok: true,
        summary: `Open tickets (${visible.length}):\n${lines.join('\n')}`,
        navigateTo: 'tickets',
      };
    }

    case 'claimTicket': {
      const id = String(args.ticketId ?? '');
      const res = claimTicket(actor, id);
      return res.ok
        ? { ok: true, summary: 'Ticket claimed.', navigateTo: 'tickets' }
        : { ok: false, summary: res.error || 'Could not claim ticket.' };
    }

    case 'completeTicket': {
      const id = String(args.ticketId ?? '');
      const res = completeTicket(actor, id, args.note ? String(args.note) : undefined);
      return res.ok
        ? { ok: true, summary: 'Ticket marked done.', navigateTo: 'tickets' }
        : { ok: false, summary: res.error || 'Could not complete ticket.' };
    }

    case 'listApprovals': {
      const pending = getPendingApprovals(actor);
      if (pending.length === 0) {
        return { ok: true, summary: 'No pending approvals in your inbox.', navigateTo: 'approvals' };
      }
      const lines = pending.map((t) => `${t.number} · ${t.ownerCommittee || 'OH'} · ${t.title}`);
      return {
        ok: true,
        summary: `Pending approvals (${pending.length}):\n${lines.join('\n')}`,
        navigateTo: 'approvals',
      };
    }

    case 'decideApproval': {
      const res = await decideApproval(
        actor,
        String(args.ticketId ?? ''),
        args.decision === 'APPROVED' ? 'APPROVED' : 'REJECTED',
        String(args.reason ?? ''),
      );
      return res.ok
        ? { ok: true, summary: 'Approval decision recorded.', navigateTo: 'approvals' }
        : { ok: false, summary: res.error || 'Could not decide approval.' };
    }

    case 'getAttendanceStats': {
      if (args.openScan) {
        return { ok: true, summary: 'Opening QR Scanner.', navigateTo: 'scan' };
      }
      const stats = getAttendanceStats();
      return {
        ok: true,
        summary: `Attendance: ${stats.checkedIn} / ${stats.registered} checked in (${stats.rate}%). Cancelled: ${stats.cancelled}.`,
        navigateTo: 'attendees',
      };
    }

    case 'listGuests': {
      const guests = getGuests(actor);
      const lines = guests.map((g) => `${g.name} (${g.type}) · ${g.status}`);
      return {
        ok: true,
        summary: `Guests (${guests.length}):\n${lines.join('\n')}`,
        navigateTo: 'guests',
      };
    }

    case 'markGuestArrived': {
      const res = updateGuestStatus(actor, String(args.guestId ?? ''), 'arrived');
      return res.ok
        ? { ok: true, summary: 'Guest marked arrived and assigned officer notified.', navigateTo: 'guests' }
        : { ok: false, summary: res.error || 'Could not update guest.' };
    }

    case 'draftBlast':
      return { ok: true, summary: 'Opening the announcement composer.', navigateTo: 'blasts' };

    case 'getBudget': {
      const budgets = getVisibleBudgets(actor);
      if (budgets.length === 0) {
        return { ok: false, summary: 'Not allowed to view budgets.' };
      }
      const lines = budgets.map(
        (b) => `${b.committee}: PHP ${b.left.toLocaleString()} left (spent ${b.spent.toLocaleString()} of ${b.allocated.toLocaleString()})`,
      );
      return { ok: true, summary: lines.join('\n'), navigateTo: 'finance' };
    }

    case 'buildEventReport': {
      const rep = getEventReportSummary(actor);
      if (!rep) return { ok: false, summary: 'Not allowed to view event report.' };
      return {
        ok: true,
        summary: `Event report (no names): ${rep.attendance.checkedIn}/${rep.attendance.registered} checked in (${rep.attendance.rate}%), ${rep.ticketsTotal} operational tickets, ${rep.incidentsCount} operational incidents, ${rep.blastsSent} blasts sent.`,
        navigateTo: 'event_report',
      };
    }

    case 'whatChanged': {
      const updates = getVisibleEventUpdates(actor).filter((u) => u.status === 'sent');
      if (updates.length === 0) {
        return {
          ok: true,
          summary: 'No schedule or event updates have been announced yet.',
          navigateTo: 'schedule',
        };
      }
      const lines = updates.slice(0, 5).map((u) => `• ${u.summary}`);
      return {
        ok: true,
        summary: `Recent event updates:\n${lines.join('\n')}`,
        navigateTo: 'schedule',
      };
    }

    case 'changeSchedule': {
      const res = requestOrApplyScheduleChange(actor, {
        segmentId: String(args.segmentId ?? ''),
        newStartTime: args.newStartTime ? String(args.newStartTime) : undefined,
        newEndTime: args.newEndTime ? String(args.newEndTime) : undefined,
        newRoom: args.newRoom ? String(args.newRoom) : undefined,
        newTitle: args.newTitle ? String(args.newTitle) : undefined,
        reason: String(args.reason ?? 'Requested via assistant.'),
        source: 'assistant',
      });
      if (!res.ok) {
        return {
          ok: false,
          summary: res.error || 'Could not change the schedule.',
          navigateTo: res.needsRequestOption ? 'report' : undefined,
        };
      }
      if (res.applied) {
        return {
          ok: true,
          summary: `Updated! ${res.summary ?? 'Schedule updated.'} Notified ${res.notifiedCount ?? 0} people.`,
          navigateTo: 'schedule',
        };
      }
      return {
        ok: true,
        summary: res.summary || 'Approval request sent to Overall Head. Schedule has not changed yet.',
        navigateTo: 'approvals',
      };
    }

    default:
      return { ok: false, summary: `Unknown tool: ${toolName}` };
  }
}
