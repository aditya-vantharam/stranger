export type ChatMode = 'text' | 'voice' | 'video';

export type MatchStatus = 'idle' | 'queued' | 'matched' | 'ended';

export type ReportCategory =
  | 'harassment'
  | 'spam'
  | 'inappropriate_content'
  | 'scam_or_phishing'
  | 'underage_user'
  | 'other';

export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export type AdminRole = 'superadmin' | 'moderator';

export interface MatchPreferences {
  language: string;
  interests: string[];
}

export interface PublicStats {
  onlineUsers: number;
  queuedUsers: number;
  activeTextChats: number;
  activeVoiceChats: number;
  activeVideoChats: number;
  totalVisitors: number;
  storageEngine: 'mongodb' | 'memory';
}

export interface AnonymousSessionInfo {
  sessionId: string;
  mode: ChatMode;
  language: string;
  interests: string[];
  ageConfirmed: boolean;
  createdAt: string;
}

export interface ChatMessagePayload {
  id: string;
  roomId: string;
  senderSessionId: string;
  isSelf?: boolean;
  text: string;
  timestamp: string;
  moderated?: boolean;
}

export interface RtcIceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface RtcConfigResponse {
  iceServers: RtcIceServer[];
  hasTurnServer: boolean;
}

export interface MatchFoundPayload {
  roomId: string;
  mode: ChatMode;
  partnerSessionId: string;
  initiator: boolean;
  sharedInterests: string[];
  partnerLanguage: string;
  connectedAt: string;
}

export interface AdminUserDTO {
  adminId: string;
  email: string;
  role: AdminRole;
  createdAt: string;
  lastLoginAt?: string;
}

export interface ReportDTO {
  reportId: string;
  reporterSessionId: string;
  reportedSessionId: string;
  roomId?: string;
  mode: ChatMode;
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  adminNotes?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface BlockedUserDTO {
  blockId: string;
  blockerSessionId: string;
  blockedSessionId: string;
  scope: 'pair' | 'global';
  reason: string;
  blockedBy: 'user' | 'admin';
  expiresAt?: string;
  createdAt: string;
}

export interface ModerationEventDTO {
  eventId: string;
  type:
    | 'spam_blocked'
    | 'content_filtered'
    | 'report_submitted'
    | 'user_blocked'
    | 'admin_ban'
    | 'admin_unblock'
    | 'admin_disconnect'
    | 'admin_login'
    | 'admin_setup'
    | 'rate_limited';
  severity: 'info' | 'warning' | 'critical';
  sessionId?: string;
  adminId?: string;
  details: string;
  createdAt: string;
}

export interface ActiveSessionDTO {
  sessionId: string;
  socketId: string;
  mode: ChatMode;
  status: 'idle' | 'queued' | 'matched';
  roomId?: string;
  language: string;
  interestsCount: number;
  connectedAt: string;
}

export interface AdminDashboardDTO {
  metrics: {
    totalVisitors: number;
    activeUsers: number;
    queuedUsers: number;
    activeTextConversations: number;
    activeVoiceConversations: number;
    activeVideoConversations: number;
    totalReports: number;
    openReports: number;
    blockedUsers: number;
  };
  storageEngine: 'mongodb' | 'memory';
  hasTurnServer: boolean;
  adminConfiguredViaEnv: boolean;
  recentEvents: ModerationEventDTO[];
}

export const SUPPORTED_LANGUAGES = [
  'Worldwide',
  'English',
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Portuguese',
  'Japanese',
  'Korean',
  'Arabic',
  'Mandarin',
  'Italian',
  'Dutch',
  'Turkish',
  'Russian',
] as const;

export const SUGGESTED_INTERESTS = [
  'Music',
  'Technology',
  'Gaming',
  'Travel',
  'Movies',
  'Books',
  'Art',
  'Science',
  'Sports',
  'Food',
  'Photography',
  'Languages',
  'Philosophy',
  'Startups',
  'Fitness',
  'Design',
] as const;
