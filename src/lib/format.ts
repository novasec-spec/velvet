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
