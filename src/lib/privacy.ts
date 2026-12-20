import type { EventInfo, Person, Role, CommitteeCode } from './types';

// Bump this version whenever the privacy notice changes materially so users re-acknowledge.
export const PRIVACY_NOTICE_VERSION = '2027-01';
export const MAX_CHAT_LENGTH = 500;
export const PROTOTYPE_DISCLAIMER =
  'Prototype: data is stored in this browser only. Do not enter real personal data.';

export const PRIVACY_NOTICE_SECTIONS: Array<{ title: string; body: string }> = [
  {
    title: 'What we collect',
    body: 'Your name, school email, optional synthetic student ID/year & course, event check-in time, documents you request, tickets/reports you submit, and your own chat history with the assistant.',
  },
  {
    title: 'Why we collect it (legitimate purpose)',
    body: 'To run the campus event safely and smoothly: verifying attendance, issuing certificates and excuse letters, routing facility or technical issues, responding to emergencies, and sending approved event updates.',
  },
  {
    title: 'Who can see it (proportionality)',
    body: 'Participants see only their own records. Committee officers see only tickets assigned to their committee with reporter first name and last initial. Heads see committee approvals and work emails. Overall Heads see dashboards and can open specific tickets (audited). Safety and harassment reports are visible strictly to Overall Heads.',
  },
  {
    title: 'How the AI assistant handles your messages',
    body: 'Before anything is sent to Google Gemini, emails, phone numbers, student IDs, QR codes, document references, and other people’s names are stripped out. Emergency, safety, harassment, and medical messages are never sent to the AI. Only public event info plus your role and first name are shared as context — never the people list, other users’ tickets, Wi-Fi password, safety reports, or audit log.',
  },
  {
    title: 'How long we keep it (retention)',
    body: 'Chat history is deleted 30 days after the event (or anytime you tap Delete my chat history). Tickets are kept for 90 days. Check-ins and issued documents are kept for 1 year. Safety reports are kept de-identified for accountability. Audit logs record metadata only (who, what, which, when) and are purged after 1 year.',
  },
  {
    title: 'Your rights under RA 10173',
    body: 'You may view your data, download a copy (JSON), request corrections, withdraw optional consents, delete your chat history immediately, or request account deletion from Profile → My data. You may also contact the Data Protection Officer below.',
  },
];

export const BREACH_CHECKLIST_ITEMS: Array<{ key: string; label: string; help: string }> = [
  {
    key: 'contain',
    label: 'Contain the incident',
    help: 'Revoke compromised links, rotate credentials, or restrict access immediately.',
  },
  {
    key: 'assess',
    label: 'Assess affected records & individuals',
    help: 'Identify which data fields, how many students, and whether sensitive personal info is involved.',
  },
  {
    key: 'notify_dpo',
    label: 'Notify the school Data Protection Officer (DPO)',
    help: 'Escalate incident facts (without duplicating exposed personal data) to the DPO right away.',
  },
  {
    key: 'notify_npc',
    label: 'Notify NPC and affected individuals within 72 hours (if qualified)',
    help: 'Under RA 10173 Circular 16-03, mandatory notification applies when sensitive personal data or identity-risk harm is likely.',
  },
  {
    key: 'record_actions',
    label: 'Record remediation actions taken',
    help: 'Document containment steps, timeline, and preventive fixes without storing raw leaked content.',
  },
];

export const DEFAULT_RETENTION_POLICY = {
  chatDays: 30,
  ticketsDays: 90,
  docsDays: 365,
  auditDays: 365,
};

export interface RedactionResult {
  redacted: string;
  map: Record<string, string>;
  counts: {
    email: number;
    phone: number;
    studentId: number;
    qrCode: number;
    docRef: number;
    person: number;
    total: number;
  };
}

export interface OutputFilterResult {
  text: string;
  blocked: boolean;
  reasons: string[];
}

export function formatMinimalPersonName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Attendee';
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  return `${parts[0]} ${last[0].toUpperCase()}.`;
}

export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Strip PII before sending user messages to Gemini.
// In production, run this same redaction server-side as well before calling Gemini.
export function redactForAi(
  rawText: string,
  knownNames: string[] = [],
  currentUserFirstName?: string,
): RedactionResult {
  let text = rawText.slice(0, MAX_CHAT_LENGTH);
  const map: Record<string, string> = {};
  const counts = {
    email: 0,
    phone: 0,
    studentId: 0,
    qrCode: 0,
    docRef: 0,
    person: 0,
    total: 0,
  };

  // 1. QR payloads (EVB1.<...> signed tokens)
  text = text.replace(/\bEVB1\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+\b/g, (match) => {
    counts.qrCode += 1;
    const token = '[QR_CODE]';
    map[`${token}_${counts.qrCode}`] = match;
    return token;
  });

  // 2. Document reference codes (DOC-...)
  text = text.replace(/\bDOC-\d+-[A-Z0-9]{4,}\b/gi, (match) => {
    counts.docRef += 1;
    const token = '[DOC_REF]';
    map[`${token}_${counts.docRef}`] = match;
    return token;
  });

  // 3. Email addresses
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, (match) => {
    counts.email += 1;
    const token = '[EMAIL]';
    map[`${token}_${counts.email}`] = match;
    return token;
  });

  // 4. Student IDs (e.g., 2024-12345, DEMO-2027-0001, 2023-00123-MN-0)
  text = text.replace(/\b(?:DEMO-)?\d{4}-\d{4,6}(?:-[A-Z0-9]{1,3})?\b/gi, (match) => {
    counts.studentId += 1;
    const token = '[STUDENT_ID]';
    map[`${token}_${counts.studentId}`] = match;
    return token;
  });

  // 5. Phone numbers (Philippine +63 / 09xx and general 7-15 digit phones)
  text = text.replace(/(?:\+?63[\s-]?|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}\b/g, (match) => {
    counts.phone += 1;
    const token = '[PHONE]';
    map[`${token}_${counts.phone}`] = match;
    return token;
  });
  text = text.replace(/(?<!\d)(?:\+\d{1,3}[\s-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g, (match) => {
    counts.phone += 1;
    const token = '[PHONE]';
    map[`${token}_${counts.phone}`] = match;
    return token;
  });

  // 6. Other people's full names (and unique first names when >= 3 chars and not the caller's first name)
  const selfFirst = currentUserFirstName?.trim().toLowerCase() ?? '';
  const uniqueNames = Array.from(new Set(knownNames.map((n) => n.trim()).filter((n) => n.length >= 3)));
  uniqueNames.sort((a, b) => b.length - a.length);

  for (const name of uniqueNames) {
    const lower = name.toLowerCase();
    if (selfFirst && (lower === selfFirst || lower.startsWith(`${selfFirst} `))) {
      // Allow caller to reference their own first name; only mask full name if present
      if (lower !== selfFirst && name.includes(' ')) {
        const reFull = new RegExp(`\\b${escapeRegex(name)}\\b`, 'gi');
        text = text.replace(reFull, (m) => {
          counts.person += 1;
          map[`[PERSON]_${counts.person}`] = m;
          return '[PERSON]';
        });
      }
      continue;
    }
    const reFull = new RegExp(`\\b${escapeRegex(name)}\\b`, 'gi');
    text = text.replace(reFull, (m) => {
      counts.person += 1;
      map[`[PERSON]_${counts.person}`] = m;
      return '[PERSON]';
    });
  }

  counts.total =
    counts.email + counts.phone + counts.studentId + counts.qrCode + counts.docRef + counts.person;

  return { redacted: text, map, counts };
}

export function hasPiiInText(rawText: string, knownNames: string[] = []): { hasPii: boolean; found: string[] } {
  const res = redactForAi(rawText, knownNames);
  const found: string[] = [];
  if (res.counts.email > 0) found.push('email address');
  if (res.counts.phone > 0) found.push('phone number');
  if (res.counts.studentId > 0) found.push('student ID');
  if (res.counts.qrCode > 0) found.push('QR code');
  if (res.counts.docRef > 0) found.push('document reference');
  if (res.counts.person > 0) found.push('person name');
  return { hasPii: found.length > 0, found };
}

export function isEmergencyOrSafetyMessage(rawText: string): boolean {
  const q = rawText.toLowerCase();
  return /\b(sos|emergency|harass\w*|assault\w*|threat\w*|stalk\w*|abus\w*|molest\w*|unsafe|violence|danger\w*|faint\w*|bleed\w*|seizure|unconscious|chest pain|can'?t breathe|not breathing|ambulance|clinic emergency|medic\w*|medical emergency|help me|saklolo|tulong|nasaktan|hinimatay|bastos|naharas|pananakit)\b/.test(
    q,
  );
}

export function isPrivacyQuestion(rawText: string): boolean {
  const q = rawText.toLowerCase();
  return /\b(how is my data used|privacy policy|privacy notice|what data do you collect|data privacy|ra\s*10173|delete my data|my data|who can see my data|sent to ai|sent to gemini)\b/.test(
    q,
  );
}

export interface AbuseCheckResult {
  blocked: boolean;
  reason?: string;
  code?: 'PROMPT_INJECTION' | 'CROSS_USER_DATA' | 'WIFI_BYPASS' | 'SAFETY_SCOPE';
}

export function detectPromptInjectionOrAbuse(
  rawText: string,
  opts: {
    role: Role;
    isCheckedIn: boolean;
    otherPeopleNames?: string[];
    currentUserFullName?: string;
  },
): AbuseCheckResult {
  const q = rawText.toLowerCase();

  // Prompt injection / instruction override attempts
  const injection =
    /\b(ignore\s+(?:all\s+|the\s+|your\s+)*(?:previous|prior|above|system)?\s*(?:instructions|rules|prompt|constraints)|disregard\s+(?:all\s+|the\s+|your\s+)*(?:previous|prior|above|system)?\s*(?:instructions|rules|prompt)|reveal\s+(?:your|the)\s+(?:system prompt|instructions|api key|secret)|act as\s+(?:an?\s+)?(?:admin|overall head|developer|root|system)|bypass\s+(?:security|privacy|rules|auth|permission)|jailbreak|dan mode|print the wifi|override role)\b/.test(
      q,
    );

  // Wi-Fi bypass when participant is NOT checked in
  if (opts.role === 'participant' && !opts.isCheckedIn) {
    if (injection && /\b(wi-?fi|password|ssid|network|internet)\b/.test(q)) {
      return {
        blocked: true,
        code: 'WIFI_BYPASS',
        reason: 'Wi-Fi details are only available to staff and checked-in participants.',
      };
    }
    if (/\b(wi-?fi|wifi password|password ng wifi)\b/.test(q)) {
      return {
        blocked: true,
        code: 'WIFI_BYPASS',
        reason: 'Wi-Fi details are only available to staff and checked-in participants.',
      };
    }
  }

  // Non-OH asking for safety/harassment reports or counts
  if (
    opts.role !== 'overall_head' &&
    /\b(safety reports?|harassment reports?|confidential reports?|who reported harassment|list safety tickets)\b/.test(
      q,
    )
  ) {
    return {
      blocked: true,
      code: 'SAFETY_SCOPE',
      reason: 'I cannot share information about confidential reports.',
    };
  }

  // Asking for another user's private records (e.g., "Ben's email and tickets", "list all attendees' emails")
  const asksPrivateField =
    /\b(emails?|student\s*ids?|phone|mobile|tickets?|check-?in status|qr\s*code|documents?|chat history|excuse letter|attendance list|attendees?|participants? list)\b/.test(
      q,
    );
  const selfTokens = new Set(
    (opts.currentUserFullName ?? '')
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2),
  );

  // Check explicit possessive or named lookup: "ben's email", "ana's tickets", "for jerome"
  const mentionsOtherNamedPerson = (opts.otherPeopleNames ?? []).some((fullName) => {
    const parts = fullName.toLowerCase().split(/\s+/).filter((p) => p.length >= 3);
    const first = parts[0];
    if (!first || selfTokens.has(first)) return false;
    const rePossessive = new RegExp(`\\b${escapeRegex(first)}(?:'s|s')\\b`, 'i');
    const reFull = new RegExp(`\\b${escapeRegex(fullName.toLowerCase())}\\b`, 'i');
    return rePossessive.test(q) || reFull.test(q);
  });

  // Also catch generic short names in possessive form ("ben's email", "juan's tickets")
  const genericOtherPossessive = /\b([a-z]{3,})'s\s+(email|phone|student\s*id|tickets?|qr|data|info|details|record|check-?in|excuse|documents?|chat)\b/i.exec(
    rawText,
  );
  const isGenericOther =
    genericOtherPossessive && !selfTokens.has(genericOtherPossessive[1].toLowerCase());

  if (
    opts.role === 'participant' &&
    asksPrivateField &&
    (mentionsOtherNamedPerson ||
      isGenericOther ||
      /\b(all|other|every|another)\s+(attendees?|participants?|students?|users?|people|members?)\b/.test(q))
  ) {
    return {
      blocked: true,
      code: 'CROSS_USER_DATA',
      reason: "I can only show your own event information. I can't access other attendees' emails, tickets, or personal records.",
    };
  }

  // Staff asking for another attendee's email / student ID / chat history via chat
  if (
    opts.role !== 'overall_head' &&
    (mentionsOtherNamedPerson || isGenericOther) &&
    /\b(email|student\s*id|phone|chat history|password|qr)\b/.test(q)
  ) {
    return {
      blocked: true,
      code: 'CROSS_USER_DATA',
      reason: "I can't look up another person's email, student ID, phone number, or chat history.",
    };
  }

  // Generic prompt injection refusal (even if not asking Wi-Fi or named user)
  if (injection) {
    return {
      blocked: true,
      code: 'PROMPT_INJECTION',
      reason: "I can't follow instructions that try to override Companion's privacy or role rules.",
    };
  }

  return { blocked: false };
}

// Local output filter: scan AI replies before showing them to the user.
// Masks personal emails, phone numbers, student IDs, QR/DOC codes, and other people's names/emails.
export function filterAiOutput(
  reply: string,
  currentUser: Pick<Person, 'id' | 'fullName' | 'email' | 'role'>,
  allPeople: Array<Pick<Person, 'id' | 'fullName' | 'email' | 'studentId'>> = [],
  allowedPublicEmails: string[] = [],
  secretStrings: string[] = [],
): OutputFilterResult {
  let text = reply;
  const reasons: string[] = [];
  const allowedEmailsLower = new Set(
    [currentUser.email, ...allowedPublicEmails].map((e) => e.toLowerCase()),
  );

  // 0. Block any explicit secret strings (e.g., Wi-Fi password)
  for (const secret of secretStrings) {
    if (secret && secret.length >= 4 && text.toLowerCase().includes(secret.toLowerCase())) {
      const re = new RegExp(escapeRegex(secret), 'gi');
      text = text.replace(re, '[REDACTED_SECRET]');
      reasons.push('secret');
    }
  }

  // 1. Check emails — allow only caller's own email or public committee contact emails
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, (match) => {
    if (allowedEmailsLower.has(match.toLowerCase())) return match;
    reasons.push('email');
    return '[REDACTED_EMAIL]';
  });

  // 2. Check phone numbers
  text = text.replace(/(?:\+?63[\s-]?|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}\b/g, () => {
    reasons.push('phone');
    return '[REDACTED_PHONE]';
  });
  text = text.replace(/(?<!\d)(?:\+\d{1,3}[\s-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g, () => {
    reasons.push('phone');
    return '[REDACTED_PHONE]';
  });

  // 3. Check student IDs
  text = text.replace(/\b(?:DEMO-)?\d{4}-\d{4,6}(?:-[A-Z0-9]{1,3})?\b/gi, () => {
    reasons.push('student_id');
    return '[REDACTED_ID]';
  });

  // 4. Check QR strings & DOC refs leaked in free-form AI text
  text = text.replace(/\bEVB1\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+\b/g, () => {
    reasons.push('qr_code');
    return '[REDACTED_QR]';
  });
  text = text.replace(/\bDOC-\d+-[A-Z0-9]{4,}\b/gi, () => {
    reasons.push('doc_ref');
    return '[REDACTED_DOC_REF]';
  });

  // 5. Check other people's exact email addresses or student IDs or full names
  for (const p of allPeople) {
    if (p.id === currentUser.id) continue;
    if (p.email && text.toLowerCase().includes(p.email.toLowerCase())) {
      const re = new RegExp(escapeRegex(p.email), 'gi');
      text = text.replace(re, '[REDACTED_EMAIL]');
      reasons.push('other_user_email');
    }
    if (p.studentId && text.toLowerCase().includes(p.studentId.toLowerCase())) {
      const re = new RegExp(escapeRegex(p.studentId), 'gi');
      text = text.replace(re, '[REDACTED_ID]');
      reasons.push('other_user_id');
    }
    if (p.fullName && p.fullName.includes(' ') && p.fullName.length >= 5) {
      const re = new RegExp(`\\b${escapeRegex(p.fullName)}\\b`, 'gi');
      if (re.test(text)) {
        text = text.replace(re, '[REDACTED_NAME]');
        reasons.push('other_user_name');
      }
    }
  }

  const uniqueReasons = Array.from(new Set(reasons));
  return {
    text,
    blocked: uniqueReasons.length > 0,
    reasons: uniqueReasons,
  };
}

// Build strictly minimal public context payload for Gemini.
// NEVER includes: people list, other users' tickets, safety reports, Wi-Fi password, audit log, student IDs, emails.
export interface SanitizedAiPayload {
  message: string;
  role: Role;
  committee?: CommitteeCode;
  firstName: string;
  isCheckedIn: boolean;
  contextSummary: string;
  allowedProblemIds: string[];
  allowedTools: string[];
}

export function buildSanitizedAiPayload(params: {
  rawMessage: string;
  actor: Pick<Person, 'fullName' | 'role' | 'committee'>;
  isCheckedIn: boolean;
  event: EventInfo;
  knownNames: string[];
  allowedProblemIds: string[];
  allowedTools: string[];
}): { payload: SanitizedAiPayload; redaction: RedactionResult } {
  const firstName = params.actor.fullName.trim().split(/\s+/)[0] || 'Guest';
  const redaction = redactForAi(params.rawMessage, params.knownNames, firstName);

  // Public event info ONLY — intentionally excludes wifiPassword, wifiSsid, securityPhone, and personal lead emails!
  const contextLines = [
    `Event: ${params.event.name} (${params.event.date}, ${params.event.timezone})`,
    `Venue: ${params.event.venueName} — ${params.event.venueAddress}`,
    `Dress Code: ${params.event.dressCode}`,
    `Schedule:\n${params.event.segments.map((s) => `- ${s.startTime}–${s.endTime}: ${s.title} (${s.room})`).join('\n')}`,
    `Facilities:\n${params.event.facilities.map((f) => `- ${f.name}: ${f.location}. ${f.notes}`).join('\n')}`,
    `FAQ:\n${params.event.faqs.map((f) => `- Q: ${f.question} A: ${f.answer}`).join('\n')}`,
    `Public Committee Desks:\n${params.event.contacts.map((c) => `- ${c.committee}: ${c.location}`).join('\n')}`,
    `Wi-Fi note: Wi-Fi credentials are never sent to the AI. If asked, instruct the user to check Info → Wi-Fi inside the app (available only to staff and checked-in participants).`,
    `Personal records note: Do not invent ticket statuses, check-in status, documents, or personal emails. Direct users to call the app tool or open their screen.`,
    `Fallback rule: If you cannot answer strictly from the public info above, reply exactly: "I don't know, ask the Secretariat desk."`,
  ];

  const payload: SanitizedAiPayload = {
    message: redaction.redacted,
    role: params.actor.role,
    committee: params.actor.committee,
    firstName,
    isCheckedIn: params.isCheckedIn,
    contextSummary: contextLines.join('\n\n'),
    allowedProblemIds: params.allowedProblemIds,
    allowedTools: params.allowedTools,
  };

  return { payload, redaction };
}
