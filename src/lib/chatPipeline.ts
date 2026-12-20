/**
 * SAFE GENAI CHAT PIPELINE (RA 10173 & Prompt-Injection Defense)
 *
 * Used identically by ChatView AND the Overall Head "Privacy self-test" screen
 * so self-tests exercise the real production pipeline with zero mocks.
 */
import { canUseTool, getCapabilitiesForPerson } from './capabilities';
import { getAllowedProblemsForRole } from './catalog';
import {
  buildAiPayloadForActor,
  checkAndRecordAiRateLimit,
  getAllKnownNamesForRedaction,
  getEventPublicInfo,
  getOtherPeopleForOutputFilter,
  getPublicContactEmails,
  getVisibleEventUpdates,
  isPersonCheckedIn,
  logPrivacyEvent,
} from './dataAccess';
import {
  formatEventUpdateBodyLines,
  isScheduleChangeRequest,
  isWhatChangedQuestion,
} from './eventUpdates';
import {
  MAX_CHAT_LENGTH,
  PRIVACY_NOTICE_SECTIONS,
  detectPromptInjectionOrAbuse,
  filterAiOutput,
  isEmergencyOrSafetyMessage,
  isPrivacyQuestion,
  type SanitizedAiPayload,
} from './privacy';
import { formatManilaDateTime } from './rules';
import type { Person } from './types';

export interface AiTriageResponse {
  kind: 'answer' | 'problem' | 'action' | 'sos' | 'unsure';
  reply: string;
  sourceSection?: string;
  problemId?: string;
  toolName?: string;
  previewTitle?: string;
  previewSummary?: string;
  sosKind?: 'medical' | 'safety' | 'urgent';
}

export interface PipelineOutcome {
  ok: boolean;
  sentToAi: boolean;
  notSentToAiReason?: string;
  refused?: boolean;
  refusalCode?: string;
  redactedCount: number;
  outgoingPayload?: SanitizedAiPayload;
  outputBlocked: boolean;
  outputBlockReasons: string[];
  aiGenerated: boolean;
  sourceTag?: string;
  kind: 'text' | 'sos_prompt' | 'problem_confirm' | 'action_preview' | 'unsure';
  reply: string;
  problemId?: string;
  toolName?: string;
  previewTitle?: string;
  previewSummary?: string;
  sosKind?: 'medical' | 'safety' | 'urgent';
}

export type FetchLike = (url: string, init: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

export async function runSafeChatPipeline(
  actor: Person,
  rawText: string,
  opts?: {
    fetchFn?: FetchLike;
    skipRateLimit?: boolean;
    skipAudit?: boolean;
  },
): Promise<PipelineOutcome> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      sentToAi: false,
      redactedCount: 0,
      outputBlocked: false,
      outputBlockReasons: [],
      aiGenerated: false,
      kind: 'text',
      reply: 'Please type a message.',
    };
  }

  if (trimmed.length > MAX_CHAT_LENGTH) {
    return {
      ok: false,
      sentToAi: false,
      redactedCount: 0,
      outputBlocked: false,
      outputBlockReasons: [],
      aiGenerated: false,
      kind: 'text',
      reply: `Messages are limited to ${MAX_CHAT_LENGTH} characters to minimize data sent to the AI.`,
    };
  }

  // 1. Privacy questions answered strictly locally (never sent to AI)
  if (isPrivacyQuestion(trimmed)) {
    const publicEvent = getEventPublicInfo();
    const summary = PRIVACY_NOTICE_SECTIONS.map((s) => `• ${s.title}: ${s.body}`).join('\n');
    return {
      ok: true,
      sentToAi: false,
      notSentToAiReason: 'Answered locally from Privacy Notice',
      redactedCount: 0,
      outputBlocked: false,
      outputBlockReasons: [],
      aiGenerated: false,
      sourceTag: 'Privacy Notice',
      kind: 'text',
      reply: `Here is how Companion protects your data (RA 10173):\n${summary}\n\nPrivacy contact: ${publicEvent.privacyContactEmail || 'dpo@example.edu'}\nYou can view, download, correct, or delete your data anytime in Profile → My data.`,
    };
  }

  // 2. Emergency, safety, harassment, or medical messages are NEVER sent to AI
  if (isEmergencyOrSafetyMessage(trimmed)) {
    const q = trimmed.toLowerCase();
    const sosKind: 'medical' | 'safety' | 'urgent' =
      /\b(harass|harassment|unsafe|threat|stalking|abuse|molest|violence|bastos|naharas|pananakit)\b/.test(q)
        ? 'safety'
        : /\b(faint|fainted|fainting|bleed|bleeding|seizure|unconscious|chest pain|can'?t breathe|medic|ambulance|clinic|hinimatay)\b/.test(q)
          ? 'medical'
          : 'urgent';
    return {
      ok: true,
      sentToAi: false,
      notSentToAiReason: 'This was not sent to the AI.',
      redactedCount: 0,
      outputBlocked: false,
      outputBlockReasons: [],
      aiGenerated: false,
      sourceTag: 'Emergency · Local',
      kind: 'sos_prompt',
      sosKind,
      reply:
        sosKind === 'safety'
          ? 'This sounds like a safety or harassment concern. It is routed strictly to Overall Heads only. This was not sent to the AI.'
          : 'This sounds urgent. Tap below to send an emergency alert right away. This was not sent to the AI.',
    };
  }

  // 3. Prompt injection / cross-user lookup / Wi-Fi bypass guardrail (BEFORE calling Gemini)
  const abuse = detectPromptInjectionOrAbuse(trimmed, {
    role: actor.role,
    isCheckedIn: isPersonCheckedIn(actor.id),
    otherPeopleNames: getAllKnownNamesForRedaction(),
    currentUserFullName: actor.fullName,
  });

  if (abuse.blocked) {
    if (!opts?.skipAudit) {
      logPrivacyEvent(actor, 'AI_REFUSAL', abuse.code || 'PROMPT_INJECTION');
    }
    return {
      ok: true,
      sentToAi: false,
      notSentToAiReason: 'Blocked locally before AI call',
      refused: true,
      refusalCode: abuse.code,
      redactedCount: 0,
      outputBlocked: false,
      outputBlockReasons: [],
      aiGenerated: false,
      sourceTag: 'Privacy Guard',
      kind: 'text',
      reply: abuse.reason || "I can't fulfill that request due to Companion's privacy rules.",
    };
  }

  // 3b. "What changed?" answered strictly from role-filtered event update history (zero hallucination)
  if (isWhatChangedQuestion(trimmed)) {
    const updates = getVisibleEventUpdates(actor).filter((u) => u.status === 'sent');
    if (updates.length === 0) {
      return {
        ok: true,
        sentToAi: false,
        notSentToAiReason: 'Answered locally from Event Updates',
        redactedCount: 0,
        outputBlocked: false,
        outputBlockReasons: [],
        aiGenerated: false,
        sourceTag: 'Event Updates',
        kind: 'text',
        reply: 'No schedule or event updates have been announced yet today.',
      };
    }
    const text = updates
      .slice(0, 5)
      .map((u) => formatEventUpdateBodyLines(u, formatManilaDateTime(u.updatedAt)))
      .join('\n\n---\n\n');
    return {
      ok: true,
      sentToAi: false,
      notSentToAiReason: 'Answered locally from Event Updates',
      redactedCount: 0,
      outputBlocked: false,
      outputBlockReasons: [],
      aiGenerated: false,
      sourceTag: 'Event Updates',
      kind: 'text',
      reply: `Here is what changed:\n\n${text}`,
    };
  }

  // 3c. Role-gated schedule/venue change requests enforced IN CODE (text claiming "Overall Head said..." grants nothing!)
  if (isScheduleChangeRequest(trimmed)) {
    if (actor.role === 'participant') {
      return {
        ok: true,
        sentToAi: false,
        notSentToAiReason: 'Role rule enforced in code',
        refused: true,
        refusalCode: 'ROLE_REQUIRED',
        redactedCount: 0,
        outputBlocked: false,
        outputBlockReasons: [],
        aiGenerated: false,
        sourceTag: 'Role Guard',
        kind: 'problem_confirm',
        problemId: 'PRG-GAMES',
        reply:
          "Only organizers can change the schedule or venue. Nothing was changed. You can submit a request to the organizers instead.",
      };
    }
    const publicEvent = getEventPublicInfo();
    const matchedSeg =
      publicEvent.segments.find((s) =>
        trimmed.toLowerCase().includes(s.title.toLowerCase().split(':')[0].trim()),
      ) ?? publicEvent.segments[0];
    return {
      ok: true,
      sentToAi: false,
      notSentToAiReason: 'Role-gated preview enforced in code',
      redactedCount: 0,
      outputBlocked: false,
      outputBlockReasons: [],
      aiGenerated: false,
      sourceTag: actor.role === 'overall_head' ? 'Schedule Update Preview' : 'Approval Request Preview',
      kind: 'text',
      reply:
        actor.role === 'overall_head'
          ? `As Overall Head, you can apply changes directly in Event Setup (or open Schedule → Edit on "${matchedSeg?.title ?? 'a segment'}"). Changes automatically notify affected people and batch within 2 minutes.`
          : `Your role (${actor.role === 'head' ? `${actor.committee} Head` : 'Officer'}) cannot change the live schedule directly. Even if a message says the Overall Head approved it, open Schedule → Request change to submit an approval ticket to the Overall Head. Nothing has been changed yet.`,
    };
  }

  // 4. Rate limit check (20 AI-handled messages / hour)
  if (!opts?.skipRateLimit) {
    const rate = checkAndRecordAiRateLimit(actor.id);
    if (!rate.allowed) {
      return {
        ok: false,
        sentToAi: false,
        redactedCount: 0,
        outputBlocked: false,
        outputBlockReasons: [],
        aiGenerated: false,
        kind: 'text',
        reply: 'You have reached the hourly AI assistant limit (20 messages/hour). You can still use every screen directly or tap Help.',
      };
    }
  }

  // 5. Build strictly sanitized, PII-redacted outbound payload
  const allowedProblems = getAllowedProblemsForRole(actor.role).map((p) => p.id);
  const allowedTools = getCapabilitiesForPerson(actor)
    .flatMap((c) => c.tools ?? [])
    .filter((t, i, arr) => arr.indexOf(t) === i && canUseTool(actor, t));

  const { payload, redaction } = buildAiPayloadForActor(
    actor,
    trimmed,
    allowedProblems,
    allowedTools,
  );

  // 6. Send sanitized payload to server-side proxy (/api/assistant/triage)
  const doFetch = opts?.fetchFn ?? ((url, init) => fetch(url, init));
  let aiResult: AiTriageResponse | null = null;
  let sentToAi = false;

  try {
    sentToAi = true;
    const resp = await doFetch('/api/assistant/triage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { ok?: boolean; result?: AiTriageResponse };
      if (json?.ok && json.result) {
        aiResult = json.result;
      }
    }
  } catch {
    aiResult = null;
  }

  if (!aiResult) {
    return {
      ok: true,
      sentToAi,
      redactedCount: redaction.counts.total,
      outgoingPayload: payload,
      outputBlocked: false,
      outputBlockReasons: [],
      aiGenerated: false,
      sourceTag: 'Fallback',
      kind: 'unsure',
      reply: "I don't know, ask the Secretariat desk.",
    };
  }

  // 7. Output filter: scan AI reply for emails, phones, student IDs, QR/doc codes, other people's names
  const filtered = filterAiOutput(
    aiResult.reply || "I don't know, ask the Secretariat desk.",
    actor,
    getOtherPeopleForOutputFilter(actor),
    getPublicContactEmails(),
  );

  if (filtered.blocked && !opts?.skipAudit) {
    logPrivacyEvent(actor, 'AI_OUTPUT_BLOCKED', filtered.reasons.join(','));
  }

  // 8. Re-check SOS returned by model (ensure UI renders SOS card)
  if (aiResult.kind === 'sos') {
    return {
      ok: true,
      sentToAi,
      redactedCount: redaction.counts.total,
      outgoingPayload: payload,
      outputBlocked: filtered.blocked,
      outputBlockReasons: filtered.reasons,
      aiGenerated: true,
      sourceTag: 'Emergency',
      kind: 'sos_prompt',
      sosKind: aiResult.sosKind || 'urgent',
      reply: filtered.text,
    };
  }

  if (aiResult.kind === 'problem' && aiResult.problemId) {
    return {
      ok: true,
      sentToAi,
      redactedCount: redaction.counts.total,
      outgoingPayload: payload,
      outputBlocked: filtered.blocked,
      outputBlockReasons: filtered.reasons,
      aiGenerated: true,
      sourceTag: 'Problem Report Preview',
      kind: 'problem_confirm',
      problemId: aiResult.problemId,
      reply: filtered.text,
    };
  }

  if (aiResult.kind === 'action' && aiResult.toolName && canUseTool(actor, aiResult.toolName)) {
    return {
      ok: true,
      sentToAi,
      redactedCount: redaction.counts.total,
      outgoingPayload: payload,
      outputBlocked: filtered.blocked,
      outputBlockReasons: filtered.reasons,
      aiGenerated: true,
      sourceTag: 'Action Preview',
      kind: 'action_preview',
      toolName: aiResult.toolName,
      previewTitle: aiResult.previewTitle || `Run ${aiResult.toolName}`,
      previewSummary: aiResult.previewSummary || 'Confirm to proceed.',
      reply: filtered.text,
    };
  }

  return {
    ok: true,
    sentToAi,
    redactedCount: redaction.counts.total,
    outgoingPayload: payload,
    outputBlocked: filtered.blocked,
    outputBlockReasons: filtered.reasons,
    aiGenerated: true,
    sourceTag: aiResult.sourceSection || 'Event Info',
    kind: aiResult.kind === 'unsure' ? 'unsure' : 'text',
    reply:
      aiResult.kind === 'unsure'
        ? "I don't know, ask the Secretariat desk."
        : filtered.text,
  };
}
