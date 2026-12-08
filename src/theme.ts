/* 统一主题令牌配置：修改一处即可全局同步顶栏、组件、交互态与座位画布颜色 */

export type ThemePresetKey = 'eco-green' | 'corp-blue' | 'gov-red'

export interface ThemePreset {
  key: ThemePresetKey
  name: string
  description: string
  swatch: string
  vars: Record<string, string>
}

export const THEME_PRESETS: Record<ThemePresetKey, ThemePreset> = {
  'gov-red': {
    key: 'gov-red',
    name: '党建国旗红',
    description: '纯正中国国旗红配微金点缀与纯白高亮，庄重明快、提气大方',
    swatch: '#DE2910',
    vars: {
      '--primary': 'oklch(0.51 0.21 27)',
      '--primary-foreground': 'oklch(0.995 0 0)',
      '--ring': 'oklch(0.57 0.22 29)',
      '--header-bg': '#C8161D',
      '--header-fg': '#FFFFFF',
      '--header-muted': 'rgba(255, 255, 255, 0.86)',
      '--header-active-bg': '#FFFFFF',
      '--header-active-fg': '#B81414',
      '--header-accent': '#F2C12E',
      '--brand-soft': '#FFF1F0',
      '--brand-soft-hover': '#FFE1DE',
      '--brand-border': '#F5B5B0',
      '--brand-text': '#B51814',
      '--canvas-bg': '#F6F3F2',
      '--canvas-accent': '#D11D18',
      '--canvas-accent-soft': 'rgba(209, 29, 24, 0.14)',
      '--canvas-seat-fill': '#FFF1F0',
      '--canvas-desk-fill': '#F7F5EE',
      '--canvas-desk-text': '#6E664E',
    },
  },
  'eco-green': {
    key: 'eco-green',
    name: '中粮生态绿',
    description: '自然稳重的深生态绿，兼顾庄重感与长时间办公护眼对比度',
    swatch: '#1B6B4A',
    vars: {
      '--primary': 'oklch(0.46 0.095 160)',
      '--primary-foreground': 'oklch(0.99 0 0)',
      '--ring': 'oklch(0.54 0.1 160)',
      '--header-bg': '#123B2B',
      '--header-fg': '#F4F9F6',
      '--header-muted': 'rgba(244, 249, 246, 0.78)',
      '--header-active-bg': '#FFFFFF',
      '--header-active-fg': '#123B2B',
      '--header-accent': 'rgba(0, 0, 0, 0.14)',
      '--brand-soft': '#ECF6F1',
      '--brand-soft-hover': '#DDF0E7',
      '--brand-border': '#A5D6BF',
      '--brand-text': '#145338',
      '--canvas-bg': '#F1F4F2',
      '--canvas-accent': '#1B6B4A',
      '--canvas-accent-soft': 'rgba(27, 107, 74, 0.14)',
      '--canvas-seat-fill': '#EBF6F0',
      '--canvas-desk-fill': '#F7F5EE',
      '--canvas-desk-text': '#6E664E',
    },
  },
  'corp-blue': {
    key: 'corp-blue',
    name: '央企商务蓝',
    description: '沉稳理性的集团深蓝，适合正式汇报与大型工作会',
    swatch: '#1E4E8C',
    vars: {
      '--primary': 'oklch(0.44 0.105 252)',
      '--primary-foreground': 'oklch(0.99 0 0)',
      '--ring': 'oklch(0.54 0.11 252)',
      '--header-bg': '#13294B',
      '--header-fg': '#F4F7FC',
      '--header-muted': 'rgba(244, 247, 252, 0.78)',
      '--header-active-bg': '#FFFFFF',
      '--header-active-fg': '#13294B',
      '--header-accent': 'rgba(0, 0, 0, 0.14)',
      '--brand-soft': '#EDF4FC',
      '--brand-soft-hover': '#DCE9F8',
      '--brand-border': '#A7C6EC',
      '--brand-text': '#183E73',
      '--canvas-bg': '#EFF2F6',
      '--canvas-accent': '#1E4E8C',
      '--canvas-accent-soft': 'rgba(30, 78, 140, 0.14)',
      '--canvas-seat-fill': '#EDF4FC',
      '--canvas-desk-fill': '#F7F5EE',
      '--canvas-desk-text': '#6E664E',
    },
  },
}

export const DEFAULT_THEME_PRESET: ThemePresetKey = 'gov-red'
const THEME_STORAGE_KEY = 'cofco-meeting-theme-v2'

export function loadThemeKey(): ThemePresetKey {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemePresetKey | null
    if (saved && saved in THEME_PRESETS) return saved
  } catch { /* ignore */ }
  return DEFAULT_THEME_PRESET
}

export function applyThemePreset(key: ThemePresetKey) {
  const preset = THEME_PRESETS[key] || THEME_PRESETS[DEFAULT_THEME_PRESET]
  const root = document.documentElement
  for (const [prop, value] of Object.entries(preset.vars)) {
    root.style.setProperty(prop, value)
  }
  root.dataset.theme = preset.key
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preset.key)
  } catch { /* ignore */ }
}

export interface CanvasThemeColors {
  bg: string
  accent: string
  accentSoft: string
  seatFill: string
  deskFill: string
  deskText: string
}

export function getCanvasThemeColors(): CanvasThemeColors {
  const cs = getComputedStyle(document.documentElement)
  const read = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb
  return {
    bg: read('--canvas-bg', '#F6F3F2'),
    accent: read('--canvas-accent', '#D11D18'),
    accentSoft: read('--canvas-accent-soft', 'rgba(209, 29, 24, 0.14)'),
    seatFill: read('--canvas-seat-fill', '#FFF1F0'),
    deskFill: read('--canvas-desk-fill', '#F7F5EE'),
    deskText: read('--canvas-desk-text', '#6E664E'),
  }
}
