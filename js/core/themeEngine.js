/* ==========================================================================
   YUDDHNITI ENTERPRISE — THEME & APPEARANCE STUDIO ENGINE (v2.0)
   19 Handcrafted Presets:
   - Mobile & OS UI:  Apple Liquid Glass (Dark & Light — true multi-layer
                      frosted glass, specular rims & refraction sheen),
                      Samsung One UI 8 (Dark & Light),
                      Android 17 Material Expressive (Dark & Light),
                      Windows 11 Mica / Fluent Acrylic (Dark & Light)
   - Modern & OLED:   AMOLED Pure Dark (#000000), Vibrant Obsidian,
                      Tokyo Night / Catppuccin, Modern Ivory Daylight
   - Classic & Print: Classic Newspaper (Broadsheet), Midnight Press,
                      Classic Palantir Blueprint, E-Ink Sunlight Contrast
   - Tactical & Pro:  Bloomberg Financial Terminal, Retro DEFCON CRT,
                      Cyberpunk SIGINT Neon, Emerald Command (NOC)
   Full Live Studio: Custom Wallpaper (IndexedDB) + Dynamic Auto-Accent,
   Named Profiles, Auto Day/Night Scheduler, Fluent Cursor Spotlight,
   Saturation/Blur/Shadow/Glow/Typography Controls, Colorblind Severity
   Palettes, Tabular Numerals, Low-GPU Mode & Zen Mode (Shift+Z).
   ========================================================================== */

const THEME_STORAGE_KEY = 'yn_theme_studio_v2';
const PROFILES_STORAGE_KEY = 'yn_theme_profiles_v1';
const AUTO_SCHED_KEY = 'yn_theme_autosched_v1';
const WALLPAPER_IDB_NAME = 'yuddhniti_theme_media_v1';
const WALLPAPER_STORE = 'wallpapers';

export const FONT_PRESETS = {
  modern: {
    label: 'Modern Sans (Inter / System)',
    sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    display: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
  },
  apple: {
    label: 'Apple SF Pro (iOS / macOS)',
    sans: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif",
    display: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', sans-serif"
  },
  samsung: {
    label: 'Samsung One / Geometric',
    sans: "'Segoe UI Variable', 'Segoe UI', 'Roboto', 'Noto Sans', sans-serif",
    display: "'Segoe UI Variable Display', 'Segoe UI', 'Roboto', sans-serif"
  },
  android17: {
    label: 'Android 17 Expressive',
    sans: "'Roboto Flex', 'Roboto', 'Segoe UI', 'Noto Sans', sans-serif",
    display: "'Roboto Flex', 'Roboto', 'Trebuchet MS', sans-serif"
  },
  newspaper: {
    label: 'Classic Newspaper (Editorial Serif)',
    sans: "Georgia, 'Iowan Old Style', 'Palatino Linotype', 'Times New Roman', serif",
    display: "'Playfair Display', Georgia, 'Times New Roman', serif"
  },
  humanist: {
    label: 'Humanist Clean (Trebuchet / Verdana)',
    sans: "'Trebuchet MS', 'Gill Sans', 'Segoe UI', sans-serif",
    display: "'Trebuchet MS', 'Segoe UI', sans-serif"
  },
  tactical: {
    label: 'Terminal Monospace (Bloomberg / CRT)',
    sans: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', Consolas, monospace",
    display: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace"
  }
};

export const MONO_PRESETS = {
  jetbrains: { label: 'JetBrains / Cascadia Mono', stack: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', Consolas, monospace" },
  sfmono: { label: 'SF Mono / Menlo', stack: "'SFMono-Regular', Menlo, Monaco, Consolas, monospace" },
  courier: { label: 'Classic Typewriter (Courier)', stack: "'Courier New', Courier, monospace" }
};

export const BACKDROP_PRESETS = {
  solid: 'Clean Solid',
  'apple-liquid-aurora': 'Apple Liquid Glass Vivid Mesh',
  'liquid-mesh': 'Soft Aurora Mesh',
  'expressive-mesh': 'Android 17 Tonal Glow',
  'mica-noise': 'Windows 11 Mica Soft Glow',
  'tactical-grid': 'Tactical Blueprint Grid',
  newsprint: 'Classic Newsprint Grain',
  'cyber-glow': 'Cyberpunk Neon Horizon'
};

export const SEVERITY_PALETTES = {
  standard: {
    label: 'Standard OSINT (Red / Orange / Amber / Green)',
    critical: '#EF4444',
    high: '#F97316',
    medium: '#F59E0B',
    low: '#10B981'
  },
  'okabe-ito': {
    label: 'Colorblind-Safe (Okabe-Ito High Contrast)',
    critical: '#D55E00',
    high: '#E69F00',
    medium: '#56B4E9',
    low: '#009E73'
  },
  editorial: {
    label: 'Editorial Print (Crimson / Ochre / Slate / Pine)',
    critical: '#991B1B',
    high: '#B45309',
    medium: '#475569',
    low: '#166534'
  }
};

export const THEME_PRESETS = {
  // === MOBILE & OS UI ===
  'apple-liquid': {
    id: 'apple-liquid',
    name: 'Apple Liquid Glass',
    group: 'Mobile & OS UI',
    mode: 'dark',
    swatches: ['#071226', '#1D355E', '#38BDF8', '#A855F7'],
    colors: {
      app: '#060C1A',
      surface: '#142038',
      card: '#182744',
      elevated: '#23365A',
      text: '#FFFFFF',
      textSecondary: '#E2ECFF',
      textMuted: '#A7BCE0',
      brand: '#38BDF8',
      cyan: '#C084FC',
      border: '#D8E8FF'
    },
    opacity: 0.42,
    blur: 28,
    saturation: 215,
    shadowDepth: 2,
    borderGlow: 14,
    radius: 20,
    font: 'apple',
    mono: 'sfmono',
    fontSize: 13.5,
    lineHeight: 1.5,
    headingWeight: 700,
    density: 'balanced',
    backdrop: 'apple-liquid-aurora',
    pillButtons: true,
    editorialRules: false,
    liquidGlass: true,
    spotlight: true,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  'apple-liquid-light': {
    id: 'apple-liquid-light',
    name: 'Apple Liquid Glass (Light)',
    group: 'Mobile & OS UI',
    mode: 'light',
    swatches: ['#DCEBFF', '#FFFFFF', '#007AFF', '#5856D6'],
    colors: {
      app: '#DDEAFE',
      surface: '#FFFFFF',
      card: '#FFFFFF',
      elevated: '#F4F9FF',
      text: '#0B1324',
      textSecondary: '#25334D',
      textMuted: '#546685',
      brand: '#007AFF',
      cyan: '#5856D6',
      border: '#FFFFFF'
    },
    opacity: 0.54,
    blur: 28,
    saturation: 220,
    shadowDepth: 2,
    borderGlow: 10,
    radius: 20,
    font: 'apple',
    mono: 'sfmono',
    fontSize: 13.5,
    lineHeight: 1.5,
    headingWeight: 700,
    density: 'balanced',
    backdrop: 'apple-liquid-aurora',
    pillButtons: true,
    editorialRules: false,
    liquidGlass: true,
    spotlight: true,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  'samsung-oneui': {
    id: 'samsung-oneui',
    name: 'Samsung One UI 8 (Dark)',
    group: 'Mobile & OS UI',
    mode: 'dark',
    swatches: ['#000000', '#17171C', '#3E8BFF', '#00C896'],
    colors: {
      app: '#000000',
      surface: '#0F0F13',
      card: '#19191F',
      elevated: '#24242C',
      text: '#FAFAFA',
      textSecondary: '#D4D4DC',
      textMuted: '#8E8E9A',
      brand: '#3E8BFF',
      cyan: '#00C896',
      border: '#2E2E3A'
    },
    opacity: 1.0,
    blur: 0,
    saturation: 120,
    shadowDepth: 1,
    borderGlow: 0,
    radius: 22,
    font: 'samsung',
    mono: 'jetbrains',
    fontSize: 14,
    lineHeight: 1.52,
    headingWeight: 700,
    density: 'spacious',
    backdrop: 'solid',
    pillButtons: true,
    editorialRules: false,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  'samsung-oneui-light': {
    id: 'samsung-oneui-light',
    name: 'Samsung One UI 8 (Light)',
    group: 'Mobile & OS UI',
    mode: 'light',
    swatches: ['#F2F4F8', '#FFFFFF', '#0381FE', '#00B386'],
    colors: {
      app: '#F2F4F8',
      surface: '#F7F9FC',
      card: '#FFFFFF',
      elevated: '#EDF1F7',
      text: '#111827',
      textSecondary: '#374151',
      textMuted: '#6B7280',
      brand: '#0381FE',
      cyan: '#00A87E',
      border: '#D7DFEA'
    },
    opacity: 1.0,
    blur: 0,
    saturation: 110,
    shadowDepth: 1,
    borderGlow: 0,
    radius: 22,
    font: 'samsung',
    mono: 'jetbrains',
    fontSize: 14,
    lineHeight: 1.52,
    headingWeight: 700,
    density: 'spacious',
    backdrop: 'solid',
    pillButtons: true,
    editorialRules: false,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  android17: {
    id: 'android17',
    name: 'Android 17 Expressive',
    group: 'Mobile & OS UI',
    mode: 'dark',
    swatches: ['#10131C', '#1D2230', '#A8C7FA', '#6DD58C'],
    colors: {
      app: '#10131C',
      surface: '#171B26',
      card: '#1F2534',
      elevated: '#2A3144',
      text: '#E6ECFF',
      textSecondary: '#C4CEE4',
      textMuted: '#8F9BB3',
      brand: '#8AB4F8',
      cyan: '#6DD58C',
      border: '#3A435B'
    },
    opacity: 0.92,
    blur: 14,
    saturation: 150,
    shadowDepth: 1,
    borderGlow: 0,
    radius: 20,
    font: 'android17',
    mono: 'jetbrains',
    fontSize: 14,
    lineHeight: 1.52,
    headingWeight: 700,
    density: 'balanced',
    backdrop: 'expressive-mesh',
    pillButtons: true,
    editorialRules: false,
    liquidGlass: false,
    spotlight: true,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  'android17-light': {
    id: 'android17-light',
    name: 'Android 17 Expressive (Light)',
    group: 'Mobile & OS UI',
    mode: 'light',
    swatches: ['#F4F7F0', '#EAF0E4', '#1E6E52', '#5C4DB1'],
    colors: {
      app: '#F4F7F0',
      surface: '#ECF1E6',
      card: '#FFFFFF',
      elevated: '#E3EBDC',
      text: '#161D17',
      textSecondary: '#3C493F',
      textMuted: '#657569',
      brand: '#1E6E52',
      cyan: '#5C4DB1',
      border: '#C5D3BE'
    },
    opacity: 0.95,
    blur: 10,
    saturation: 130,
    shadowDepth: 1,
    borderGlow: 0,
    radius: 20,
    font: 'android17',
    mono: 'jetbrains',
    fontSize: 14,
    lineHeight: 1.52,
    headingWeight: 700,
    density: 'balanced',
    backdrop: 'expressive-mesh',
    pillButtons: true,
    editorialRules: false,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  'win11-mica': {
    id: 'win11-mica',
    name: 'Windows 11 Mica (Dark)',
    group: 'Mobile & OS UI',
    mode: 'dark',
    swatches: ['#1A1C22', '#262932', '#60CDFF', '#9B87F5'],
    colors: {
      app: '#191B21',
      surface: '#20232B',
      card: '#272B35',
      elevated: '#303542',
      text: '#F5F7FA',
      textSecondary: '#CED5E0',
      textMuted: '#939CAB',
      brand: '#60CDFF',
      cyan: '#9B87F5',
      border: '#444C5E'
    },
    opacity: 0.78,
    blur: 20,
    saturation: 160,
    shadowDepth: 1,
    borderGlow: 4,
    radius: 8,
    font: 'samsung',
    mono: 'jetbrains',
    fontSize: 13.5,
    lineHeight: 1.48,
    headingWeight: 600,
    density: 'balanced',
    backdrop: 'mica-noise',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: true,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  'win11-mica-light': {
    id: 'win11-mica-light',
    name: 'Windows 11 Mica (Light)',
    group: 'Mobile & OS UI',
    mode: 'light',
    swatches: ['#EFF3F8', '#FFFFFF', '#0067C0', '#6B4EFF'],
    colors: {
      app: '#EDF2F7',
      surface: '#F7F9FC',
      card: '#FFFFFF',
      elevated: '#F0F4F9',
      text: '#141923',
      textSecondary: '#3E4859',
      textMuted: '#687387',
      brand: '#0067C0',
      cyan: '#6B4EFF',
      border: '#CBD5E1'
    },
    opacity: 0.84,
    blur: 18,
    saturation: 150,
    shadowDepth: 1,
    borderGlow: 0,
    radius: 8,
    font: 'samsung',
    mono: 'jetbrains',
    fontSize: 13.5,
    lineHeight: 1.48,
    headingWeight: 600,
    density: 'balanced',
    backdrop: 'mica-noise',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: true,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  // === MODERN & OLED ===
  amoled: {
    id: 'amoled',
    name: 'AMOLED Pure Dark',
    group: 'Modern & OLED',
    mode: 'dark',
    swatches: ['#000000', '#08080B', '#6366F1', '#00E5FF'],
    colors: {
      app: '#000000',
      surface: '#000000',
      card: '#08080B',
      elevated: '#111116',
      text: '#FFFFFF',
      textSecondary: '#D6DBE6',
      textMuted: '#7E8699',
      brand: '#6366F1',
      cyan: '#00E5FF',
      border: '#232634'
    },
    opacity: 1.0,
    blur: 0,
    saturation: 110,
    shadowDepth: 0,
    borderGlow: 6,
    radius: 10,
    font: 'modern',
    mono: 'jetbrains',
    fontSize: 13.5,
    lineHeight: 1.5,
    headingWeight: 700,
    density: 'balanced',
    backdrop: 'solid',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: true,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  obsidian: {
    id: 'obsidian',
    name: 'Vibrant Obsidian',
    group: 'Modern & OLED',
    mode: 'dark',
    swatches: ['#090D16', '#151D2F', '#6366F1', '#22D3EE'],
    colors: {
      app: '#090D16',
      surface: '#101624',
      card: '#151D2F',
      elevated: '#1B253B',
      text: '#F8FAFC',
      textSecondary: '#CBD5E1',
      textMuted: '#8B9BB4',
      brand: '#6366F1',
      cyan: '#22D3EE',
      border: '#2A3955'
    },
    opacity: 0.98,
    blur: 8,
    saturation: 130,
    shadowDepth: 1,
    borderGlow: 0,
    radius: 10,
    font: 'modern',
    mono: 'jetbrains',
    fontSize: 13.5,
    lineHeight: 1.5,
    headingWeight: 700,
    density: 'balanced',
    backdrop: 'solid',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: true,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  'tokyo-night': {
    id: 'tokyo-night',
    name: 'Tokyo Night (Low-Glare)',
    group: 'Modern & OLED',
    mode: 'dark',
    swatches: ['#1A1B26', '#24283B', '#7AA2F7', '#BB9AF7'],
    colors: {
      app: '#1A1B26',
      surface: '#1F2335',
      card: '#24283B',
      elevated: '#2E344E',
      text: '#C0CAF5',
      textSecondary: '#A9B1D6',
      textMuted: '#737AA2',
      brand: '#7AA2F7',
      cyan: '#7DCFFF',
      border: '#3B4261'
    },
    opacity: 0.98,
    blur: 6,
    saturation: 120,
    shadowDepth: 1,
    borderGlow: 0,
    radius: 12,
    font: 'modern',
    mono: 'jetbrains',
    fontSize: 13.5,
    lineHeight: 1.55,
    headingWeight: 700,
    density: 'balanced',
    backdrop: 'solid',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  ivory: {
    id: 'ivory',
    name: 'Modern Ivory Daylight',
    group: 'Modern & OLED',
    mode: 'light',
    swatches: ['#F5F7FB', '#FFFFFF', '#4F46E5', '#0891B2'],
    colors: {
      app: '#F5F7FB',
      surface: '#FFFFFF',
      card: '#FFFFFF',
      elevated: '#EEF2F9',
      text: '#0F172A',
      textSecondary: '#334155',
      textMuted: '#64748B',
      brand: '#4F46E5',
      cyan: '#0891B2',
      border: '#CBD5E1'
    },
    opacity: 1.0,
    blur: 0,
    saturation: 110,
    shadowDepth: 1,
    borderGlow: 0,
    radius: 12,
    font: 'modern',
    mono: 'jetbrains',
    fontSize: 13.5,
    lineHeight: 1.5,
    headingWeight: 700,
    density: 'balanced',
    backdrop: 'solid',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  // === CLASSIC & EDITORIAL ===
  newspaper: {
    id: 'newspaper',
    name: 'Classic Newspaper (Broadsheet)',
    group: 'Classic & Editorial',
    mode: 'light',
    swatches: ['#F3EDE2', '#FAF7F0', '#991B1B', '#161614'],
    colors: {
      app: '#F3EDE2',
      surface: '#EFE8DA',
      card: '#FAF7F0',
      elevated: '#E8E0D0',
      text: '#161614',
      textSecondary: '#33312C',
      textMuted: '#666055',
      brand: '#991B1B',
      cyan: '#1D4ED8',
      border: '#B8AD99'
    },
    opacity: 1.0,
    blur: 0,
    saturation: 100,
    shadowDepth: 0,
    borderGlow: 0,
    radius: 2,
    font: 'newspaper',
    mono: 'courier',
    fontSize: 14,
    lineHeight: 1.6,
    headingWeight: 800,
    density: 'balanced',
    backdrop: 'newsprint',
    pillButtons: false,
    editorialRules: true,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'editorial'
  },

  'broadsheet-night': {
    id: 'broadsheet-night',
    name: 'Midnight Press (Dark Editorial)',
    group: 'Classic & Editorial',
    mode: 'dark',
    swatches: ['#14120F', '#221E19', '#D97706', '#E11D48'],
    colors: {
      app: '#14120F',
      surface: '#1B1814',
      card: '#221E19',
      elevated: '#2C2720',
      text: '#F5EFE2',
      textSecondary: '#D6CCB8',
      textMuted: '#998E7A',
      brand: '#D97706',
      cyan: '#E11D48',
      border: '#443C31'
    },
    opacity: 1.0,
    blur: 0,
    saturation: 100,
    shadowDepth: 0,
    borderGlow: 0,
    radius: 3,
    font: 'newspaper',
    mono: 'courier',
    fontSize: 14,
    lineHeight: 1.6,
    headingWeight: 800,
    density: 'balanced',
    backdrop: 'newsprint',
    pillButtons: false,
    editorialRules: true,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'editorial'
  },

  blueprint: {
    id: 'blueprint',
    name: 'Classic Palantir Blueprint',
    group: 'Classic & Editorial',
    mode: 'dark',
    swatches: ['#07101E', '#0F1F38', '#0EA5E9', '#F59E0B'],
    colors: {
      app: '#07101E',
      surface: '#0B1729',
      card: '#0F1F38',
      elevated: '#162A4A',
      text: '#F0F7FF',
      textSecondary: '#BDD4EE',
      textMuted: '#7898BD',
      brand: '#0EA5E9',
      cyan: '#38BDF8',
      border: '#25426B'
    },
    opacity: 0.94,
    blur: 8,
    saturation: 120,
    shadowDepth: 0,
    borderGlow: 4,
    radius: 4,
    font: 'modern',
    mono: 'jetbrains',
    fontSize: 13,
    lineHeight: 1.45,
    headingWeight: 700,
    density: 'compact',
    backdrop: 'tactical-grid',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  eink: {
    id: 'eink',
    name: 'E-Ink Sunlight High-Contrast',
    group: 'Classic & Editorial',
    mode: 'light',
    swatches: ['#FFFFFF', '#F7F7F7', '#000000', '#333333'],
    colors: {
      app: '#FFFFFF',
      surface: '#FFFFFF',
      card: '#FFFFFF',
      elevated: '#F2F2F2',
      text: '#000000',
      textSecondary: '#1A1A1A',
      textMuted: '#4A4A4A',
      brand: '#000000',
      cyan: '#1E40AF',
      border: '#000000'
    },
    opacity: 1.0,
    blur: 0,
    saturation: 100,
    shadowDepth: 0,
    borderGlow: 0,
    radius: 2,
    font: 'humanist',
    mono: 'courier',
    fontSize: 14,
    lineHeight: 1.6,
    headingWeight: 800,
    density: 'balanced',
    backdrop: 'solid',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'editorial'
  },

  // === TACTICAL & PRO TERMINAL ===
  bloomberg: {
    id: 'bloomberg',
    name: 'Bloomberg Pro Terminal',
    group: 'Tactical & Terminal',
    mode: 'dark',
    swatches: ['#000000', '#0D0D0D', '#FF8800', '#00D26A'],
    colors: {
      app: '#000000',
      surface: '#0A0A0A',
      card: '#111111',
      elevated: '#1A1A1A',
      text: '#F5F5F5',
      textSecondary: '#FFD599',
      textMuted: '#999999',
      brand: '#FF8800',
      cyan: '#00B8FF',
      border: '#333333'
    },
    opacity: 1.0,
    blur: 0,
    saturation: 110,
    shadowDepth: 0,
    borderGlow: 0,
    radius: 0,
    font: 'tactical',
    mono: 'jetbrains',
    fontSize: 12.5,
    lineHeight: 1.4,
    headingWeight: 800,
    density: 'compact',
    backdrop: 'solid',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  defcon: {
    id: 'defcon',
    name: 'Retro DEFCON CRT',
    group: 'Tactical & Terminal',
    mode: 'dark',
    swatches: ['#040A04', '#0A160A', '#33FF66', '#FFB000'],
    colors: {
      app: '#040904',
      surface: '#081208',
      card: '#0C1A0C',
      elevated: '#122612',
      text: '#C8FFD4',
      textSecondary: '#79F296',
      textMuted: '#479E5C',
      brand: '#33FF66',
      cyan: '#FFB000',
      border: '#246B35'
    },
    opacity: 0.96,
    blur: 0,
    saturation: 120,
    shadowDepth: 0,
    borderGlow: 10,
    radius: 2,
    font: 'tactical',
    mono: 'courier',
    fontSize: 13,
    lineHeight: 1.45,
    headingWeight: 700,
    density: 'compact',
    backdrop: 'tactical-grid',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: false,
    crtScanlines: true,
    severityPalette: 'standard'
  },

  cyberpunk: {
    id: 'cyberpunk',
    name: 'Cyberpunk SIGINT Neon',
    group: 'Tactical & Terminal',
    mode: 'dark',
    swatches: ['#090514', '#190F33', '#EC4899', '#00F5D4'],
    colors: {
      app: '#090514',
      surface: '#120A24',
      card: '#190F33',
      elevated: '#25174A',
      text: '#FDF2F8',
      textSecondary: '#DDD6FE',
      textMuted: '#A78BFA',
      brand: '#EC4899',
      cyan: '#00F5D4',
      border: '#6D28D9'
    },
    opacity: 0.84,
    blur: 16,
    saturation: 180,
    shadowDepth: 2,
    borderGlow: 14,
    radius: 10,
    font: 'modern',
    mono: 'jetbrains',
    fontSize: 13.5,
    lineHeight: 1.5,
    headingWeight: 700,
    density: 'balanced',
    backdrop: 'cyber-glow',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: true,
    crtScanlines: false,
    severityPalette: 'standard'
  },

  'emerald-noc': {
    id: 'emerald-noc',
    name: 'Emerald Command (NOC)',
    group: 'Tactical & Terminal',
    mode: 'dark',
    swatches: ['#05100B', '#0F241B', '#10B981', '#FBBF24'],
    colors: {
      app: '#05100B',
      surface: '#0A1A13',
      card: '#0F241B',
      elevated: '#153226',
      text: '#ECFDF5',
      textSecondary: '#A7F3D0',
      textMuted: '#6EE7B7',
      brand: '#10B981',
      cyan: '#FBBF24',
      border: '#1F4D3A'
    },
    opacity: 0.95,
    blur: 8,
    saturation: 130,
    shadowDepth: 1,
    borderGlow: 4,
    radius: 6,
    font: 'modern',
    mono: 'jetbrains',
    fontSize: 13.5,
    lineHeight: 1.48,
    headingWeight: 700,
    density: 'compact',
    backdrop: 'tactical-grid',
    pillButtons: false,
    editorialRules: false,
    liquidGlass: false,
    spotlight: true,
    crtScanlines: false,
    severityPalette: 'standard'
  }
};

let activeWallpaperDataUrl = null;
let spotlightBound = false;
let zenKeyBound = false;
let autoSchedTimer = null;
let zenModeActive = false;

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hexToRgb(hex) {
  const clean = String(hex || '#111827').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgbToHex(r, g, b) {
  const toH = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, Number(alpha) || 0)).toFixed(3)})`;
}

// =========================================================================
// INDEXEDDB WALLPAPER STORAGE + MATERIAL YOU COLOR EXTRACTOR
// =========================================================================
function openMediaDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(WALLPAPER_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(WALLPAPER_STORE)) db.createObjectStore(WALLPAPER_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveWallpaperDataUrl(dataUrl) {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WALLPAPER_STORE, 'readwrite');
    tx.objectStore(WALLPAPER_STORE).put(dataUrl, 'active');
    tx.oncomplete = () => { activeWallpaperDataUrl = dataUrl; resolve(true); };
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadWallpaperDataUrl() {
  try {
    const db = await openMediaDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(WALLPAPER_STORE, 'readonly');
      const req = tx.objectStore(WALLPAPER_STORE).get('active');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function clearWallpaperDataUrl() {
  activeWallpaperDataUrl = null;
  try {
    const db = await openMediaDB();
    await new Promise((resolve) => {
      const tx = db.transaction(WALLPAPER_STORE, 'readwrite');
      tx.objectStore(WALLPAPER_STORE).delete('active');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
  saveThemeConfig({ hasWallpaper: false });
}

function extractPaletteFromImage(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 48;
        c.height = 48;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 48, 48);
        const data = ctx.getImageData(0, 0, 48, 48).data;
        const buckets = new Map();

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const lum = (r + g + b) / 3;
          if (sat < 0.22 || lum < 35 || lum > 235) continue;
          const key = `${Math.round(r / 32) * 32},${Math.round(g / 32) * 32},${Math.round(b / 32) * 32}`;
          const cur = buckets.get(key) || { score: 0, r: 0, g: 0, b: 0, n: 0 };
          cur.score += 1 + sat * 2;
          cur.r += r; cur.g += g; cur.b += b; cur.n += 1;
          buckets.set(key, cur);
        }

        const sorted = Array.from(buckets.values()).sort((a, b) => b.score - a.score);
        if (!sorted.length) return resolve(null);
        const p1 = sorted[0];
        const brand = rgbToHex(p1.r / p1.n, p1.g / p1.n, p1.b / p1.n);
        const p2 = sorted.find((x) => {
          const dr = Math.abs(x.r / x.n - p1.r / p1.n);
          const dg = Math.abs(x.g / x.n - p1.g / p1.n);
          const db = Math.abs(x.b / x.n - p1.b / p1.n);
          return dr + dg + db > 110;
        }) || sorted[1] || p1;
        const cyan = rgbToHex(p2.r / p2.n, p2.g / p2.n, p2.b / p2.n);
        resolve({ brand, cyan });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

// =========================================================================
// CONFIG, NAMED PROFILES & AUTO DAY/NIGHT SCHEDULER
// =========================================================================
function defaultConfigFromPreset(presetId = 'obsidian') {
  const p = THEME_PRESETS[presetId] || THEME_PRESETS.obsidian;
  return {
    presetId: p.id,
    mode: p.mode,
    colors: { ...p.colors },
    opacity: p.opacity,
    blur: p.blur,
    saturation: p.saturation ?? 140,
    shadowDepth: p.shadowDepth ?? 1,
    borderGlow: p.borderGlow ?? 0,
    radius: p.radius,
    font: p.font,
    mono: p.mono,
    fontSize: p.fontSize,
    lineHeight: p.lineHeight ?? 1.5,
    headingWeight: p.headingWeight ?? 700,
    density: p.density,
    backdrop: p.backdrop,
    pillButtons: Boolean(p.pillButtons),
    editorialRules: Boolean(p.editorialRules),
    liquidGlass: Boolean(p.liquidGlass),
    spotlight: Boolean(p.spotlight),
    crtScanlines: Boolean(p.crtScanlines),
    severityPalette: p.severityPalette || 'standard',
    performanceMode: false,
    syncVisuals: true,
    hasWallpaper: false,
    wallpaperBlur: 8,
    wallpaperDim: 0.45
  };
}

export function getThemeConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) || localStorage.getItem('yn_theme_studio_v1') || 'null');
    if (saved && saved.presetId) {
      const base = defaultConfigFromPreset(saved.presetId);
      return { ...base, ...saved, colors: { ...base.colors, ...(saved.colors || {}) } };
    }
  } catch {}
  return defaultConfigFromPreset('obsidian');
}

export function saveThemeConfig(patch = {}) {
  const cur = getThemeConfig();
  const next = { ...cur, ...patch, colors: { ...cur.colors, ...(patch.colors || {}) } };
  try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next)); } catch {}
  applyTheme(next);
  window.dispatchEvent(new CustomEvent('yn:theme-changed', { detail: next }));
  return next;
}

export function selectThemePreset(presetId) {
  const cur = getThemeConfig();
  const next = {
    ...defaultConfigFromPreset(presetId),
    performanceMode: cur.performanceMode,
    syncVisuals: cur.syncVisuals,
    hasWallpaper: cur.hasWallpaper,
    wallpaperBlur: cur.wallpaperBlur,
    wallpaperDim: cur.wallpaperDim
  };
  try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next)); } catch {}
  applyTheme(next);
  window.dispatchEvent(new CustomEvent('yn:theme-changed', { detail: next }));
  return next;
}

export function resetThemeConfig() {
  const cur = getThemeConfig();
  const fresh = defaultConfigFromPreset(cur.presetId || 'obsidian');
  try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(fresh)); } catch {}
  applyTheme(fresh);
  window.dispatchEvent(new CustomEvent('yn:theme-changed', { detail: fresh }));
  return fresh;
}

export function getSavedProfiles() {
  try {
    const arr = JSON.parse(localStorage.getItem(PROFILES_STORAGE_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

export function saveNamedProfile(name) {
  const clean = String(name || '').trim().slice(0, 36);
  if (!clean) return null;
  const list = getSavedProfiles().filter((p) => p.name.toLowerCase() !== clean.toLowerCase());
  const entry = {
    id: `prof-${Date.now().toString(36)}`,
    name: clean,
    config: getThemeConfig(),
    savedAt: Date.now()
  };
  list.unshift(entry);
  try { localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(list.slice(0, 20))); } catch {}
  return entry;
}

export function loadNamedProfile(id) {
  const hit = getSavedProfiles().find((p) => p.id === id);
  if (!hit?.config) return null;
  return saveThemeConfig(hit.config);
}

export function deleteNamedProfile(id) {
  const next = getSavedProfiles().filter((p) => p.id !== id);
  try { localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(next)); } catch {}
}

export function getAutoSchedule() {
  try {
    const raw = JSON.parse(localStorage.getItem(AUTO_SCHED_KEY) || '{}');
    return {
      mode: raw.mode || 'off', // 'off' | 'os' | 'schedule'
      dayPreset: raw.dayPreset || 'apple-liquid-light',
      nightPreset: raw.nightPreset || 'apple-liquid',
      dayStart: raw.dayStart || '07:00',
      nightStart: raw.nightStart || '18:30'
    };
  } catch {
    return { mode: 'off', dayPreset: 'apple-liquid-light', nightPreset: 'apple-liquid', dayStart: '07:00', nightStart: '18:30' };
  }
}

export function saveAutoSchedule(patch = {}) {
  const next = { ...getAutoSchedule(), ...patch };
  try { localStorage.setItem(AUTO_SCHED_KEY, JSON.stringify(next)); } catch {}
  evaluateAutoSchedule();
  return next;
}

function parseMinutes(hhmm) {
  const [h, m] = String(hhmm || '07:00').split(':').map((n) => parseInt(n, 10) || 0);
  return h * 60 + m;
}

function evaluateAutoSchedule() {
  const sched = getAutoSchedule();
  if (sched.mode === 'off') return;
  let wantNight = true;

  if (sched.mode === 'os') {
    wantNight = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  } else if (sched.mode === 'schedule') {
    const now = new Date();
    const curMin = now.getHours() * 60 + now.getMinutes();
    const dayMin = parseMinutes(sched.dayStart);
    const nightMin = parseMinutes(sched.nightStart);
    wantNight = !(curMin >= dayMin && curMin < nightMin);
  }

  const targetPreset = wantNight ? sched.nightPreset : sched.dayPreset;
  if (targetPreset && getThemeConfig().presetId !== targetPreset) {
    selectThemePreset(targetPreset);
  }
}

// =========================================================================
// ZEN / PRESENTATION MODE (Shift + Z) & FLUENT CURSOR SPOTLIGHT
// =========================================================================
export function toggleZenMode(forceState = null) {
  zenModeActive = forceState === null ? !zenModeActive : Boolean(forceState);
  document.documentElement.classList.toggle('yn-zen-mode', zenModeActive);

  let exitBtn = document.getElementById('yn-zen-exit');
  if (zenModeActive) {
    if (!exitBtn) {
      exitBtn = document.createElement('button');
      exitBtn.id = 'yn-zen-exit';
      exitBtn.className = 'btn btn-sm btn-primary';
      exitBtn.textContent = 'Exit Zen Mode (Shift+Z)';
      exitBtn.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:1500;box-shadow:0 8px 24px rgba(0,0,0,0.45);';
      exitBtn.addEventListener('click', () => toggleZenMode(false));
      document.body.appendChild(exitBtn);
    }
  } else {
    exitBtn?.remove();
  }
  setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
}

function bindGlobalInteractions() {
  if (!spotlightBound) {
    spotlightBound = true;
    let rafPending = false;
    let lastEv = null;
    document.addEventListener('pointermove', (e) => {
      lastEv = e;
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        const cfg = getThemeConfig();
        if (!cfg.spotlight || cfg.performanceMode || !lastEv) return;
        const target = lastEv.target?.closest?.('.card, .kpi-card');
        if (!target) return;
        const rect = target.getBoundingClientRect();
        target.style.setProperty('--mx', `${Math.round(lastEv.clientX - rect.left)}px`);
        target.style.setProperty('--my', `${Math.round(lastEv.clientY - rect.top)}px`);
      });
    }, { passive: true });
  }

  if (!zenKeyBound) {
    zenKeyBound = true;
    window.addEventListener('keydown', (e) => {
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== 'z') return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      e.preventDefault();
      toggleZenMode();
    });
  }
}

// =========================================================================
// AMBIENT LAYER (APPLE LIQUID AURORA / WALLPAPER / MICA / GRID / CRT)
// =========================================================================
function ensureAmbientBackdropDom(cfg) {
  let layer = document.getElementById('yn-ambient-bg');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'yn-ambient-bg';
    layer.setAttribute('aria-hidden', 'true');
    document.documentElement.appendChild(layer);
  }

  const c = cfg.colors;
  const isLight = cfg.mode === 'light';
  const perf = Boolean(cfg.performanceMode);

  if (cfg.hasWallpaper && activeWallpaperDataUrl) {
    const dimColor = isLight ? rgba('#FFFFFF', cfg.wallpaperDim) : rgba('#000000', cfg.wallpaperDim);
    layer.style.cssText = `
      position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;
      background-color:${c.app};
    `;
    layer.innerHTML = `
      <div style="position:absolute;inset:-24px;background:url('${activeWallpaperDataUrl}') center/cover no-repeat;filter:${perf ? 'none' : `blur(${cfg.wallpaperBlur}px) saturate(120%)`};transform:scale(1.06);"></div>
      <div style="position:absolute;inset:0;background:${dimColor};"></div>
    `;
    return;
  }

  layer.innerHTML = '';

  if (cfg.backdrop === 'apple-liquid-aurora') {
    const orbs = isLight
      ? `radial-gradient(circle at 12% 16%, rgba(56, 189, 248, 0.52) 0%, transparent 44%),
         radial-gradient(circle at 86% 14%, rgba(168, 85, 247, 0.44) 0%, transparent 46%),
         radial-gradient(circle at 76% 84%, rgba(244, 114, 182, 0.36) 0%, transparent 46%),
         radial-gradient(circle at 18% 82%, rgba(45, 212, 191, 0.38) 0%, transparent 45%),
         linear-gradient(135deg, #DBEAFE 0%, #EEF2FF 52%, #FCE7F3 100%)`
      : `radial-gradient(circle at 14% 18%, rgba(56, 189, 248, 0.44) 0%, transparent 42%),
         radial-gradient(circle at 85% 16%, rgba(168, 85, 247, 0.42) 0%, transparent 44%),
         radial-gradient(circle at 74% 86%, rgba(236, 72, 153, 0.30) 0%, transparent 44%),
         radial-gradient(circle at 20% 82%, rgba(16, 185, 129, 0.32) 0%, transparent 44%),
         linear-gradient(145deg, #050B18 0%, #0A1530 48%, #100924 100%)`;
    layer.style.cssText = `position:fixed;inset:0;z-index:-1;pointer-events:none;background:${orbs};`;
    return;
  }

  if (cfg.backdrop === 'liquid-mesh') {
    layer.style.cssText = `
      position:fixed;inset:0;z-index:-1;pointer-events:none;
      background-color:${c.app};
      background-image:
        radial-gradient(at 15% 18%, ${rgba(c.brand, isLight ? 0.25 : 0.28)} 0px, transparent 50%),
        radial-gradient(at 85% 20%, ${rgba(c.cyan, isLight ? 0.24 : 0.26)} 0px, transparent 50%),
        radial-gradient(at 60% 88%, ${rgba(c.brand, isLight ? 0.14 : 0.18)} 0px, transparent 52%);
    `;
    return;
  }

  if (cfg.backdrop === 'expressive-mesh') {
    layer.style.cssText = `
      position:fixed;inset:0;z-index:-1;pointer-events:none;
      background-color:${c.app};
      background-image:
        radial-gradient(at 8% 12%, ${rgba(c.brand, isLight ? 0.16 : 0.24)} 0px, transparent 48%),
        radial-gradient(at 92% 86%, ${rgba(c.cyan, isLight ? 0.18 : 0.22)} 0px, transparent 52%);
    `;
    return;
  }

  if (cfg.backdrop === 'mica-noise') {
    layer.style.cssText = `
      position:fixed;inset:0;z-index:-1;pointer-events:none;
      background-color:${c.app};
      background-image:
        radial-gradient(at 20% 0%, ${rgba(c.brand, isLight ? 0.18 : 0.18)} 0px, transparent 55%),
        radial-gradient(at 85% 95%, ${rgba(c.cyan, isLight ? 0.14 : 0.15)} 0px, transparent 55%);
    `;
    return;
  }

  if (cfg.backdrop === 'tactical-grid') {
    const lineCol = rgba(c.brand, isLight ? 0.12 : 0.11);
    layer.style.cssText = `
      position:fixed;inset:0;z-index:-1;pointer-events:none;
      background-color:${c.app};
      background-image:linear-gradient(${lineCol} 1px, transparent 1px), linear-gradient(90deg, ${lineCol} 1px, transparent 1px);
      background-size:32px 32px;
    `;
    return;
  }

  if (cfg.backdrop === 'newsprint') {
    const dotCol = isLight ? 'rgba(60, 48, 30, 0.055)' : 'rgba(245, 239, 226, 0.04)';
    layer.style.cssText = `
      position:fixed;inset:0;z-index:-1;pointer-events:none;
      background-color:${c.app};
      background-image:radial-gradient(${dotCol} 1px, transparent 0);
      background-size:12px 12px;
    `;
    return;
  }

  if (cfg.backdrop === 'cyber-glow') {
    layer.style.cssText = `
      position:fixed;inset:0;z-index:-1;pointer-events:none;
      background-color:${c.app};
      background-image:
        radial-gradient(at 15% 10%, rgba(236, 72, 153, 0.28) 0px, transparent 48%),
        radial-gradient(at 85% 90%, rgba(0, 245, 212, 0.22) 0px, transparent 52%);
    `;
    return;
  }

  layer.style.cssText = `position:fixed;inset:0;z-index:-1;pointer-events:none;background:${c.app};`;
}

// =========================================================================
// APPLY THEME TO DOCUMENT (CSS VARIABLES + APPLE LIQUID GLASS ENGINE)
// =========================================================================
export function applyTheme(cfg = getThemeConfig()) {
  const root = document.documentElement;
  const c = cfg.colors;
  const isLight = cfg.mode === 'light';
  const perf = Boolean(cfg.performanceMode);

  const op = perf ? Math.max(0.92, Number(cfg.opacity) || 0.98) : Math.max(0.22, Math.min(1, Number(cfg.opacity) || 0.98));
  const blurPx = perf ? 0 : Math.max(0, Math.min(36, Number(cfg.blur) || 0));
  const satPct = perf ? 100 : Math.max(100, Math.min(240, Number(cfg.saturation) || 140));
  const rad = Math.max(0, Math.min(26, Number(cfg.radius) || 10));
  const fSize = Math.max(11.5, Math.min(16.5, Number(cfg.fontSize) || 13.5));
  const lHeight = Math.max(1.25, Math.min(1.85, Number(cfg.lineHeight) || 1.5));
  const hWeight = Math.max(500, Math.min(900, Number(cfg.headingWeight) || 700));
  const glowPx = perf ? 0 : Math.max(0, Math.min(24, Number(cfg.borderGlow) || 0));
  const shDepth = perf ? 0 : Math.max(0, Math.min(3, Number(cfg.shadowDepth) || 0));

  const fontPack = FONT_PRESETS[cfg.font] || FONT_PRESETS.modern;
  const monoPack = MONO_PRESETS[cfg.mono] || MONO_PRESETS.jetbrains;
  const sev = SEVERITY_PALETTES[cfg.severityPalette] || SEVERITY_PALETTES.standard;

  root.setAttribute('data-theme', cfg.mode);
  root.setAttribute('data-yn-preset', cfg.presetId);
  root.classList.toggle('yn-liquid-glass', Boolean(cfg.liquidGlass && !perf));
  root.classList.toggle('yn-crt-mode', Boolean(cfg.crtScanlines && !perf));

  ensureAmbientBackdropDom(cfg);

  // In Liquid Glass mode, inner --bg-app boxes become translucent glass layers instead of opaque blocks!
  const innerGlassBg = cfg.liquidGlass && !perf
    ? (isLight ? rgba('#FFFFFF', Math.max(0.28, op - 0.14)) : rgba('#0C162B', Math.max(0.26, op - 0.12)))
    : (op < 0.96 ? rgba(c.app, Math.min(0.95, op + 0.08)) : c.app);

  const borderAlphaSubtle = cfg.liquidGlass ? (isLight ? 0.58 : 0.24) : (isLight ? 0.55 : 0.45);
  const borderAlphaStrong = cfg.liquidGlass ? (isLight ? 0.85 : 0.40) : (isLight ? 0.85 : 0.78);

  const vars = {
    '--bg-app': innerGlassBg,
    '--bg-surface': rgba(c.surface, Math.min(1, op + (cfg.liquidGlass ? 0.04 : 0.06))),
    '--bg-card': rgba(c.card, op),
    '--bg-elevated': rgba(c.elevated, Math.min(1, op + 0.06)),
    '--bg-hover': cfg.liquidGlass
      ? (isLight ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 255, 255, 0.12)')
      : rgba(c.brand, isLight ? 0.1 : 0.15),
    '--bg-glass': rgba(c.surface, Math.max(0.32, op - 0.06)),
    '--border-subtle': rgba(c.border, borderAlphaSubtle),
    '--border-strong': rgba(c.border, borderAlphaStrong),
    '--border-focus': c.brand,
    '--text-primary': c.text,
    '--text-secondary': c.textSecondary,
    '--text-muted': c.textMuted,
    '--brand': c.brand,
    '--brand-dim': rgba(c.brand, isLight ? 0.15 : 0.22),
    '--cyan': c.cyan,
    '--cyan-dim': rgba(c.cyan, isLight ? 0.13 : 0.18),
    '--sev-critical': sev.critical,
    '--sev-critical-dim': rgba(sev.critical, 0.16),
    '--sev-high': sev.high,
    '--sev-medium': sev.medium,
    '--sev-medium-dim': rgba(sev.medium, 0.16),
    '--sev-low': sev.low,
    '--radius-sm': `${Math.max(0, Math.round(rad * 0.55))}px`,
    '--radius-md': `${rad}px`,
    '--radius-lg': `${Math.round(rad * 1.35)}px`,
    '--font-sans': fontPack.sans,
    '--font-display': fontPack.display,
    '--font-mono': monoPack.stack
  };

  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));

  let styleEl = document.getElementById('yn-theme-studio-css');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'yn-theme-studio-css';
    document.head.appendChild(styleEl);
  }

  const padCard = cfg.density === 'compact' ? '10px 12px' : cfg.density === 'spacious' ? '18px 20px' : '14px 16px';
  const glassFilter = blurPx > 0
    ? `backdrop-filter: blur(${blurPx}px) saturate(${satPct}%)${cfg.liquidGlass ? (isLight ? ' brightness(1.06)' : ' brightness(1.08)') : ''};
       -webkit-backdrop-filter: blur(${blurPx}px) saturate(${satPct}%)${cfg.liquidGlass ? (isLight ? ' brightness(1.06)' : ' brightness(1.08)') : ''};`
    : 'backdrop-filter: none; -webkit-backdrop-filter: none;';

  const elevShadow = shDepth === 0
    ? 'none'
    : shDepth === 1
      ? `0 6px 18px ${isLight ? 'rgba(15,23,42,0.08)' : 'rgba(0,0,0,0.34)'}`
      : shDepth === 2
        ? `0 14px 36px ${isLight ? 'rgba(30,58,138,0.14)' : 'rgba(0,0,0,0.52)'}`
        : `0 22px 54px ${isLight ? 'rgba(30,58,138,0.20)' : 'rgba(0,0,0,0.68)'}`;

  const glowShadow = glowPx > 0 ? `, 0 0 ${glowPx}px ${rgba(c.brand, isLight ? 0.18 : 0.24)}` : '';

  // True Apple Liquid Glass Multi-Layer Specular Bevel + Refraction Sheen CSS
  const appleLiquidCSS = cfg.liquidGlass && !perf ? `
    .card, .kpi-card, .modal-box, .layers-popover, .yn-theme-menu, .yn-studio-drawer {
      position: relative;
      background-image: linear-gradient(
        135deg,
        ${isLight ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.16)'} 0%,
        ${isLight ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.04)'} 48%,
        ${isLight ? 'rgba(255,255,255,0.38)' : 'rgba(255,255,255,0.09)'} 100%
      ) !important;
      border: 1px solid ${isLight ? 'rgba(255,255,255,0.78)' : 'rgba(255,255,255,0.22)'} !important;
      box-shadow:
        inset 0 1.5px 0 ${isLight ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.38)'},
        inset 1px 0 0 ${isLight ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.16)'},
        inset 0 -1px 0 ${isLight ? 'rgba(15,23,42,0.08)' : 'rgba(0,0,0,0.38)'},
        ${elevShadow}${glowShadow} !important;
    }
    .ent-sidebar, .ent-topbar, .geo-dossier, .geo-feed, .graph-inspector {
      background-image: linear-gradient(
        180deg,
        ${isLight ? 'rgba(255,255,255,0.56)' : 'rgba(255,255,255,0.11)'} 0%,
        ${isLight ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.03)'} 100%
      ) !important;
      border-color: ${isLight ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.18)'} !important;
      box-shadow: inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.28)'} !important;
    }
    .btn {
      background: ${isLight ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.10)'};
      border: 1px solid ${isLight ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.22)'};
      box-shadow: inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.28)'}, 0 4px 12px ${isLight ? 'rgba(15,23,42,0.08)' : 'rgba(0,0,0,0.28)'};
      backdrop-filter: blur(14px) saturate(180%);
      -webkit-backdrop-filter: blur(14px) saturate(180%);
      transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), background 0.16s ease, box-shadow 0.16s ease;
    }
    .btn:hover:not(:disabled) {
      transform: translateY(-1px);
      background: ${isLight ? 'rgba(255,255,255,0.76)' : 'rgba(255,255,255,0.18)'};
    }
    .btn-primary {
      background: linear-gradient(180deg, ${rgba(c.brand, 0.92)} 0%, ${rgba(c.brand, 0.74)} 100%) !important;
      border-color: rgba(255,255,255,0.38) !important;
      color: #FFFFFF !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.52), 0 6px 18px ${rgba(c.brand, 0.42)} !important;
    }
    .input, .select, .textarea, .topbar-search {
      background: ${isLight ? 'rgba(255,255,255,0.48)' : 'rgba(8,14,28,0.40)'} !important;
      border-color: ${isLight ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.20)'} !important;
      box-shadow: inset 0 1px 2px ${isLight ? 'rgba(15,23,42,0.06)' : 'rgba(0,0,0,0.35)'};
    }
    .nav-link.active {
      background: linear-gradient(90deg, ${rgba(c.brand, 0.30)}, ${rgba(c.cyan, 0.18)}) !important;
      border: 1px solid ${rgba(c.brand, 0.48)} !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.35);
    }
  ` : `
    .card, .kpi-card {
      box-shadow: ${elevShadow}${glowShadow};
    }
  `;

  const spotlightCSS = cfg.spotlight && !perf ? `
    .card, .kpi-card { position: relative; }
    .card::after, .kpi-card::after {
      content: '';
      position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
      opacity: 0; transition: opacity 0.25s ease;
      background: radial-gradient(360px circle at var(--mx, -200px) var(--my, -200px), ${rgba(c.brand, isLight ? 0.11 : 0.15)}, transparent 65%);
    }
    .card:hover::after, .kpi-card:hover::after { opacity: 1; }
  ` : '';

  const crtCSS = cfg.crtScanlines && !perf ? `
    body::after {
      content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 9999;
      background: repeating-linear-gradient(0deg, rgba(0,0,0,0.16) 0px, rgba(0,0,0,0.16) 1px, transparent 1px, transparent 3px),
                  radial-gradient(circle at center, transparent 58%, rgba(0,0,0,0.45) 100%);
    }
  ` : '';

  const editorialCSS = cfg.editorialRules ? `
    .card { border-top: 3px double var(--border-strong) !important; box-shadow: none !important; }
    h1, h2, h3, .page-title, .card-title, .brand-title { font-family: var(--font-display) !important; font-weight: ${hWeight}; letter-spacing: -0.015em; }
    .ent-topbar { border-bottom: 2px solid var(--text-primary) !important; }
  ` : `
    h1, h2, h3, .page-title, .card-title { font-family: var(--font-display); font-weight: ${hWeight}; }
  `;

  const pillCSS = cfg.pillButtons
    ? `.btn, .geo-chip, .domain-chip, .sync-pill, .topbar-search { border-radius: 999px !important; }`
    : '';

  styleEl.textContent = `
    html { background: transparent !important; }
    html, body {
      font-family: var(--font-sans) !important;
      font-size: ${fSize}px !important;
      line-height: ${lHeight};
      color: var(--text-primary) !important;
      background: transparent !important;
    }
    .ent-layout, .ent-main, .ent-content { background: transparent !important; }

    /* Zero-Jitter Tabular Numerals for Clocks, KPIs, Coordinates & Risk Scores */
    .clock-strip, .kpi-val, .sync-pill, .geo-coords, .d-metric, .mono {
      font-variant-numeric: tabular-nums !important;
    }

    .ent-sidebar, .ent-topbar, .ent-mobbar, .card, .kpi-card, .modal-box, .layers-popover, .geo-dossier, .geo-feed, .graph-inspector, .yn-theme-menu, .yn-studio-drawer {
      ${glassFilter}
    }
    .card { padding: ${padCard}; border-radius: var(--radius-md); }
    .kpi-card, .wire-item, .insp-card, .geo-item { border-radius: var(--radius-md); }
    .input, .select, .textarea { border-radius: var(--radius-sm); font-family: var(--font-sans); }
    .mono, code, pre, kbd { font-family: var(--font-mono) !important; }

    /* Zen / Presentation Mode (Shift + Z) */
    html.yn-zen-mode .ent-sidebar,
    html.yn-zen-mode .ent-topbar,
    html.yn-zen-mode .ent-mobbar { display: none !important; }

    ${appleLiquidCSS}
    ${spotlightCSS}
    ${crtCSS}
    ${editorialCSS}
    ${pillCSS}

    /* Quick Theme Dropdown & Studio UI */
    .yn-theme-wrap { position: relative; display: inline-flex; align-items: center; }
    .yn-theme-menu {
      position: absolute; top: calc(100% + 7px); right: 0; width: 310px; max-height: 78vh; overflow-y: auto;
      background: var(--bg-surface); border: 1px solid var(--border-strong);
      border-radius: var(--radius-md); padding: 10px; box-shadow: 0 20px 48px rgba(0,0,0,0.52); z-index: 950;
    }
    .yn-theme-grp {
      font-family: var(--font-mono); font-size: 9.5px; font-weight: 800; letter-spacing: 0.9px;
      color: var(--text-muted); margin: 9px 0 5px; padding-top: 7px; border-top: 1px solid var(--border-subtle);
      text-transform: uppercase;
    }
    .yn-theme-grp:first-child { margin-top: 0; padding-top: 0; border-top: none; }
    .yn-theme-opt {
      width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 7px 9px; border-radius: var(--radius-sm); border: 1px solid transparent;
      background: transparent; color: var(--text-primary); font-size: 12px; font-weight: 600;
      cursor: pointer; text-align: left;
    }
    .yn-theme-opt:hover { background: var(--bg-hover); }
    .yn-theme-opt.active { background: var(--brand-dim); border-color: var(--brand); }
    .yn-swatches { display: inline-flex; gap: 3px; flex-shrink: 0; }
    .yn-swatch { width: 10px; height: 10px; border-radius: 50%; border: 1px solid rgba(128,128,128,0.45); }

    .yn-studio-backdrop {
      position: fixed; inset: 0; background: rgba(0,0,0,0.48); z-index: 1200;
      display: flex; justify-content: flex-end;
    }
    .yn-studio-drawer {
      width: 470px; max-width: 96vw; height: 100%; overflow-y: auto;
      background: var(--bg-surface); border-left: 1px solid var(--border-strong);
      padding: 16px; display: flex; flex-direction: column; gap: 14px;
      box-shadow: -16px 0 46px rgba(0,0,0,0.58);
    }
    .yn-preset-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .yn-preset-card {
      padding: 9px 10px; border-radius: var(--radius-sm);
      background: var(--bg-card); border: 1px solid var(--border-subtle);
      cursor: pointer; text-align: left; color: var(--text-primary);
    }
    .yn-preset-card:hover { border-color: var(--brand); }
    .yn-preset-card.active { border-color: var(--brand); background: var(--brand-dim); box-shadow: 0 0 0 1px var(--brand); }
    .yn-color-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .yn-color-cell {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 6px 9px; border-radius: var(--radius-sm);
      background: var(--bg-card); border: 1px solid var(--border-subtle); font-size: 11.5px;
    }
    .yn-color-cell input[type="color"] { width: 28px; height: 22px; border: none; background: transparent; cursor: pointer; padding: 0; }
    .yn-slider-row {
      display: flex; flex-direction: column; gap: 4px; font-size: 11.5px;
      padding: 7px 9px; border-radius: var(--radius-sm);
      background: var(--bg-card); border: 1px solid var(--border-subtle);
    }
    .yn-slider-row input[type="range"] { width: 100%; accent-color: var(--brand); cursor: pointer; }
  `;
  syncChartJsToTheme(cfg);
}
function syncChartJsToTheme(cfg) {
  const Chart = window.Chart;
  if (!Chart || cfg.syncVisuals === false) return;
  const c = cfg.colors;
  const isLight = cfg.mode === 'light';
  const gridCol = rgba(c.border, isLight ? 0.35 : 0.25);
  const tickCol = c.textSecondary;

  try {
    Chart.defaults.color = tickCol;
    Chart.defaults.borderColor = gridCol;
    if (Chart.defaults.font) Chart.defaults.font.family = (FONT_PRESETS[cfg.font] || FONT_PRESETS.modern).sans;

    Object.values(Chart.instances || {}).forEach((ch) => {
      if (!ch?.options) return;
      ch.options.color = tickCol;
      const pl = ch.options.plugins || {};
      if (pl.legend?.labels) pl.legend.labels.color = tickCol;
      if (pl.title) pl.title.color = c.text;
      if (pl.tooltip) {
        pl.tooltip.backgroundColor = rgba(c.surface, 0.94);
        pl.tooltip.titleColor = c.text;
        pl.tooltip.bodyColor = c.textSecondary;
        pl.tooltip.borderColor = c.border;
      }
      Object.values(ch.options.scales || {}).forEach((sc) => {
        if (!sc) return;
        if (sc.ticks) sc.ticks.color = tickCol;
        if (sc.grid) sc.grid.color = gridCol;
        if (sc.border) sc.border.color = gridCol;
        if (sc.title) sc.title.color = c.text;
        if (sc.pointLabels) sc.pointLabels.color = tickCol;
      });
      ch.update('none');
    });
  } catch {}
}
export function initThemeEngine() {
  bindGlobalInteractions();
  const cfg = getThemeConfig();
  applyTheme(cfg);

  // Hydrate custom wallpaper asynchronously from IndexedDB if active
  if (cfg.hasWallpaper) {
    loadWallpaperDataUrl().then((url) => {
      if (url) {
        activeWallpaperDataUrl = url;
        applyTheme(getThemeConfig());
      }
    });
  }

  // Start Auto Day/Night Scheduler & OS Dark/Light Listener
  evaluateAutoSchedule();
  if (!autoSchedTimer) {
    autoSchedTimer = setInterval(evaluateAutoSchedule, 60000);
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', evaluateAutoSchedule);
  }
  return cfg;
}

// =========================================================================
// REUSABLE FULL THEME & APPEARANCE STUDIO UI (Drawer + settings.html)
// =========================================================================
export function renderThemeStudioInto(container) {
  if (!container) return;

  const paint = () => {
    const cfg = getThemeConfig();
    const presets = Object.values(THEME_PRESETS);
    const profiles = getSavedProfiles();
    const sched = getAutoSchedule();
    const accentPalette = ['#6366F1', '#007AFF', '#3E8BFF', '#0EA5E9', '#10B981', '#EC4899', '#FF8800', '#EF4444', '#991B1B', '#8B5CF6', '#33FF66'];

    container.innerHTML = `
      <!-- 1. THEME PRESETS -->
      <div>
        <div class="mono muted" style="font-size:10px;font-weight:800;letter-spacing:0.8px;margin-bottom:7px;">1. SELECT THEME PRESET (${presets.length} STYLES)</div>
        <div class="yn-preset-grid">
          ${presets.map((p) => `
            <button class="yn-preset-card ${cfg.presetId === p.id ? 'active' : ''}" data-preset="${p.id}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;margin-bottom:4px;">
                <span style="font-weight:700;font-size:11.8px;">${esc(p.name)}</span>
                <span class="yn-swatches">${p.swatches.map((s) => `<span class="yn-swatch" style="background:${s};"></span>`).join('')}</span>
              </div>
              <div class="mono muted" style="font-size:9.5px;">${esc(p.group)} · ${p.mode.toUpperCase()}</div>
            </button>
          `).join('')}
        </div>
      </div>

      <!-- 2. NAMED CUSTOM PROFILES -->
      <div>
        <div class="mono muted" style="font-size:10px;font-weight:800;letter-spacing:0.8px;margin-bottom:7px;">2. SAVED CUSTOM PROFILES (${profiles.length})</div>
        <div style="display:flex;gap:6px;margin-bottom:7px;">
          <input id="yn-prof-name" class="input" style="flex:1;height:30px;font-size:12px;" placeholder="Name current look (e.g. My Liquid Glass)..." />
          <button id="yn-prof-save" class="btn btn-sm btn-primary">Save Profile</button>
        </div>
        ${profiles.length ? `
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${profiles.map((pr) => `
              <span style="display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:999px;background:var(--bg-card);border:1px solid var(--border-subtle);font-size:11.5px;">
                <button data-load-prof="${pr.id}" style="background:none;border:none;color:var(--text-primary);cursor:pointer;font-weight:600;padding:0;">${esc(pr.name)}</button>
                <button data-del-prof="${pr.id}" style="background:none;border:none;color:var(--sev-critical);cursor:pointer;font-weight:800;padding:0 2px;">&times;</button>
              </span>
            `).join('')}
          </div>
        ` : '<div class="mono muted" style="font-size:10.5px;">No custom profiles saved yet.</div>'}
      </div>

      <!-- 3. CUSTOM WALLPAPER + DYNAMIC MATERIAL YOU COLOR -->
      <div>
        <div class="mono muted" style="font-size:10px;font-weight:800;letter-spacing:0.8px;margin-bottom:7px;">3. CUSTOM WALLPAPER &amp; DYNAMIC AUTO-ACCENT</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
          <button id="yn-wp-upload" class="btn btn-sm btn-primary">Upload Wallpaper Image</button>
          ${cfg.hasWallpaper ? '<button id="yn-wp-autoaccent" class="btn btn-sm">Extract Dynamic Colors</button>' : ''}
          ${cfg.hasWallpaper ? '<button id="yn-wp-clear" class="btn btn-sm btn-danger">Remove Wallpaper</button>' : ''}
        </div>
        ${cfg.hasWallpaper ? `
          <div class="yn-color-grid">
            <label class="yn-slider-row">
              <div style="display:flex;justify-content:space-between;"><span>Wallpaper Blur</span><strong class="mono">${cfg.wallpaperBlur}px</strong></div>
              <input type="range" data-range="wallpaperBlur" min="0" max="28" value="${cfg.wallpaperBlur}" />
            </label>
            <label class="yn-slider-row">
              <div style="display:flex;justify-content:space-between;"><span>Wallpaper Dim</span><strong class="mono">${Math.round(cfg.wallpaperDim * 100)}%</strong></div>
              <input type="range" data-range="wallpaperDim" min="0" max="85" value="${Math.round(cfg.wallpaperDim * 100)}" />
            </label>
          </div>
        ` : '<div class="mono muted" style="font-size:10.5px;">Upload any photo — works best with Apple Liquid Glass (40–55% opacity) &amp; Android 17.</div>'}
      </div>

      <!-- 4. QUICK ACCENTS & COLOR PICKERS -->
      <div>
        <div class="mono muted" style="font-size:10px;font-weight:800;letter-spacing:0.8px;margin-bottom:7px;">4. COLORS &amp; QUICK VIBRANT ACCENTS</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px;">
          ${accentPalette.map((hex) => `
            <button class="yn-accent-dot" data-accent="${hex}" title="Set Primary Accent ${hex}"
              style="width:22px;height:22px;border-radius:50%;background:${hex};border:2px solid ${cfg.colors.brand.toLowerCase() === hex.toLowerCase() ? '#FFF' : 'rgba(255,255,255,0.22)'};cursor:pointer;"></button>
          `).join('')}
        </div>
        <div class="yn-color-grid">
          <label class="yn-color-cell"><span>Primary Accent</span><input type="color" data-col="brand" value="${esc(cfg.colors.brand)}" /></label>
          <label class="yn-color-cell"><span>Secondary / Cyan</span><input type="color" data-col="cyan" value="${esc(cfg.colors.cyan)}" /></label>
          <label class="yn-color-cell"><span>App Background</span><input type="color" data-col="app" value="${esc(cfg.colors.app)}" /></label>
          <label class="yn-color-cell"><span>Sidebar / Surface</span><input type="color" data-col="surface" value="${esc(cfg.colors.surface)}" /></label>
          <label class="yn-color-cell"><span>Card Background</span><input type="color" data-col="card" value="${esc(cfg.colors.card)}" /></label>
          <label class="yn-color-cell"><span>Primary Text</span><input type="color" data-col="text" value="${esc(cfg.colors.text)}" /></label>
          <label class="yn-color-cell"><span>Muted Text</span><input type="color" data-col="textMuted" value="${esc(cfg.colors.textMuted)}" /></label>
          <label class="yn-color-cell"><span>Border Tint</span><input type="color" data-col="border" value="${esc(cfg.colors.border)}" /></label>
        </div>
      </div>

      <!-- 5. GLASS, TRANSPARENCY, SATURATION, SHADOWS & TYPOGRAPHY -->
      <div>
        <div class="mono muted" style="font-size:10px;font-weight:800;letter-spacing:0.8px;margin-bottom:7px;">5. GLASS OPTICS, TRANSPARENCY &amp; GEOMETRY</div>
        <div class="yn-color-grid">
          <label class="yn-slider-row">
            <div style="display:flex;justify-content:space-between;"><span>Panel Opacity</span><strong class="mono">${Math.round(cfg.opacity * 100)}%</strong></div>
            <input type="range" data-range="opacity" min="25" max="100" value="${Math.round(cfg.opacity * 100)}" />
          </label>
          <label class="yn-slider-row">
            <div style="display:flex;justify-content:space-between;"><span>Glass Blur</span><strong class="mono">${cfg.blur}px</strong></div>
            <input type="range" data-range="blur" min="0" max="36" value="${cfg.blur}" />
          </label>
          <label class="yn-slider-row">
            <div style="display:flex;justify-content:space-between;"><span>Glass Saturation</span><strong class="mono">${cfg.saturation}%</strong></div>
            <input type="range" data-range="saturation" min="100" max="240" value="${cfg.saturation}" />
          </label>
          <label class="yn-slider-row">
            <div style="display:flex;justify-content:space-between;"><span>Border Glow</span><strong class="mono">${cfg.borderGlow}px</strong></div>
            <input type="range" data-range="borderGlow" min="0" max="24" value="${cfg.borderGlow}" />
          </label>
          <label class="yn-slider-row">
            <div style="display:flex;justify-content:space-between;"><span>Corner Radius</span><strong class="mono">${cfg.radius}px</strong></div>
            <input type="range" data-range="radius" min="0" max="24" value="${cfg.radius}" />
          </label>
          <label class="yn-slider-row">
            <div style="display:flex;justify-content:space-between;"><span>Shadow Depth</span><strong class="mono">${cfg.shadowDepth}</strong></div>
            <input type="range" data-range="shadowDepth" min="0" max="3" value="${cfg.shadowDepth}" />
          </label>
          <label class="yn-slider-row">
            <div style="display:flex;justify-content:space-between;"><span>Base Font Size</span><strong class="mono">${cfg.fontSize}px</strong></div>
            <input type="range" data-range="fontSize" min="12" max="16" step="0.5" value="${cfg.fontSize}" />
          </label>
          <label class="yn-slider-row">
            <div style="display:flex;justify-content:space-between;"><span>Line Height</span><strong class="mono">${cfg.lineHeight}</strong></div>
            <input type="range" data-range="lineHeight" min="1.3" max="1.8" step="0.05" value="${cfg.lineHeight}" />
          </label>
        </div>
      </div>

      <!-- 6. FONTS, BACKDROP, SEVERITY PALETTE & EFFECTS -->
      <div>
        <div class="mono muted" style="font-size:10px;font-weight:800;letter-spacing:0.8px;margin-bottom:7px;">6. FONTS, BACKDROP &amp; READABILITY</div>
        <div class="yn-color-grid">
          <div class="form-group">
            <label style="font-size:11px;">Interface Font</label>
            <select class="select" data-sel="font">
              ${Object.entries(FONT_PRESETS).map(([k, v]) => `<option value="${k}" ${cfg.font === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label style="font-size:11px;">Data / Mono Font</label>
            <select class="select" data-sel="mono">
              ${Object.entries(MONO_PRESETS).map(([k, v]) => `<option value="${k}" ${cfg.mono === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label style="font-size:11px;">Ambient Backdrop</label>
            <select class="select" data-sel="backdrop">
              ${Object.entries(BACKDROP_PRESETS).map(([k, v]) => `<option value="${k}" ${cfg.backdrop === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label style="font-size:11px;">Threat Severity Palette</label>
            <select class="select" data-sel="severityPalette">
              ${Object.entries(SEVERITY_PALETTES).map(([k, v]) => `<option value="${k}" ${cfg.severityPalette === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label style="font-size:11px;">Layout Density</label>
            <select class="select" data-sel="density">
              <option value="compact" ${cfg.density === 'compact' ? 'selected' : ''}>Compact (Terminal)</option>
              <option value="balanced" ${cfg.density === 'balanced' ? 'selected' : ''}>Balanced (Default)</option>
              <option value="spacious" ${cfg.density === 'spacious' ? 'selected' : ''}>Spacious (One UI)</option>
            </select>
          </div>
          <div class="form-group">
            <label style="font-size:11px;">Headline Weight</label>
            <select class="select" data-sel="headingWeight">
              <option value="600" ${Number(cfg.headingWeight) === 600 ? 'selected' : ''}>Semi-Bold (600)</option>
              <option value="700" ${Number(cfg.headingWeight) === 700 ? 'selected' : ''}>Bold (700)</option>
              <option value="800" ${Number(cfg.headingWeight) === 800 ? 'selected' : ''}>Extra Bold (800)</option>
            </select>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:9px;font-size:11.8px;">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" data-chk="liquidGlass" ${cfg.liquidGlass ? 'checked' : ''} /><span>Apple Liquid Glass Optics</span></label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" data-chk="spotlight" ${cfg.spotlight ? 'checked' : ''} /><span>Fluent Cursor Spotlight</span></label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" data-chk="pillButtons" ${cfg.pillButtons ? 'checked' : ''} /><span>Expressive Pill Buttons</span></label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" data-chk="editorialRules" ${cfg.editorialRules ? 'checked' : ''} /><span>Newspaper Double Rules</span></label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" data-chk="crtScanlines" ${cfg.crtScanlines ? 'checked' : ''} /><span>Retro CRT Scanlines</span></label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" data-chk="syncVisuals" ${cfg.syncVisuals ? 'checked' : ''} /><span>Auto-Sync Map &amp; Charts</span></label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;grid-column:span 2;"><input type="checkbox" data-chk="performanceMode" ${cfg.performanceMode ? 'checked' : ''} /><span><strong>Low-GPU / Battery Mode</strong> (Disables blur &amp; spotlight for max FPS)</span></label>
        </div>
      </div>

      <!-- 7. AUTO DAY / NIGHT SCHEDULER -->
      <div>
        <div class="mono muted" style="font-size:10px;font-weight:800;letter-spacing:0.8px;margin-bottom:7px;">7. AUTO DAY / NIGHT THEME SCHEDULER</div>
        <div class="yn-color-grid">
          <div class="form-group">
            <label style="font-size:11px;">Automation Mode</label>
            <select id="yn-sched-mode" class="select">
              <option value="off" ${sched.mode === 'off' ? 'selected' : ''}>Manual (Off)</option>
              <option value="os" ${sched.mode === 'os' ? 'selected' : ''}>Follow Windows / OS Mode</option>
              <option value="schedule" ${sched.mode === 'schedule' ? 'selected' : ''}>Time Schedule (Local Clock)</option>
            </select>
          </div>
          <div class="form-group">
            <label style="font-size:11px;">Day / Night Hours</label>
            <div style="display:flex;gap:4px;">
              <input id="yn-sched-day-t" type="time" class="input" value="${esc(sched.dayStart)}" style="flex:1;padding:0 4px;" />
              <input id="yn-sched-night-t" type="time" class="input" value="${esc(sched.nightStart)}" style="flex:1;padding:0 4px;" />
            </div>
          </div>
          <div class="form-group">
            <label style="font-size:11px;">Daytime Theme</label>
            <select id="yn-sched-day" class="select">
              ${presets.map((p) => `<option value="${p.id}" ${sched.dayPreset === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label style="font-size:11px;">Nighttime Theme</label>
            <select id="yn-sched-night" class="select">
              ${presets.map((p) => `<option value="${p.id}" ${sched.nightPreset === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <!-- 8. UTILITIES -->
      <div style="display:flex;flex-wrap:wrap;gap:7px;padding-top:8px;border-top:1px solid var(--border-subtle);">
        <button class="btn btn-sm" data-act="zen">Toggle Zen Mode (Shift+Z)</button>
        <button class="btn btn-sm" data-act="reset">Reset Defaults</button>
        <button class="btn btn-sm" data-act="export">Export JSON</button>
        <button class="btn btn-sm" data-act="import">Import JSON</button>
      </div>
    `;

    // Presets
    container.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => { selectThemePreset(btn.dataset.preset); paint(); });
    });

    // Named Profiles
    container.querySelector('#yn-prof-save')?.addEventListener('click', () => {
      const name = container.querySelector('#yn-prof-name').value.trim();
      if (!name) return;
      saveNamedProfile(name);
      paint();
    });
    container.querySelectorAll('[data-load-prof]').forEach((b) => {
      b.addEventListener('click', () => { loadNamedProfile(b.dataset.loadProf); paint(); });
    });
    container.querySelectorAll('[data-del-prof]').forEach((b) => {
      b.addEventListener('click', () => { deleteNamedProfile(b.dataset.delProf); paint(); });
    });

    // Wallpaper Upload + Dynamic Auto-Accent
    container.querySelector('#yn-wp-upload')?.addEventListener('click', () => {
      const fIn = document.createElement('input');
      fIn.type = 'file';
      fIn.accept = 'image/*';
      fIn.onchange = async (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = String(reader.result || '');
          await saveWallpaperDataUrl(dataUrl);
          const pal = await extractPaletteFromImage(dataUrl);
          saveThemeConfig({
            hasWallpaper: true,
            ...(pal ? { colors: { brand: pal.brand, cyan: pal.cyan } } : {})
          });
          paint();
        };
        reader.readAsDataURL(file);
      };
      fIn.click();
    });

    container.querySelector('#yn-wp-autoaccent')?.addEventListener('click', async () => {
      const url = activeWallpaperDataUrl || await loadWallpaperDataUrl();
      if (!url) return;
      const pal = await extractPaletteFromImage(url);
      if (pal) {
        saveThemeConfig({ colors: { brand: pal.brand, cyan: pal.cyan } });
        paint();
      }
    });

    container.querySelector('#yn-wp-clear')?.addEventListener('click', async () => {
      await clearWallpaperDataUrl();
      paint();
    });

    // Quick Accents & Colors
    container.querySelectorAll('[data-accent]').forEach((dot) => {
      dot.addEventListener('click', () => { saveThemeConfig({ colors: { brand: dot.dataset.accent } }); paint(); });
    });
    container.querySelectorAll('[data-col]').forEach((inp) => {
      inp.addEventListener('input', () => { saveThemeConfig({ colors: { [inp.dataset.col]: inp.value } }); });
    });

    // Sliders
    container.querySelectorAll('[data-range]').forEach((rng) => {
      rng.addEventListener('input', () => {
        const key = rng.dataset.range;
        const isPct = key === 'opacity' || key === 'wallpaperDim';
        const val = isPct ? Number(rng.value) / 100 : Number(rng.value);
        saveThemeConfig({ [key]: val });
        const lbl = rng.parentElement.querySelector('strong');
        if (lbl) {
          lbl.textContent = isPct || key === 'saturation'
            ? `${rng.value}%`
            : (key === 'shadowDepth' || key === 'lineHeight' ? String(rng.value) : `${rng.value}px`);
        }
      });
    });

    // Selects & Checkboxes
    container.querySelectorAll('[data-sel]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const k = sel.dataset.sel;
        saveThemeConfig({ [k]: k === 'headingWeight' ? Number(sel.value) : sel.value });
      });
    });
    container.querySelectorAll('[data-chk]').forEach((chk) => {
      chk.addEventListener('change', () => { saveThemeConfig({ [chk.dataset.chk]: chk.checked }); });
    });

    // Auto Scheduler
    const syncSched = () => {
      saveAutoSchedule({
        mode: container.querySelector('#yn-sched-mode').value,
        dayStart: container.querySelector('#yn-sched-day-t').value,
        nightStart: container.querySelector('#yn-sched-night-t').value,
        dayPreset: container.querySelector('#yn-sched-day').value,
        nightPreset: container.querySelector('#yn-sched-night').value
      });
    };
    ['#yn-sched-mode', '#yn-sched-day-t', '#yn-sched-night-t', '#yn-sched-day', '#yn-sched-night'].forEach((id) => {
      container.querySelector(id)?.addEventListener('change', syncSched);
    });

    // Bottom Actions
    container.querySelector('[data-act="zen"]')?.addEventListener('click', () => toggleZenMode());
    container.querySelector('[data-act="reset"]')?.addEventListener('click', () => { resetThemeConfig(); paint(); });
    container.querySelector('[data-act="export"]')?.addEventListener('click', () => {
      const json = JSON.stringify(getThemeConfig(), null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Yuddhniti_Theme_${getThemeConfig().presetId}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    container.querySelector('[data-act="import"]')?.addEventListener('click', () => {
      const fIn = document.createElement('input');
      fIn.type = 'file';
      fIn.accept = '.json';
      fIn.onchange = async (ev) => {
        const f = ev.target.files?.[0];
        if (!f) return;
        try {
          const parsed = JSON.parse(await f.text());
          if (!parsed?.colors) throw new Error('Invalid theme file');
          saveThemeConfig(parsed);
          paint();
        } catch (err) {
          alert(`Could not import theme: ${err.message}`);
        }
      };
      fIn.click();
    });
  };

  paint();
}

export function openThemeCustomizerDrawer() {
  document.getElementById('yn-studio-backdrop')?.remove();
  const backdrop = document.createElement('div');
  backdrop.id = 'yn-studio-backdrop';
  backdrop.className = 'yn-studio-backdrop';
  backdrop.innerHTML = `
    <aside class="yn-studio-drawer">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border-subtle);padding-bottom:10px;">
        <div>
          <div class="mono" style="font-size:10px;color:var(--brand);font-weight:800;letter-spacing:0.8px;">YUDDHNITI APPEARANCE v2.0</div>
          <div style="font-weight:800;font-size:15px;">Live Theme &amp; UI Studio</div>
        </div>
        <button id="yn-studio-close" class="btn btn-ghost btn-sm">&times;</button>
      </div>
      <div id="yn-studio-body" style="display:flex;flex-direction:column;gap:14px;"></div>
    </aside>
  `;
  document.body.appendChild(backdrop);

  const close = () => backdrop.remove();
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  backdrop.querySelector('#yn-studio-close')?.addEventListener('click', close);

  renderThemeStudioInto(backdrop.querySelector('#yn-studio-body'));
}

export function mountThemeQuickPicker(mountEl) {
  if (!mountEl) return;

  const renderMenu = (menuEl) => {
    const cur = getThemeConfig();
    const profiles = getSavedProfiles();
    const groups = new Map();
    Object.values(THEME_PRESETS).forEach((p) => {
      if (!groups.has(p.group)) groups.set(p.group, []);
      groups.get(p.group).push(p);
    });

    let html = '';
    if (profiles.length) {
      html += `<div class="yn-theme-grp">Saved Custom Profiles</div>`;
      html += profiles.map((pr) => `
        <button class="yn-theme-opt" data-pick-prof="${pr.id}">
          <span>&#9733; ${esc(pr.name)}</span>
          <span class="yn-swatches">
            <span class="yn-swatch" style="background:${esc(pr.config?.colors?.app || '#000')};"></span>
            <span class="yn-swatch" style="background:${esc(pr.config?.colors?.brand || '#6366F1')};"></span>
          </span>
        </button>
      `).join('');
    }

    groups.forEach((list, grpName) => {
      html += `<div class="yn-theme-grp">${esc(grpName)}</div>`;
      html += list.map((p) => `
        <button class="yn-theme-opt ${cur.presetId === p.id ? 'active' : ''}" data-pick="${p.id}">
          <span>${esc(p.name)}</span>
          <span class="yn-swatches">${p.swatches.map((s) => `<span class="yn-swatch" style="background:${s};"></span>`).join('')}</span>
        </button>
      `).join('');
    });

    html += `
      <div style="margin-top:9px;padding-top:8px;border-top:1px solid var(--border-subtle);display:flex;gap:6px;">
        <button id="yn-open-studio-btn" class="btn btn-sm btn-primary" style="flex:1;">Customize Studio...</button>
        <button id="yn-quick-zen-btn" class="btn btn-sm" title="Zen Mode (Shift+Z)">Zen</button>
      </div>
    `;
    menuEl.innerHTML = html;

    menuEl.querySelectorAll('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectThemePreset(btn.dataset.pick);
        renderMenu(menuEl);
        updateTriggerLabel();
      });
    });

    menuEl.querySelectorAll('[data-pick-prof]').forEach((btn) => {
      btn.addEventListener('click', () => {
        loadNamedProfile(btn.dataset.pickProf);
        renderMenu(menuEl);
        updateTriggerLabel();
      });
    });

    menuEl.querySelector('#yn-open-studio-btn')?.addEventListener('click', () => {
      menuEl.classList.add('hidden');
      openThemeCustomizerDrawer();
    });

    menuEl.querySelector('#yn-quick-zen-btn')?.addEventListener('click', () => {
      menuEl.classList.add('hidden');
      toggleZenMode();
    });
  };

  mountEl.className = 'yn-theme-wrap';
  mountEl.innerHTML = `
    <button id="yn-theme-trigger" class="btn btn-sm" title="Switch Theme or Open Live Customizer">
      <span id="yn-theme-dot" style="width:9px;height:9px;border-radius:50%;background:var(--brand);display:inline-block;"></span>
      <span id="yn-theme-lbl">Theme</span>
      <span style="opacity:0.65;font-size:10px;">&#9662;</span>
    </button>
    <div id="yn-theme-menu" class="yn-theme-menu hidden"></div>
  `;

  const trigger = mountEl.querySelector('#yn-theme-trigger');
  const menu = mountEl.querySelector('#yn-theme-menu');
  const lbl = mountEl.querySelector('#yn-theme-lbl');
  const dot = mountEl.querySelector('#yn-theme-dot');

  const updateTriggerLabel = () => {
    const cfg = getThemeConfig();
    const p = THEME_PRESETS[cfg.presetId];
    if (lbl) lbl.textContent = p ? p.name.split(' ')[0] : 'Theme';
    if (dot) dot.style.background = cfg.colors.brand;
  };

  updateTriggerLabel();
  window.addEventListener('yn:theme-changed', updateTriggerLabel);

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = menu.classList.contains('hidden');
    if (willOpen) renderMenu(menu);
    menu.classList.toggle('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!mountEl.contains(e.target)) menu.classList.add('hidden');
  });
}