export interface ThemeColorSet {
  bg: string;
  sidebar: string;
  surface: string;
  accent: string;
  glowA: string;
  glowB: string;
}

export interface StudioThemePreset {
  id: string;
  name: string;
  tagline: string;
  swatches: [string, string, string];
  light: ThemeColorSet;
  dark: ThemeColorSet;
}

export const BUILTIN_STUDIO_THEMES: StudioThemePreset[] = [
  {
    id: 'alabaster',
    name: '素纸 · 石墨',
    tagline: '克制中性暖白与深石墨，长时阅读不累眼',
    swatches: ['#F9F8F6', '#111113', '#2563EB'],
    light: {
      bg: '#f9f8f6',
      sidebar: '#f3f2ee',
      surface: '#ffffff',
      accent: '#2563eb',
      glowA: 'transparent',
      glowB: 'transparent',
    },
    dark: {
      bg: '#111113',
      sidebar: '#161618',
      surface: '#1b1b1e',
      accent: '#60a5fa',
      glowA: 'transparent',
      glowB: 'transparent',
    },
  },
  {
    id: 'nordic',
    name: '冷雾 · 暮蓝',
    tagline: '冷静清爽灰蓝，理性高效',
    swatches: ['#F5F7FA', '#0F131A', '#0284C7'],
    light: {
      bg: '#f5f7fa',
      sidebar: '#edf1f7',
      surface: '#ffffff',
      accent: '#0284c7',
      glowA: 'transparent',
      glowB: 'transparent',
    },
    dark: {
      bg: '#0f131a',
      sidebar: '#141923',
      surface: '#19202c',
      accent: '#38bdf8',
      glowA: 'transparent',
      glowB: 'transparent',
    },
  },
  {
    id: 'matcha',
    name: '竹纸 · 苔绿',
    tagline: '自然护眼绿灰纸感，适合深度阅读',
    swatches: ['#F5F7F3', '#101512', '#059669'],
    light: {
      bg: '#f5f7f3',
      sidebar: '#ecf0e8',
      surface: '#fdfefd',
      accent: '#059669',
      glowA: 'transparent',
      glowB: 'transparent',
    },
    dark: {
      bg: '#101512',
      sidebar: '#151c18',
      surface: '#1a231e',
      accent: '#34d399',
      glowA: 'transparent',
      glowB: 'transparent',
    },
  },
  {
    id: 'amber',
    name: '羊皮 · 书房',
    tagline: '温润米棕纸色，柔和夜间书房观感',
    swatches: ['#F9F6F0', '#15120F', '#B45309'],
    light: {
      bg: '#f9f6f0',
      sidebar: '#f1ece2',
      surface: '#fffdfa',
      accent: '#b45309',
      glowA: 'transparent',
      glowB: 'transparent',
    },
    dark: {
      bg: '#15120f',
      sidebar: '#1b1713',
      surface: '#221d18',
      accent: '#f59e0b',
      glowA: 'transparent',
      glowB: 'transparent',
    },
  },
  {
    id: 'cobalt',
    name: '灰薰 · 靛黑',
    tagline: '沉稳冷灰紫调，克制开发者工作台',
    swatches: ['#F6F5F9', '#121118', '#4F46E5'],
    light: {
      bg: '#f6f5f9',
      sidebar: '#eeecf4',
      surface: '#ffffff',
      accent: '#4f46e5',
      glowA: 'transparent',
      glowB: 'transparent',
    },
    dark: {
      bg: '#121118',
      sidebar: '#171620',
      surface: '#1d1c28',
      accent: '#818cf8',
      glowA: 'transparent',
      glowB: 'transparent',
    },
  },
];

export function resolveStudioTheme(
  themeId: string | undefined,
  extraThemes: StudioThemePreset[] = [],
): StudioThemePreset {
  const all = [...BUILTIN_STUDIO_THEMES, ...extraThemes];
  return all.find((t) => t.id === themeId) ?? BUILTIN_STUDIO_THEMES[0];
}
