export type Gender = 'woman' | 'man' | 'nonbinary' | 'trans_woman' | 'trans_man' | 'other';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface Profile {
  id: string;
  display_name: string;
  birthdate: string;
  gender: Gender;
  looking_for: Gender[];
  intentions: string[];
  bio: string;
  city: string;
  interests: string[];
  avatar_path: string | null;
  photo_paths: string[];
  show_explicit: boolean;
  incognito: boolean;
  verification_status: VerificationStatus;
  role: 'user' | 'admin';
  is_banned: boolean;
  under_review: boolean;
  premium_until: string | null;
  boost_until: string | null;
  last_active_at: string;
  created_at: string;
  // v2 details (all optional so older rows/types keep working)
  pronouns?: string;
  height_cm?: number | null;
  body_type?: string;
  relationship_status?: string;
  languages?: string[];
  drinking?: string;
  smoking?: string;
  prompts?: Prompt[];
  available_until?: string | null;
  show_online?: boolean;
  show_distance?: boolean;
  dm_policy?: 'everyone' | 'verified' | 'matches';
  discover_prefs?: DiscoverPrefs;
}

export interface Prompt {
  q: string;
  a: string;
}

export interface DiscoverPrefs {
  genders?: Gender[];
  age_min?: number;
  age_max?: number;
  max_km?: number | null;
  verified_only?: boolean;
  online_only?: boolean;
  available_only?: boolean;
}

export interface DiscoverRow {
  profile: Profile;
  distance_km: number | null;
}

export type NotificationKind =
  | 'like'
  | 'super'
  | 'match'
  | 'comment'
  | 'post_like'
  | 'album_request'
  | 'album_granted'
  | 'verification'
  | 'payment'
  | 'system';

export interface AppNotification {
  id: string;
  user_id: string;
  kind: NotificationKind;
  actor_id: string | null;
  ref_id: string | null;
  body: string;
  read_at: string | null;
  created_at: string;
  actor?: Pick<Profile, 'id' | 'display_name' | 'avatar_path'> | null;
}

export interface PrivatePhoto {
  id: string;
  owner_id: string;
  path: string;
  is_explicit: boolean;
  created_at: string;
}

export interface Match {
  id: string;
  user_a: string;
  user_b: string;
  source: 'mutual' | 'direct';
  started_by: string | null;
  last_message_at: string | null;
  created_at: string;
}

export interface Message {
  id: string;
  match_id: string;
  sender_id: string;
  kind: 'text' | 'image' | 'call';
  body: string;
  media_path: string | null;
  is_explicit: boolean;
  hidden: boolean;
  read_at: string | null;
  created_at: string;
}

export interface Post {
  id: string;
  author_id: string;
  body: string;
  media_paths: string[];
  is_explicit: boolean;
  visibility: 'public' | 'matches' | 'premium';
  consent_confirmed: boolean;
  status: 'visible' | 'hidden' | 'removed';
  like_count: number;
  comment_count: number;
  created_at: string;
  author?: Pick<Profile, 'id' | 'display_name' | 'avatar_path' | 'verification_status' | 'premium_until'> | null;
}

export interface Comment {
  id: string;
  post_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author?: Pick<Profile, 'id' | 'display_name' | 'avatar_path'> | null;
}

export interface Call {
  id: string;
  match_id: string;
  caller_id: string;
  callee_id: string;
  status: 'ringing' | 'accepted' | 'declined' | 'ended' | 'missed';
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
}

export type ReportTarget = 'profile' | 'post' | 'message' | 'comment';
export type ReportReason =
  | 'underage'
  | 'non_consensual'
  | 'harassment'
  | 'spam'
  | 'scam'
  | 'illegal'
  | 'impersonation'
  | 'other';

export interface Report {
  id: string;
  reporter_id: string;
  target_type: ReportTarget;
  target_id: string;
  target_user_id: string | null;
  reason: ReportReason;
  details: string;
  status: 'open' | 'actioned' | 'dismissed';
  created_at: string;
}

export interface Verification {
  id: string;
  user_id: string;
  id_doc_path: string;
  selfie_path: string;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string;
  created_at: string;
}

export interface Payment {
  id: string;
  plan: PlanId;
  amount: number;
  currency: string;
  method: 'mpesa' | 'checkout';
  status: 'pending' | 'processing' | 'paid' | 'failed';
  checkout_url: string | null;
  failed_reason: string | null;
  created_at: string;
  paid_at: string | null;
}

export type PlanId = 'week' | 'month' | 'quarter';
