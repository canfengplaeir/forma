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
    name: '暖象牙 · 深曜石',
    tagline: '默认建筑极简风，高对比护眼',
    swatches: ['#F7F6F2', '#090A0E', '#2563EB'],
    light: {
      bg: '#f7f6f2',
      sidebar: '#efeee9',
      surface: '#ffffff',
      accent: '#2563eb',
      glowA: 'rgba(37, 99, 235, 0.065)',
      glowB: 'rgba(16, 185, 129, 0.045)',
    },
    dark: {
      bg: '#090a0e',
      sidebar: '#0e1015',
      surface: '#14161d',
      accent: '#38bdf8',
      glowA: 'rgba(56, 189, 248, 0.085)',
      glowB: 'rgba(99, 102, 241, 0.06)',
    },
  },
  {
    id: 'nordic',
    name: '北欧冷雾 · 极夜蓝',
    tagline: '清爽冰川灰蓝，理性高效',
    swatches: ['#F3F6FA', '#0B101B', '#0284C7'],
    light: {
      bg: '#f3f6fa',
      sidebar: '#e8eef6',
      surface: '#ffffff',
      accent: '#0284c7',
      glowA: 'rgba(2, 132, 199, 0.075)',
      glowB: 'rgba(56, 189, 248, 0.05)',
    },
    dark: {
      bg: '#090e18',
      sidebar: '#0e1524',
      surface: '#131d30',
      accent: '#38bdf8',
      glowA: 'rgba(14, 165, 233, 0.1)',
      glowB: 'rgba(59, 130, 246, 0.07)',
    },
  },
  {
    id: 'matcha',
    name: '京都纸绿 · 深苔森林',
    tagline: '低疲劳阅读纸感，沉浸学习首选',
    swatches: ['#F4F6F1', '#0B120F', '#059669'],
    light: {
      bg: '#f4f6f1',
      sidebar: '#e9eee4',
      surface: '#fcfdf9',
      accent: '#059669',
      glowA: 'rgba(5, 150, 105, 0.07)',
      glowB: 'rgba(20, 184, 166, 0.05)',
    },
    dark: {
      bg: '#09100d',
      sidebar: '#0e1814',
      surface: '#13201b',
      accent: '#34d399',
      glowA: 'rgba(16, 185, 129, 0.09)',
      glowB: 'rgba(45, 212, 191, 0.06)',
    },
  },
  {
    id: 'amber',
    name: '琥珀羊皮 · 深夜书房',
    tagline: '温润暖棕色调，夜间护眼阅读',
    swatches: ['#F9F5EE', '#120F0C', '#D97706'],
    light: {
      bg: '#f9f5ee',
      sidebar: '#f1eadf',
      surface: '#fffdfa',
      accent: '#d97706',
      glowA: 'rgba(217, 119, 6, 0.07)',
      glowB: 'rgba(245, 158, 11, 0.05)',
    },
    dark: {
      bg: '#100d0a',
      sidebar: '#17130f',
      surface: '#1f1a14',
      accent: '#fbbf24',
      glowA: 'rgba(245, 158, 11, 0.085)',
      glowB: 'rgba(234, 88, 12, 0.055)',
    },
  },
  {
    id: 'cobalt',
    name: '星云紫灰 · 极客霓虹',
    tagline: '精致开发者工坊，锐利靛蓝光感',
    swatches: ['#F5F4FA', '#0B0A14', '#6366F1'],
    light: {
      bg: '#f5f4fa',
      sidebar: '#eceaf5',
      surface: '#ffffff',
      accent: '#6366f1',
      glowA: 'rgba(99, 102, 241, 0.075)',
      glowB: 'rgba(168, 85, 247, 0.05)',
    },
    dark: {
      bg: '#0a0913',
      sidebar: '#100f1e',
      surface: '#161529',
      accent: '#818cf8',
      glowA: 'rgba(99, 102, 241, 0.11)',
      glowB: 'rgba(192, 132, 252, 0.07)',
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
