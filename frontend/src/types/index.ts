// Domain & API Types for Elderly Guardian AI
// Pure type-only exports compatible with tsconfig `verbatimModuleSyntax` and `erasableSyntaxOnly`.

// ============================================================================
// Common / Navigation / UI
// ============================================================================

export type SupportedLang =
  | 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'gu' | 'mr' | 'pa' | 'or'
  | 'ur' | 'as' | 'mai' | 'sat' | 'ks' | 'ne' | 'kok' | 'sd' | 'doi' | 'mni' | 'brx' | 'sa';

export type AppTab = 'home' | 'meds' | 'docs' | 'stats' | 'face' | 'predict' | 'admin' | 'chat';

export type AdminSubTab =
  | 'overview'
  | 'content'
  | 'media'
  | 'users'
  | 'moderation'
  | 'evolution'
  | 'map'
  | 'logs'
  | 'monitor'
  | 'settings'
  | 'profile';

export type AIState = 'idle' | 'continuous' | 'listening' | 'processing' | 'speaking';

export interface ConfirmModalState {
  title: string;
  message: string;
  onConfirm: () => void | Promise<void>;
  confirmLabel?: string;
  cancelLabel?: string;
  type?: 'danger' | 'info';
}

export interface ApiSuccessResponse {
  success: boolean;
  message?: string;
  detail?: string;
}

// ============================================================================
// Auth, User & Settings
// ============================================================================

export type UserRole = 'user' | 'staff' | 'moderator' | 'admin';

export interface UserSettings {
  name?: string;
  phone?: string | null;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  preferred_language?: string;
  voice_enabled?: boolean;
  ai_enabled?: boolean;
  voice_reminders_enabled?: boolean;
  ai_language?: string;
  preferred_voice_uri?: string;
  ai_always_active?: boolean;
  ai_voice_model?: string;
  ai_voice_pitch?: number;
  ai_voice_clarity?: number;
  location_sharing_enabled?: boolean;
  simple_mode?: boolean;
}

export interface User extends UserSettings {
  id: number;
  user_id?: number;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole | string;
  banned_until?: string | null;
  ban_reason?: string | null;
  avatar_url?: string | null;
  created_at?: string;
}

export interface AuthResponse {
  success: boolean;
  user: User;
  access_token: string;
  token_type: string;
  detail?: string;
}

export interface MeResponse {
  success: boolean;
  user: User;
}

export interface SettingsUpdateResponse {
  success: boolean;
  user: User | null;
}

export interface UserStatusResponse {
  role: string;
  banned_until: string | null;
  name: string;
  ban_reason: string | null;
  avatar_url: string | null;
}

// ============================================================================
// Medicines & OCR
// ============================================================================

export type MedicineFrequency = 'daily' | 'weekly' | 'monthly' | 'every_other_day' | (string & {});

export interface Medicine {
  id: number;
  user_id?: number;
  name: string;
  dosage: string;
  time: string;
  after_meal: boolean;
  taken: boolean;
  frequency?: MedicineFrequency;
  end_date?: string | null;
  last_taken_at?: string | null;
}

export interface MedicinePayload {
  id?: number;
  user_id?: number;
  name: string;
  dosage: string;
  time: string;
  after_meal: boolean;
  frequency?: MedicineFrequency;
  end_date?: string | null;
  taken?: boolean;
}

export interface MedicineHistoryItem {
  id: number;
  medicine_id: number | null;
  medicine_name: string;
  status: 'taken' | 'missed' | string;
  taken_at: string;
}

export type GroupedMedicineHistory = Record<
  string,
  {
    taken: MedicineHistoryItem[];
    missed: MedicineHistoryItem[];
  }
>;

export interface MissedMedicineItem {
  name: string;
  dosage: string;
  scheduled_time: string;
  status: string;
}

export interface OcrMedicationItem {
  name: string;
  dosage: string;
  timing: string;
}

export interface ReviewableOcrMedication {
  id: string;
  name: string;
  dosage: string;
  time: string;
  after_meal: boolean;
  timing?: string;
}

export interface MedicinesListResponse {
  medicines: Medicine[];
}

export interface MedicineCreateResponse {
  success: boolean;
  medicine: Medicine;
}

export interface MedicineHistoryResponse {
  success: boolean;
  history: MedicineHistoryItem[];
}

export interface OcrPrescriptionResponse {
  success: boolean;
  medications: OcrMedicationItem[];
}

// ============================================================================
// Vitals & Health Analysis
// ============================================================================

export interface Vitals {
  bp: {
    systolic: number;
    diastolic: number;
    last_checked: string;
  };
  sugar: {
    level: number;
    last_checked: string;
  };
  heart_rate: {
    bpm: number;
    last_checked: string;
  };
}

export interface VitalsPayload {
  user_id?: number;
  bp_systolic: number;
  bp_diastolic: number;
  sugar_level: number;
  heart_rate: number;
  notes?: string;
}

export interface VitalsHistoryRecord {
  bp_systolic: number;
  bp_diastolic: number;
  sugar_level: number;
  heart_rate: number;
  notes: string;
  recorded_at: string;
}

export interface VitalsLegacyAnalysis {
  bp_status?: string;
  sugar_status?: string;
  heart_status?: string;
}

export interface VitalsSaveResponse {
  success: boolean;
  analysis?: VitalsLegacyAnalysis | null;
}

export interface VitalsHistoryResponse {
  history: VitalsHistoryRecord[];
}

export interface HealthAnalysisResult {
  analysis: string;
  recommendations: string[];
}

// ============================================================================
// Appointments & AI Assistant
// ============================================================================

export interface Appointment {
  id: number;
  user_id?: number;
  doctor_name: string;
  doctorName?: string;
  date: string;
  time: string;
  reason: string;
}

export interface AppointmentsListResponse {
  appointments: Appointment[];
}

export interface AppointmentCreateResponse {
  success: boolean;
  appointment: Appointment;
}

export interface ParsedAppointmentEntities {
  doctor: string;
  date: string;
  time: string;
  reason: string;
}

export interface VoiceParseResponse {
  success: boolean;
  entities: ParsedAppointmentEntities;
}

export interface AIChatParameters {
  target?: string;
  destination?: string;
  id?: string;
  preferred_language?: string;
  identifier?: string;
  field_name?: string;
  value?: string;
  [key: string]: unknown;
}

export interface AIChatResponse {
  response: string;
  response_text: string;
  intent: 'chat' | 'navigate' | 'ui_navigate' | 'update_settings' | 'ui_click' | 'ui_fill_form' | string;
  parameters: AIChatParameters;
}

// ============================================================================
// Vision Wellness Screening
// ============================================================================

export interface FaceLevelDetection {
  level: string;
  confidence: number;
}

export interface FaceBooleanDetection {
  detected: boolean;
  confidence: number;
}

export type FaceDetectionItem = FaceLevelDetection | FaceBooleanDetection;

export interface FaceAnalysisResult {
  status: string;
  accuracy: number;
  detections: {
    fatigue: FaceLevelDetection;
    jaundice: FaceBooleanDetection;
    stress: FaceLevelDetection;
    dehydration: FaceBooleanDetection;
    anemia: FaceBooleanDetection;
    [key: string]: FaceDetectionItem;
  };
  vitals_estimated: {
    heart_rate: number;
    blood_pressure: string;
    oxygen_saturation: number;
  };
  summary: string;
  recommendations: string[];
}

export type PredictionSeverity = 'Low' | 'Mild' | 'Moderate' | 'High';

export interface DiseasePredictionItem {
  condition: string;
  probability: number;
  severity: PredictionSeverity;
}

export interface DiseasePredictionResult {
  predictions: DiseasePredictionItem[];
  primary_assessment: string;
  recommendations: string[];
  confidence: number;
  disclaimer: string;
}

// ============================================================================
// Community Chat, Channels, DMs & WebSockets
// ============================================================================

export type ChannelRoleType = 'owner' | 'moderator' | 'member';

export interface Channel {
  id: string;
  name: string;
  type: 'text' | 'voice' | string;
  is_protected: boolean;
  read_only: boolean;
  whitelisted_users?: number[];
  last_message_at?: string | null;
  last_message_by?: number | null;
}

export interface ChatMessage {
  id: number;
  user_id: number;
  user_name: string;
  message: string;
  timestamp: string;
  channel?: string;
  reply_to_id?: number | null;
  attachment_url?: string | null;
  attachment_type?: string | null;
  is_deleted?: number;
}

export interface ChannelRoleAssignment {
  id?: number;
  channel_id?: string;
  user_id: number;
  role: ChannelRoleType | string;
  user_name: string;
  user_email?: string;
  created_at?: string;
}

export interface ChannelBan {
  user_id: number;
  user_name: string | null;
  reason: string;
  timestamp: string;
}

export interface CommunityUser {
  id: number;
  name: string;
  role: string;
  banned_until?: string | null;
  ban_reason?: string | null;
  is_banned_in_channel?: boolean;
  channel_ban_reason?: string | null;
  avatar_url?: string | null;
}

export interface DMConversation {
  user_id: number;
  name: string;
  role: string;
  avatar_url?: string | null;
  last_message_at: string;
  last_message?: string | null;
  unread_count: number;
}

export interface DMMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  message: string;
  sender_name?: string;
  sender_avatar?: string | null;
  attachment_url?: string | null;
  attachment_type?: string | null;
  read?: number;
  timestamp: string;
  is_deleted?: number;
}

export interface ChatContextMenuUser {
  id: number;
  name: string;
  role?: string;
  banned_until?: string | null;
  ban_reason?: string | null;
  is_banned_in_channel?: boolean;
  channel_ban_reason?: string | null;
  avatar_url?: string | null;
}

export type ChatContextMenuState =
  | { x: number; y: number; type: 'user'; data: ChatContextMenuUser }
  | { x: number; y: number; type: 'message'; data: ChatMessage | DMMessage }
  | { x: number; y: number; type: 'channel'; data: Channel };

export type ChatWebSocketEvent =
  | { type: 'new_message'; message: ChatMessage }
  | { type: 'edit_message'; id: number; message: string }
  | { type: 'delete_message'; id: number }
  | { type: 'channel_cleared'; channel: string };

export interface UploadResponse {
  url: string;
  filename: string;
  type: string;
  size: number;
}

export interface ChannelsListResponse {
  channels: Channel[];
}

export interface ChatHistoryResponse {
  history: ChatMessage[];
}

export interface ChatSendResponse {
  success: boolean;
  id: number;
}

export interface ChannelRolesResponse {
  roles: ChannelRoleAssignment[];
}

export interface UserChannelRoleResponse {
  role: string | null;
  is_moderator: boolean;
}

export interface ChannelBansResponse {
  bans: ChannelBan[];
}

export interface UserChannelBansResponse {
  banned_channels: Record<string, string>;
}

export interface CommunityUsersResponse {
  users: CommunityUser[];
}

export interface DMConversationsResponse {
  conversations: DMConversation[];
}

export interface DMMessagesResponse {
  messages: DMMessage[];
}

export interface DMSendResponse {
  success: boolean;
  message: DMMessage;
}

export interface DMBlockStatusResponse {
  blocked: boolean;
}

export interface DMBlockedIdsResponse {
  blocked_ids: number[];
}

// ============================================================================
// Admin Suite
// ============================================================================

export interface AdminStats {
  total_users: number;
  total_content: number;
  total_media: number;
  total_logs: number;
  pending_reports: number;
  storage_used: string;
  uptime?: string;
}

export interface AdminAnalyticsStats {
  total_users: number;
  new_users_7d: number;
  active_users_7d: number;
  total_vitals: number;
  total_medicines: number;
  total_appointments: number;
  total_messages: number;
  pending_reports: number;
  banned_users: number;
  storage_used: string;
}

export interface AdminAnalytics {
  stats?: AdminAnalyticsStats;
  total_users?: number;
  new_users_7d?: number;
  active_users_7d?: number;
  pending_reports?: number;
  total_messages?: number;
  labels: string[];
  values: number[];
}

export interface AdminTask {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low' | string;
  status: string;
  label?: string;
  count?: number;
  highlight?: boolean;
}

export interface Report {
  id: number;
  reporter_id: number;
  reporter_name: string;
  reported_id: number;
  reported_name: string;
  channel_id: string | null;
  channel_name: string | null;
  reason: string;
  status?: string;
  timestamp: string;
}

export interface AuditLog {
  id: number;
  user_id: number | null;
  user_name?: string;
  action: string;
  resource?: string | null;
  details?: string | null;
  timestamp: string;
}

export type ContentType = 'article' | 'page';
export type ContentStatus = 'draft' | 'published';

export interface ContentItem {
  id: number;
  title: string;
  body: string;
  type: ContentType | string;
  author_id?: number | null;
  status: ContentStatus | string;
  created_at?: string;
  updated_at: string;
}

export interface MediaAsset {
  id: number;
  filename: string;
  url: string;
  file_type: string;
  size: number;
  uploader_id?: number | null;
  created_at: string;
}

export interface SiteBranding {
  site_name?: string;
  email?: string;
  primary_color?: string;
  secondary_color?: string;
  surface_color?: string;
  accent_color?: string;
  [key: string]: string | undefined;
}

export interface SiteConfig {
  two_factor_enforced?: boolean;
  session_timeout_enabled?: boolean;
  ip_whitelist_enabled?: boolean;
  audit_logging_enabled?: boolean;
  google_analytics_active?: boolean;
  sendgrid_active?: boolean;
  slack_notifications_active?: boolean;
  project_crm_active?: boolean;
  [key: string]: boolean | string | number | undefined;
}

export interface SiteSettings {
  branding: SiteBranding;
  config: SiteConfig;
  updated_at?: string;
}

export interface SystemMonitorStats {
  cpu: {
    percent: number;
    cores: number;
    history: number[];
  };
  db: {
    latency: number;
    rpm: number;
    load: number;
    nodes: number;
  };
  network: {
    throughput: number;
    nodes_online: number;
    load: number;
    ping: number;
  };
  system: {
    uptime: string;
    temp: number;
    requests: number;
    error_rate: number;
  };
}

export interface EvolutionProposal {
  id: string;
  title: string;
  description: string;
  type: 'UI' | 'Feature' | 'Performance' | string;
  difficulty: 'Low' | 'Medium' | 'High' | string;
  technical_blueprint?: string;
}

export interface UserLocation {
  user_id: number;
  lat: number;
  lng: number;
  last_seen: string;
  name: string;
  email: string;
}

export interface AdminTasksResponse {
  tasks: AdminTask[];
}

export interface AdminUsersResponse {
  users: User[];
}

export interface AdminReportsResponse {
  reports: Report[];
}

export interface AuditLogsResponse {
  logs: AuditLog[];
}

export interface AdminContentResponse {
  content: ContentItem[];
}

export interface AdminMediaResponse {
  media: MediaAsset[];
}

export interface AdminLocationsResponse {
  locations: UserLocation[];
}

export interface EvolutionProposalsResponse {
  proposals: EvolutionProposal[];
}

export interface EvolutionApplyResponse {
  success: boolean;
  id: string;
  message: string;
}

// ============================================================================
// Web Speech API & Audio Helpers (Eliminates `any` in App/VoiceBooking/Hooks)
// ============================================================================

export interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
  readonly confidence: number;
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error: string;
  readonly message?: string;
}

export interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export interface WindowWithBrowserAPIs extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
  webkitAudioContext?: typeof AudioContext;
}
