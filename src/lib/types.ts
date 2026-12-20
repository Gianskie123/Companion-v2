export type Role = 'participant' | 'officer' | 'head' | 'overall_head';

export const ROLE_RANK: Record<Role, number> = {
  participant: 0,
  officer: 1,
  head: 2,
  overall_head: 3,
};

export const ROLE_LABEL: Record<Role, string> = {
  participant: 'Participant',
  officer: 'Officer',
  head: 'Head',
  overall_head: 'Overall Head',
};

export type CommitteeCode =
  | 'SEC'
  | 'LOG'
  | 'EXT'
  | 'PRG'
  | 'TEC'
  | 'PUB'
  | 'MED'
  | 'CRE'
  | 'FIN'
  | 'PBN';

export interface CommitteeInfo {
  code: CommitteeCode;
  name: string;
  shortDesc: string;
}

export const COMMITTEES: CommitteeInfo[] = [
  { code: 'SEC', name: 'Secretariat', shortDesc: 'Registration, check-in, records, and letters' },
  { code: 'LOG', name: 'Logistics', shortDesc: 'Venue, rooms, supplies, food, and lost & found' },
  { code: 'EXT', name: 'Externals', shortDesc: 'Guest relations, speakers, partners, and sponsors' },
  { code: 'PRG', name: 'Programs', shortDesc: 'Schedule flow, scripts, cues, and activities' },
  { code: 'TEC', name: 'Technicals', shortDesc: 'AV, power, internet, Wi-Fi, and livestream' },
  { code: 'PUB', name: 'Publicity', shortDesc: 'Announcements, social media, and captions' },
  { code: 'MED', name: 'Media', shortDesc: 'Photography, video coverage, and privacy requests' },
  { code: 'CRE', name: 'Creatives', shortDesc: 'Designs, brand assets, and print materials' },
  { code: 'FIN', name: 'Finance', shortDesc: 'Budgets, receipts, and reimbursements' },
  { code: 'PBN', name: 'Publication', shortDesc: 'Articles, souvenir program, and event report' },
];

export const COMMITTEE_MAP: Record<CommitteeCode, CommitteeInfo> = COMMITTEES.reduce(
  (acc, c) => {
    acc[c.code] = c;
    return acc;
  },
  {} as Record<CommitteeCode, CommitteeInfo>,
);

export type ActionType =
  | 'ANSWER'
  | 'LOOKUP'
  | 'GENERATE'
  | 'REQUEST'
  | 'APPROVAL'
  | 'BROADCAST'
  | 'STORE'
  | 'INCIDENT'
  | 'IGNORE';

export type Priority = 'P1' | 'P2' | 'P3' | 'NONE';

export type TicketStatus =
  | 'NEW'
  | 'CLAIMED'
  | 'ESCALATED'
  | 'DONE'
  | 'APPROVED'
  | 'REJECTED';

export interface ConsentRecord {
  version: string;
  agreedAt: string;
  mediaPhotos: boolean;
  emailAnnouncements: boolean;
  improveAnswers: boolean;
}

export interface RetentionPolicy {
  chatDays: number;
  ticketsDays: number;
  docsDays: number;
  auditDays: number;
}

export type FieldVisibility = 'everyone' | 'checked_in' | 'staff';

export interface CustomEventField {
  id: string;
  label: string;
  value: string;
  visibility: FieldVisibility;
}

export type EventUpdateType =
  | 'schedule_change'
  | 'delay'
  | 'room_change'
  | 'cancellation'
  | 'general_notice'
  | 'advisory';

export type EventUpdateAudience =
  | 'everyone'
  | 'checked_in_and_staff'
  | 'staff'
  | 'participants'
  | 'committee';

export type EventUpdateChannel = 'in-app' | 'push' | 'email' | 'telegram';

export interface EventChangeDiff {
  fieldKey: string;
  label: string;
  oldValue: string;
  newValue: string;
  segmentId?: string;
  segmentField?: 'title' | 'startTime' | 'endTime' | 'room' | 'speaker';
  visibility: FieldVisibility;
  isMajor?: boolean;
  isSecret?: boolean;
}

export interface EventUpdate {
  id: string;
  type: EventUpdateType;
  summary: string;
  changes: EventChangeDiff[];
  audience: EventUpdateAudience;
  audienceCommittee?: CommitteeCode;
  source: 'event_setup' | 'approval' | 'version_restore' | 'assistant' | 'manual';
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  scheduledFor?: string;
  status: 'sent' | 'scheduled' | 'pending_approval' | 'rejected';
  channels: EventUpdateChannel[];
  isMajor: boolean;
  recipientIds: string[];
  seenByIds: string[];
  dismissedBannerByIds: string[];
  emailSentToIds: string[];
  telegramSentCount?: number;
  linkedTicketId?: string;
}

export interface EventVersionSnapshot {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  label: string;
  event: EventInfo;
}

export interface SimulatedEmail {
  id: string;
  toEmail: string;
  toPersonId: string;
  subject: string;
  body: string;
  status: 'Simulated';
  createdAt: string;
  eventUpdateId?: string;
  reason: 'major_change' | 'unseen_15m' | 'manual_announcement' | 'resend';
}

export interface SimulatedTelegramMessage {
  id: string;
  personId: string;
  telegramHandle: string;
  text: string;
  status: 'Simulated';
  createdAt: string;
  eventUpdateId?: string;
}

export interface Person {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  committee?: CommitteeCode;
  isOwner?: boolean;
  registrationStatus: 'active' | 'cancelled';
  cancelledAt?: string;
  studentId?: string;
  yearCourse?: string;
  notes?: string;
  telegramHandle?: string;
  consent?: ConsentRecord;
  deletionRequestedAt?: string;
  deletionScheduledFor?: string;
  deidentified?: boolean;
  createdAt: string;
}

export interface Invite {
  id: string;
  token: string;
  role: Exclude<Role, 'participant'>;
  committee?: CommitteeCode;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  singleUse: boolean;
  usedBy?: string;
  usedAt?: string;
  revokedAt?: string;
  revokedBy?: string;
}

export interface ScheduleSegment {
  id: string;
  title: string;
  startTime: string; // HH:mm in Asia/Manila
  endTime: string; // HH:mm in Asia/Manila
  room: string;
  speaker?: string;
  techNotes: string;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
}

export interface FacilityEntry {
  id: string;
  name: string;
  location: string;
  notes: string;
}

export interface CommitteeContact {
  committee: CommitteeCode;
  leadName: string;
  email: string;
  location: string;
}

export interface EventInfo {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD in Asia/Manila
  timezone: 'Asia/Manila';
  venueName: string;
  venueAddress: string;
  venueMapUrl: string;
  dressCode: string;
  wifiSsid: string;
  wifiPassword: string;
  feedbackUrl: string;
  feedbackPromptTime: string; // HH:mm in Asia/Manila
  photosUrl: string;
  brandAssetsUrl: string;
  securityPhone?: string;
  privacyContactEmail?: string;
  retentionPolicy?: RetentionPolicy;
  customFields?: CustomEventField[];
  segments: ScheduleSegment[];
  faqs: FaqEntry[];
  facilities: FacilityEntry[];
  contacts: CommitteeContact[];
}

export interface TicketEvent {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  kind:
    | 'created'
    | 'claimed'
    | 'acknowledged'
    | 'escalated'
    | 'realerted'
    | 'reassigned'
    | 'done'
    | 'reopened'
    | 'approved'
    | 'rejected'
    | 'comment';
  message: string;
}

export interface Ticket {
  id: string;
  number: string; // e.g., T-1042
  problemId: string;
  title: string;
  description: string;
  actionType: ActionType;
  priority: Priority;
  ownerCommittee?: CommitteeCode;
  alsoCommittees: CommitteeCode[];
  overallHeadOnly?: boolean; // true for CORE-SAFETY (and privacy-restricted items)
  approverRole?: 'overall_head'; // when set, ONLY Overall Head can approve (e.g., PRG schedule changes)
  isDataIncident?: boolean;
  breachChecklist?: Record<string, boolean>;
  reporterId: string;
  reporterName: string;
  status: TicketStatus;
  location?: string;
  photoDataUrl?: string;
  sosKind?: 'medical' | 'safety' | 'urgent';
  claimedById?: string;
  claimedByName?: string;
  claimedAt?: string;
  acknowledgedAt?: string;
  escalationLevel: 0 | 1 | 2; // 0 none, 1 owner heads, 2 overall heads
  lastAlertAt?: string;
  dueBy?: string;
  approvalPayload?: Record<string, string>;
  decisionReason?: string;
  decidedByName?: string;
  decidedAt?: string;
  completedAt?: string;
  lostFoundKind?: 'lost' | 'found';
  lostFoundMatchedId?: string;
  lostFoundReturned?: boolean;
  createdAt: string;
  updatedAt: string;
  events: TicketEvent[];
}

export type GuestType = 'speaker' | 'partner' | 'sponsor' | 'concessionaire';
export type GuestStatus = 'expected' | 'arrived' | 'late' | 'pres_received' | 'done';

export interface Guest {
  id: string;
  name: string;
  organization: string;
  type: GuestType;
  email: string;
  phone: string;
  assignedOfficerId: string;
  status: GuestStatus;
  callTime: string; // HH:mm
  eta?: string;
  segmentId?: string;
  techNeeds: string;
  presentationSubmitted: boolean;
  presentationFileName?: string;
  gatePassRequested?: boolean;
  notes: string;
  updatedAt: string;
}

export interface CheckIn {
  id: string;
  personId: string;
  eventId: string;
  checkedInAt: string;
  method: 'qr' | 'walk_in';
  scannedById: string;
  scannedByName: string;
}

export type DocumentKind = 'proof' | 'certificate' | 'excuse';

export interface IssuedDocument {
  id: string;
  ref: string; // DOC-42-3F9A1C0B7E
  seq: number;
  kind: DocumentKind;
  holderId: string;
  holderName: string;
  holderEmail: string;
  eventId: string;
  eventName: string;
  issuedAt: string;
  approvedByName?: string;
  approvedByRole?: string;
  excuseDetails?: {
    className: string;
    date: string;
    professor: string;
  };
}

export type BroadcastAudience =
  | { type: 'all_participants' }
  | { type: 'checked_in' }
  | { type: 'staff' }
  | { type: 'committee'; committee: CommitteeCode };

export interface Broadcast {
  id: string;
  title: string;
  body: string;
  imageDataUrl?: string;
  audience: BroadcastAudience;
  channels: Array<'in-app' | 'email'>;
  urgent: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'sent';
  createdById: string;
  createdByName: string;
  createdAt: string;
  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;
  decisionReason?: string;
  deliveryReport?: {
    sent: number;
    failed: number;
    inAppCount: number;
    emailCount: number;
  };
  linkedTicketId?: string;
}

export interface Budget {
  committee: CommitteeCode;
  allocated: number;
  updatedAt: string;
  updatedByName: string;
}

export interface Receipt {
  id: string;
  committee: CommitteeCode;
  amount: number;
  purpose: string;
  submittedById: string;
  submittedByName: string;
  photoDataUrl?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  channel: 'in-app' | 'email';
  createdAt: string;
  read: boolean;
  linkScreen?: string;
  linkEntityId?: string;
  eventUpdateId?: string;
  urgent?: boolean;
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  action: string;
  details: string;
}

export interface LoginCodeRecord {
  email: string;
  code: string;
  createdAt: string;
  expiresAt: string;
  attempts: number;
  locked: boolean;
}

export interface DemoClockState {
  offsetMs: number;
  speed: 1 | 10 | 60;
  anchorRealMs: number;
  anchorDemoMs: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  sourceTag?: string;
  aiGenerated?: boolean;
  notSentToAi?: boolean;
  redactedCount?: number;
  outputBlocked?: boolean;
  kind?: 'text' | 'sos_prompt' | 'problem_confirm' | 'action_preview' | 'unsure' | 'result';
  problemSuggestion?: {
    problemId: string;
    title: string;
    prefillDescription?: string;
  };
  actionPreview?: {
    id: string;
    toolName: string;
    toolArgs: Record<string, unknown>;
    title: string;
    summary: string;
    executed?: boolean;
    cancelled?: boolean;
    resultText?: string;
  };
}

export interface FeedbackSubmission {
  id: string;
  userId: string;
  overall: number; // 1-5
  sessions: number; // 1-5
  venue: number; // 1-5
  comment?: string;
  createdAt: string;
}

export interface AppState {
  version: number;
  event: EventInfo;
  people: Person[];
  invites: Invite[];
  tickets: Ticket[];
  guests: Guest[];
  checkIns: CheckIn[];
  documents: IssuedDocument[];
  broadcasts: Broadcast[];
  budgets: Budget[];
  receipts: Receipt[];
  notifications: NotificationItem[];
  auditLog: AuditEntry[];
  loginCodes: LoginCodeRecord[];
  codeRequestLog: Record<string, string[]>; // email -> ISO timestamps
  aiRateLog: Record<string, string[]>; // personId -> ISO timestamps
  currentUserId: string | null;
  demoClock: DemoClockState;
  nextTicketSeq: number;
  nextDocSeq: number;
  chatByUser: Record<string, ChatMessage[]>;
  feedbacks?: FeedbackSubmission[];
  language?: 'en' | 'tl';
  lastRetentionPurgeAt?: string;
  eventUpdates?: EventUpdate[];
  eventVersions?: EventVersionSnapshot[];
  emailOutbox?: SimulatedEmail[];
  telegramOutbox?: SimulatedTelegramMessage[];
  pendingDeletedSegment?: {
    segment: ScheduleSegment;
    index: number;
    deletedAt: string;
    deletedById: string;
    deletedByName: string;
  } | null;
}

export type ScreenId =
  | 'chat'
  | 'schedule'
  | 'info'
  | 'notifications'
  | 'profile'
  | 'help'
  | 'qr'
  | 'report'
  | 'lostfound'
  | 'my_tickets'
  | 'documents'
  | 'tickets'
  | 'request'
  | 'verify'
  | 'scan'
  | 'attendees'
  | 'guests'
  | 'blasts'
  | 'assets'
  | 'finance'
  | 'event_report'
  | 'approvals'
  | 'members'
  | 'dashboard'
  | 'event_setup'
  | 'event_updates'
  | 'email_outbox'
  | 'audit_log'
  | 'privacy'
  | 'privacy_selftest'
  | 'data_incident';
