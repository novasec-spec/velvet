import type { PlanId } from './types';

// Keep in sync with supabase/functions/vl-payments/index.ts (the server is the source of truth for price).
export const PLANS: { id: PlanId; label: string; price: number; per: string; note?: string }[] = [
  { id: 'week', label: '1 week', price: 199, per: 'KES 199 / week' },
  { id: 'month', label: '1 month', price: 599, per: 'KES 599 / month', note: 'Most popular' },
  { id: 'quarter', label: '3 months', price: 1499, per: 'KES 500 / month', note: 'Save 17%' },
];

export const PREMIUM_PERKS: { icon: string; title: string; body: string }[] = [
  { icon: 'infinite', title: 'Unlimited likes', body: 'No 25-a-day cap.' },
  { icon: 'eye', title: 'See who likes you', body: 'Match instantly with people who already liked you.' },
  { icon: 'chatbubbles', title: 'Message without a match', body: 'Slide into DMs directly.' },
  { icon: 'star', title: 'Super likes', body: 'Stand out at the top of their stack.' },
  { icon: 'flash', title: 'Daily boost', body: '30 minutes at the front of Discover.' },
  { icon: 'glasses', title: 'Incognito mode', body: 'Only people you like can see you.' },
  { icon: 'lock-open', title: 'Premium-only posts', body: 'Post and view exclusive content.' },
  { icon: 'ribbon', title: 'Premium badge', body: 'Show you are serious.' },
];
