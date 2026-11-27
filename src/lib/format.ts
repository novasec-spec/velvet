import type { Gender, Profile } from './types';

export function ageFrom(birthdate: string): number {
  const b = new Date(birthdate + 'T00:00:00');
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

export function isPremium(p?: Pick<Profile, 'premium_until'> | null): boolean {
  return !!p?.premium_until && new Date(p.premium_until).getTime() > Date.now();
}

export function isVerified(p?: Pick<Profile, 'verification_status'> | null): boolean {
  return p?.verification_status === 'verified';
}

export function timeAgo(iso: string): string {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString();
}

export function clockTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function isOnline(iso?: string | null): boolean {
  return !!iso && Date.now() - new Date(iso).getTime() < 5 * 60 * 1000;
}

export function errMsg(e: unknown): string {
  if (!e) return 'Something went wrong.';
  if (typeof e === 'string') return e;
  const anyE = e as { message?: string; error_description?: string };
  return anyE.message || anyE.error_description || 'Something went wrong.';
}

export const GENDERS: { id: Gender; label: string }[] = [
  { id: 'woman', label: 'Woman' },
  { id: 'man', label: 'Man' },
  { id: 'nonbinary', label: 'Non-binary' },
  { id: 'trans_woman', label: 'Trans woman' },
  { id: 'trans_man', label: 'Trans man' },
  { id: 'other', label: 'Other' },
];

export const genderLabel = (g: Gender) => GENDERS.find((x) => x.id === g)?.label ?? g;

export const INTENTIONS = [
  { id: 'casual', label: 'Casual fun' },
  { id: 'dating', label: 'Dating' },
  { id: 'fwb', label: 'Friends with benefits' },
  { id: 'chat', label: 'Flirty chat' },
  { id: 'video', label: 'Video dates' },
  { id: 'friends', label: 'New friends' },
  { id: 'couples', label: 'Couples & groups' },
];

export const intentionLabel = (id: string) => INTENTIONS.find((x) => x.id === id)?.label ?? id;

export const INTERESTS = [
  'Nightlife', 'Travel', 'Fitness', 'Music', 'Foodie', 'Movies', 'Gaming', 'Art',
  'Dancing', 'Outdoors', 'Fashion', 'Books', 'Cooking', 'Wine', 'Photography', 'Beach',
  'Cars', 'Tech', 'Yoga', 'Kink-friendly', 'Roleplay', 'Spontaneous', 'Romantic', 'Adventurous',
];

/** Parses DD/MM/YYYY into an ISO date, or null when invalid. */
export function parseDob(dd: string, mm: string, yyyy: string): string | null {
  const d = Number(dd), m = Number(mm), y = Number(yyyy);
  if (!d || !m || !y || yyyy.length !== 4) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
}

/** Normalises Kenyan phone input to 2547XXXXXXXX / 2541XXXXXXXX. */
export function normaliseKePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  let n = digits;
  if (n.startsWith('0')) n = '254' + n.slice(1);
  else if (n.startsWith('7') || n.startsWith('1')) n = '254' + n;
  if (!/^254[17]\d{8}$/.test(n)) return null;
  return n;
}

// ---------- v2 profile details ----------
export const BODY_TYPES = ['Slim', 'Athletic', 'Average', 'Curvy', 'Muscular', 'Thick', 'Plus-size'];
export const RELATIONSHIP = ['Single', 'Open relationship', 'Married', 'Couple', 'Complicated', 'Rather not say'];
export const DRINKING = ['Never', 'Socially', 'Often'];
export const SMOKING = ['Never', 'Socially', 'Often'];
export const LANGUAGES = ['English', 'Swahili', 'Sheng', 'French', 'Arabic', 'Somali', 'Kikuyu', 'Luo', 'Luhya', 'Kalenjin', 'Kamba', 'German', 'Spanish', 'Chinese'];
export const PROMPT_QUESTIONS = [
  'My ideal first date',
  'I get way too excited about',
  'The fastest way to my heart',
  'Green flags I look for',
  "Don't message me if",
  'My most irrational fear',
  'Two truths and a lie',
  'A perfect night in looks like',
  "I'm secretly really into",
  'Turn-ons',
  'Let me know if you are',
  'After dark, I am',
];

export const opts = (xs: string[]) => xs.map((x) => ({ id: x, label: x }));

export function distanceLabel(km: number | null | undefined): string | null {
  if (km === null || km === undefined) return null;
  if (km < 1) return 'Less than 1 km away';
  return `${km} km away`;
}

export function isAvailable(p?: Pick<Profile, 'available_until'> | null): boolean {
  return !!p?.available_until && new Date(p.available_until).getTime() > Date.now();
}

/** Online only if they allow showing it. */
export function showsOnline(p?: Pick<Profile, 'last_active_at' | 'show_online'> | null): boolean {
  return !!p && p.show_online !== false && isOnline(p.last_active_at);
}

export function heightLabel(cm?: number | null) {
  if (!cm) return null;
  const inches = Math.round(cm / 2.54);
  return `${cm} cm (${Math.floor(inches / 12)}'${inches % 12}")`;
}

/** Profile completeness with the next things to do. */
export function profileCompleteness(p: Profile | null | undefined) {
  if (!p) return { pct: 0, missing: [] as { key: string; label: string; route: string }[] };
  const checks: { key: string; label: string; route: string; ok: boolean }[] = [
    { key: 'photos', label: 'Add at least 3 photos', route: '/edit-profile', ok: p.photo_paths.length >= 3 },
    { key: 'bio', label: 'Write a short bio', route: '/edit-profile', ok: p.bio.trim().length >= 20 },
    { key: 'prompts', label: 'Answer a prompt', route: '/edit-profile', ok: (p.prompts?.length ?? 0) > 0 },
    { key: 'interests', label: 'Pick 3+ interests', route: '/edit-profile', ok: p.interests.length >= 3 },
    { key: 'details', label: 'Add your details (height, body type...)', route: '/edit-profile', ok: !!(p.body_type || p.height_cm || p.relationship_status) },
    { key: 'verify', label: 'Verify your ID', route: '/verify', ok: p.verification_status === 'verified' },
  ];
  const done = checks.filter((c) => c.ok).length;
  return {
    pct: Math.round((done / checks.length) * 100),
    missing: checks.filter((c) => !c.ok).map(({ key, label, route }) => ({ key, label, route })),
  };
}
