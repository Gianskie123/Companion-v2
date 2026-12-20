import type { CommitteeCode, Person, Role, ScreenId } from './types';

export type NavGroup = 'Me' | 'Event' | 'My committee' | 'Admin';

export interface CapabilityDef {
  id: string;
  screen: ScreenId;
  label: string;
  shortLabel: string;
  icon: string;
  navGroup: NavGroup;
  roles: Role[];
  committees?: CommitteeCode[]; // if set, non-overall_head staff must belong to one of these
  minRoleForCommitteeBypass?: Role; // e.g., overall_head
  primaryTabPriority: number; // lower appears in mobile bottom tab bar
  summary: string;
  steps: string[];
  tools?: string[];
}

export const CAPABILITIES: CapabilityDef[] = [
  {
    id: 'chat',
    screen: 'chat',
    label: 'Assistant Chat',
    shortLabel: 'Chat',
    icon: 'MessageSquare',
    navGroup: 'Me',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 1,
    summary: 'Ask plain-language questions about the event or trigger actions with a confirmation preview.',
    steps: [
      'Type a question or tap a quick suggestion chip.',
      'For event facts, check the source tag (for example, Schedule or Facilities).',
      'For any action that creates or updates a record, review the preview card and tap Confirm.',
    ],
    tools: [
      'getSchedule',
      'getEventInfo',
      'getContacts',
      'getFeedbackLink',
      'startSos',
      'startReport',
      'cancelMyRegistration',
    ],
  },
  {
    id: 'schedule',
    screen: 'schedule',
    label: 'Event Schedule',
    shortLabel: 'Schedule',
    icon: 'CalendarDays',
    navGroup: 'Event',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 2,
    summary: 'View all segments with the current and next session highlighted automatically.',
    steps: [
      'Open Schedule to see today’s sessions in Asia/Manila time.',
      'Check the room, speaker, and time window for each segment.',
      'Staff also see tech notes for each session.',
    ],
    tools: ['getSchedule'],
  },
  {
    id: 'qr',
    screen: 'qr',
    label: 'My QR Code',
    shortLabel: 'My QR',
    icon: 'QrCode',
    navGroup: 'Me',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 3,
    summary: 'Show your signed event QR pass at the Secretariat desk for check-in.',
    steps: [
      'Open My QR and brighten your screen.',
      'Present the code to a Secretariat officer at registration.',
      'Once checked in, Wi-Fi details and Proof of Attendance unlock.',
    ],
    tools: ['getMyQr', 'getMyRegistration'],
  },
  {
    id: 'scan',
    screen: 'scan',
    label: 'Scan QR Check-In',
    shortLabel: 'Scan',
    icon: 'ScanLine',
    navGroup: 'My committee',
    roles: ['officer', 'head', 'overall_head'],
    committees: ['SEC'],
    primaryTabPriority: 3,
    summary: 'Scan participant QR codes with the camera or register walk-ins on the spot.',
    steps: [
      'Tap Start camera scanner or paste a QR string to verify manually.',
      'First scan checks the attendee in; repeats display the original check-in time.',
      'If someone is not registered, use Walk-in registration.',
    ],
    tools: ['getAttendanceStats'],
  },
  {
    id: 'tickets',
    screen: 'tickets',
    label: 'Committee Tickets',
    shortLabel: 'Tickets',
    icon: 'Ticket',
    navGroup: 'Me',
    roles: ['officer', 'head', 'overall_head'],
    primaryTabPriority: 4,
    summary: 'Claim, complete, escalate, or reassign tickets assigned to your committee.',
    steps: [
      'Open Tickets to view open items for your committee.',
      'Tap Claim (or Acknowledge for P1 emergencies) to take ownership.',
      'Tap Done when resolved; Heads can reassign to specific officers.',
    ],
    tools: ['listCommitteeTickets', 'claimTicket', 'completeTicket'],
  },
  {
    id: 'my_tickets',
    screen: 'my_tickets',
    label: 'My Tickets',
    shortLabel: 'Tickets',
    icon: 'ClipboardList',
    navGroup: 'Me',
    roles: ['participant'],
    primaryTabPriority: 4,
    summary: 'Track every report, request, and approval you submitted with a full status timeline.',
    steps: [
      'Open My Tickets to check progress and owner updates.',
      'Tap a ticket to read its timeline and any rejection reason.',
      'Reopen a Done ticket within 24 hours if the issue returns.',
    ],
    tools: ['listMyTickets'],
  },
  {
    id: 'dashboard',
    screen: 'dashboard',
    label: 'Overall Dashboard',
    shortLabel: 'Overview',
    icon: 'LayoutDashboard',
    navGroup: 'Admin',
    roles: ['overall_head'],
    primaryTabPriority: 4,
    summary: 'Monitor open tickets by committee, unclaimed urgent alerts, and live check-ins.',
    steps: [
      'Unclaimed P1 and escalated P2 incidents appear at the top in red.',
      'Tap Acknowledge immediately on safety or medical emergencies.',
      'Use committee rows to drill directly into open workloads.',
    ],
    tools: ['getAttendanceStats', 'buildEventReport'],
  },
  {
    id: 'info',
    screen: 'info',
    label: 'Event Info & Contacts',
    shortLabel: 'Info',
    icon: 'Info',
    navGroup: 'Event',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 5,
    summary: 'Find venue details, facilities, dress code, FAQ, Wi-Fi (when eligible), and committee contacts.',
    steps: [
      'Switch sections between Venue, Facilities, FAQ, Wi-Fi, and Contacts.',
      'Participants see Wi-Fi credentials only after checking in.',
      'Use Contacts to reach the right committee lead.',
    ],
    tools: ['getEventInfo', 'getContacts', 'getFeedbackLink'],
  },
  {
    id: 'report',
    screen: 'report',
    label: 'Report a problem',
    shortLabel: 'Report a problem',
    icon: 'AlertTriangle',
    navGroup: 'Event',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 10,
    summary: 'Submit an issue from the catalog routed straight to the right committee.',
    steps: [
      'Choose a problem category available for your role.',
      'Describe the issue, add the location, and optionally attach a photo.',
      'Submit to receive a ticket number and live status notifications.',
    ],
    tools: ['startReport'],
  },
  {
    id: 'lostfound',
    screen: 'lostfound',
    label: 'Lost & Found',
    shortLabel: 'Lost/Found',
    icon: 'Search',
    navGroup: 'Event',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 11,
    summary: 'Report missing items or log found belongings; Logistics matches and marks returns.',
    steps: [
      'Submit either a Lost item or Found item report with location details.',
      'Logistics staff review both lists to match pairs.',
      'Once claimed, Logistics marks the item as returned.',
    ],
  },
  {
    id: 'documents',
    screen: 'documents',
    label: 'Documents',
    shortLabel: 'Docs',
    icon: 'FileText',
    navGroup: 'Me',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 12,
    summary: 'Generate Proof of Attendance, Certificate (after event end), or request an Excuse Letter.',
    steps: [
      'Check in first to unlock Proof of Attendance.',
      'Certificates become available after the event officially ends.',
      'Excuse letters go to the Secretariat Head for approval before appearing here.',
    ],
    tools: ['requestProof', 'requestCertificate', 'startExcuseRequest'],
  },
  {
    id: 'request',
    screen: 'request',
    label: 'Cross-Committee Request',
    shortLabel: 'Request',
    icon: 'Send',
    navGroup: 'My committee',
    roles: ['officer', 'head', 'overall_head'],
    primaryTabPriority: 13,
    summary: 'Send a free-form task request with a deadline to another committee.',
    steps: [
      'Pick the target committee and priority.',
      'Write clear instructions and a target completion time.',
      'Track updates in your ticket timeline.',
    ],
  },
  {
    id: 'verify',
    screen: 'verify',
    label: 'Verify Document',
    shortLabel: 'Verify',
    icon: 'ShieldCheck',
    navGroup: 'My committee',
    roles: ['officer', 'head', 'overall_head'],
    primaryTabPriority: 14,
    summary: 'Check the authenticity of any Companion document reference code.',
    steps: [
      'Enter the reference code printed on the document (e.g. DOC-12-A1B2C3D4E5).',
      'Review holder name, document type, and issue date if valid.',
      'Tampered or unknown references are flagged immediately.',
    ],
  },
  {
    id: 'attendees',
    screen: 'attendees',
    label: 'Attendees & CSV Import',
    shortLabel: 'Attendees',
    icon: 'Users',
    navGroup: 'My committee',
    roles: ['officer', 'head', 'overall_head'],
    committees: ['SEC'],
    primaryTabPriority: 15,
    summary: 'Monitor live check-in counts, import participants from CSV, and export attendance.',
    steps: [
      'View checked-in vs registered totals in real time.',
      'Paste or upload CSV rows (full_name,email) to bulk import.',
      'Secretariat Heads and Overall Heads can export the full CSV.',
    ],
    tools: ['getAttendanceStats'],
  },
  {
    id: 'guests',
    screen: 'guests',
    label: 'Guests (Guest Relations)',
    shortLabel: 'Guests',
    icon: 'UserCheck',
    navGroup: 'My committee',
    roles: ['officer', 'head', 'overall_head'],
    committees: ['EXT'],
    primaryTabPriority: 16,
    summary: 'Manage speakers, partners, sponsors, and concessionaires from arrival to briefing.',
    steps: [
      'Filter guests by type and update status (Expected, Arrived, Late, Presentation Received, Done).',
      'Marking a speaker Arrived notifies their assigned officer and Programs.',
      'Use Briefing to copy a ready-to-send call sheet.',
    ],
    tools: ['listGuests', 'markGuestArrived'],
  },
  {
    id: 'blasts',
    screen: 'blasts',
    label: 'Announcements & Blasts',
    shortLabel: 'Blasts',
    icon: 'Megaphone',
    navGroup: 'My committee',
    roles: ['officer', 'head', 'overall_head'],
    committees: ['PUB'],
    primaryTabPriority: 17,
    summary: 'Compose audience announcements for Head approval; Overall Heads can send urgent broadcasts.',
    steps: [
      'Choose target audience and delivery channels (in-app / email).',
      'Review the preview and submit for Head approval.',
      'Once approved, inspect the delivery summary.',
    ],
    tools: ['draftBlast'],
  },
  {
    id: 'assets',
    screen: 'assets',
    label: 'Brand Assets',
    shortLabel: 'Assets',
    icon: 'Palette',
    navGroup: 'My committee',
    roles: ['officer', 'head', 'overall_head'],
    committees: ['CRE'],
    primaryTabPriority: 18,
    summary: 'Access approved logos, color palettes, typography, and poster templates.',
    steps: [
      'Open the brand assets link to download approved templates.',
      'Use the Creatives request flow for revisions or new print designs.',
    ],
  },
  {
    id: 'finance',
    screen: 'finance',
    label: 'Budgets & Receipts',
    shortLabel: 'Finance',
    icon: 'Wallet',
    navGroup: 'Admin',
    roles: ['officer', 'head', 'overall_head'],
    committees: ['FIN'],
    primaryTabPriority: 19,
    summary: 'Log liquidation receipts and track remaining committee budgets.',
    steps: [
      'Finance sees all committee budgets; other Heads see only their own committee.',
      'Add receipt photo, amount, purpose, and committee to update the ledger.',
      'Export CSV for liquidation summaries.',
    ],
    tools: ['getBudget'],
  },
  {
    id: 'event_report',
    screen: 'event_report',
    label: 'Event report',
    shortLabel: 'Event report',
    icon: 'BarChart3',
    navGroup: 'Admin',
    roles: ['officer', 'head', 'overall_head'],
    committees: ['PBN'],
    primaryTabPriority: 20,
    summary: 'Generate anonymized attendance, ticket, incident, blast, and guest metrics.',
    steps: [
      'Review summary metrics and hourly check-in distribution.',
      'Export anonymized tickets CSV and incidents CSV.',
      'Personal participant names are never included.',
    ],
    tools: ['buildEventReport'],
  },
  {
    id: 'approvals',
    screen: 'approvals',
    label: 'Approvals Inbox',
    shortLabel: 'Approvals',
    icon: 'CheckSquare',
    navGroup: 'Admin',
    roles: ['head', 'overall_head'],
    primaryTabPriority: 21,
    summary: 'Approve or reject detail fixes, excuse letters, blasts, and budget requests with a reason.',
    steps: [
      'Review the full preview of each pending approval.',
      'Tap Approve to execute the follow-up action automatically.',
      'Rejections require a clear reason sent directly to the requester.',
    ],
    tools: ['listApprovals', 'decideApproval'],
  },
  {
    id: 'members',
    screen: 'members',
    label: 'Members & Invites',
    shortLabel: 'Members',
    icon: 'UserPlus',
    navGroup: 'Admin',
    roles: ['head', 'overall_head'],
    primaryTabPriority: 22,
    summary: 'Create 72-hour invite links and manage committee membership safely.',
    steps: [
      'Heads can invite or remove officers in their own committee.',
      'Overall Heads can invite any staff role and manage all non-owner accounts.',
      'Every invite and role change is recorded in the audit log.',
    ],
  },
  {
    id: 'event_setup',
    screen: 'event_setup',
    label: 'Event Setup',
    shortLabel: 'Setup',
    icon: 'Settings2',
    navGroup: 'Admin',
    roles: ['overall_head'],
    primaryTabPriority: 23,
    summary: 'Edit event details, schedule segments, FAQs, facilities, contacts, custom fields, and Wi-Fi with full validation.',
    steps: [
      'Update any event field and tap Save Changes.',
      'Rapid edits within 2 minutes automatically batch into one Event Update.',
      'Delete segments with Undo support or restore previous versions.',
    ],
  },
  {
    id: 'event_updates',
    screen: 'event_updates',
    label: 'Event updates',
    shortLabel: 'Updates',
    icon: 'Megaphone',
    navGroup: 'Admin',
    roles: ['overall_head', 'head'],
    primaryTabPriority: 23,
    summary: 'Review event-change updates, seen counts, resend to unseen recipients, or announce an adjustment.',
    steps: [
      'Overall Heads see every update with channel and seen counts.',
      'Use Resend to reach recipients who have not tapped Got it yet.',
      'Heads can draft adjustment announcements routed for Overall Head approval.',
    ],
    tools: ['whatChanged', 'changeSchedule'],
  },
  {
    id: 'email_outbox',
    screen: 'email_outbox',
    label: 'Email outbox',
    shortLabel: 'Outbox',
    icon: 'Mail',
    navGroup: 'Admin',
    roles: ['overall_head'],
    primaryTabPriority: 24,
    summary: 'Inspect every simulated email and Telegram message queued for recipients (prototype sends no real emails).',
    steps: [
      'Verify each email goes to a single recipient with no visible recipient list.',
      'Confirm essential schedule updates contain no passwords or personal data of others.',
    ],
  },
  {
    id: 'audit_log',
    screen: 'audit_log',
    label: 'Audit Log',
    shortLabel: 'Audit',
    icon: 'History',
    navGroup: 'Admin',
    roles: ['overall_head'],
    primaryTabPriority: 24,
    summary: 'Review logins, role changes, invites, approvals, broadcasts, and resets.',
    steps: [
      'Scroll chronologically through sensitive actions recorded in Asia/Manila time.',
      'Filter by actor, action type, or keyword to trace changes quickly.',
    ],
  },
  {
    id: 'notifications',
    screen: 'notifications',
    label: 'Notifications',
    shortLabel: 'Alerts',
    icon: 'Bell',
    navGroup: 'Me',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 30,
    summary: 'View in-app and simulated email notifications with unread tracking.',
    steps: [
      'Check the channel label ("in-app" or "email") shown beside each notice.',
      'Tap a notification to jump straight to the relevant screen.',
    ],
  },
  {
    id: 'profile',
    screen: 'profile',
    label: 'Profile & Settings',
    shortLabel: 'Profile',
    icon: 'User',
    navGroup: 'Me',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 31,
    summary: 'See your role, committee, demo clock controls, registration actions, and log out.',
    steps: [
      'Participants can request detail fixes or cancel registration here.',
      'Use the Demo Clock to test escalation timers and certificate time gates.',
      'Reset demo data anytime to start fresh.',
    ],
  },
  {
    id: 'help',
    screen: 'help',
    label: 'Help (What Can I Do?)',
    shortLabel: 'Help',
    icon: 'HelpCircle',
    navGroup: 'Event',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 32,
    summary: 'A tailored guide generated strictly from the actions your role can access.',
    steps: [
      'Scan any item below to see step-by-step instructions.',
      'Tap Open on any capability to jump directly to that screen.',
    ],
  },
  {
    id: 'data_incident',
    screen: 'data_incident',
    label: 'Report a data incident',
    shortLabel: 'Data incident',
    icon: 'ShieldAlert',
    navGroup: 'Admin',
    roles: ['head', 'overall_head'],
    primaryTabPriority: 33,
    summary: 'Escalate a suspected personal data leak as a confidential P1 incident with an RA 10173 checklist.',
    steps: [
      'Describe what happened and affected scope without pasting leaked personal data.',
      'Overall Heads receive a confidential alert immediately.',
      'Track the 5-step RA 10173 breach checklist inside the incident ticket.',
    ],
  },
  {
    id: 'privacy_selftest',
    screen: 'privacy_selftest',
    label: 'Privacy self-test',
    shortLabel: 'Privacy test',
    icon: 'ShieldCheck',
    navGroup: 'Admin',
    roles: ['overall_head'],
    primaryTabPriority: 34,
    summary: 'Run 10 live automated checks against data access, redaction, AI guardrails, and notifications.',
    steps: [
      'Tap Run all checks to execute live tests against the real data access layer and chat pipeline.',
      'Verify every safeguard passes before demonstrating the app.',
    ],
  },
  {
    id: 'privacy',
    screen: 'privacy',
    label: 'Privacy Notice & Rights',
    shortLabel: 'Privacy',
    icon: 'Lock',
    navGroup: 'Event',
    roles: ['participant', 'officer', 'head', 'overall_head'],
    primaryTabPriority: 35,
    summary: 'Plain-language RA 10173 notice explaining what data is collected, how AI redacts messages, and your rights.',
    steps: [
      'Review what Companion collects, who can see it, and retention durations.',
      'Open Profile → My data to view, download, correct, or delete your personal data.',
    ],
  },
];

export const NAV_GROUPS: NavGroup[] = ['Me', 'Event', 'My committee', 'Admin'];

export function canAccessCapability(person: Person, cap: CapabilityDef): boolean {
  if (!cap.roles.includes(person.role)) return false;

  // Special case: non-FIN Heads can view their own committee's budget
  if (cap.id === 'finance' && person.role === 'head') {
    return true;
  }

  if (person.role === 'overall_head') return true;

  if (cap.committees && cap.committees.length > 0) {
    return Boolean(person.committee && cap.committees.includes(person.committee));
  }
  return true;
}

export function getCapabilitiesForPerson(person: Person): CapabilityDef[] {
  return CAPABILITIES.filter((cap) => canAccessCapability(person, cap));
}

export function getPrimaryTabsForPerson(person: Person): CapabilityDef[] {
  const allowed = getCapabilitiesForPerson(person)
    .filter((c) => c.primaryTabPriority < 10)
    .sort((a, b) => a.primaryTabPriority - b.primaryTabPriority);

  // Keep mobile bottom tabs crisp: max 4-5 items
  const uniqueScreens = new Set<ScreenId>();
  const tabs: CapabilityDef[] = [];
  for (const cap of allowed) {
    if (uniqueScreens.has(cap.screen)) continue;
    uniqueScreens.add(cap.screen);
    tabs.push(cap);
    if (tabs.length >= 4) break;
  }
  return tabs;
}

export function canUseTool(person: Person, toolName: string): boolean {
  const staffOnly = [
    'listCommitteeTickets',
    'claimTicket',
    'completeTicket',
    'getAttendanceStats',
    'buildEventReport',
    'getBudget',
  ];
  const headOnly = ['listApprovals', 'decideApproval'];
  const extOnly = ['listGuests', 'markGuestArrived'];
  const pubOnly = ['draftBlast'];

  if (person.role === 'overall_head') return true;
  if (headOnly.includes(toolName)) return person.role === 'head';
  if (extOnly.includes(toolName)) return person.committee === 'EXT' && person.role !== 'participant';
  if (pubOnly.includes(toolName)) return person.committee === 'PUB' && person.role !== 'participant';
  if (toolName === 'getBudget') {
    return person.role === 'head' || (person.committee === 'FIN' && person.role !== 'participant');
  }
  if (toolName === 'getAttendanceStats') {
    return person.committee === 'SEC' && person.role !== 'participant';
  }
  if (toolName === 'buildEventReport') {
    return person.committee === 'PBN' && person.role !== 'participant';
  }
  if (toolName === 'changeSchedule') {
    return person.role !== 'participant';
  }
  if (toolName === 'whatChanged') {
    return true;
  }
  if (staffOnly.includes(toolName)) {
    return person.role !== 'participant';
  }
  return true;
}

export function getSuggestionChipsForPerson(person: Person): string[] {
  if (person.role === 'participant') {
    return ['My QR', "What's next?", "Where's the clinic?", 'Report a problem', 'Get my certificate'];
  }
  if (person.role === 'overall_head') {
    return ['Open dashboard', 'Pending approvals', "Where's the wifi?", 'Attendance stats', 'Build event report'];
  }
  if (person.committee === 'SEC') {
    return ['Scan QR', "My committee's tickets", 'Attendance stats', 'Report a problem'];
  }
  if (person.committee === 'EXT') {
    return ['List guests', "My committee's tickets", 'Report a problem', "What's next?"];
  }
  if (person.committee === 'PUB') {
    return ['Draft an announcement', "My committee's tickets", 'Report a problem', "What's next?"];
  }
  if (person.committee === 'FIN') {
    return ['Check budget left', "My committee's tickets", 'Report a problem'];
  }
  if (person.committee === 'PBN') {
    return ['Build event report', "My committee's tickets", 'Report a problem'];
  }
  return ["My committee's tickets", 'Report a problem', "What's next?", "Where's the wifi?"];
}
