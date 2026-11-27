export const colors = {
  bg: '#0B0710',
  surface: '#150F1E',
  surface2: '#1E1629',
  surface3: '#281E37',
  border: '#2E2340',
  text: '#F6EFFF',
  muted: '#A99BC0',
  faint: '#6E6385',
  accent: '#E8457E',
  accentSoft: 'rgba(232,69,126,0.16)',
  violet: '#8B5CF6',
  violetSoft: 'rgba(139,92,246,0.16)',
  gold: '#F5B942',
  goldSoft: 'rgba(245,185,66,0.14)',
  success: '#34D399',
  danger: '#F87171',
  overlay: 'rgba(5,3,8,0.72)',
} as const;

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const gradients = {
  brand: ['#E8457E', '#8B5CF6'] as const,
  gold: ['#F5B942', '#E8457E'] as const,
  fade: ['transparent', 'rgba(11,7,16,0.96)'] as const,
};

export const MAX_WIDTH = 560;
