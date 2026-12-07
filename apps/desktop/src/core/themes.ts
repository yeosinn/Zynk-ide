export type BuiltinThemeId =
  | 'zynk-obsidian'
  | 'zynk-midnight'
  | 'zynk-tokyo'
  | 'zynk-catppuccin'
  | 'zynk-nord'
  | 'zynk-paper';

export interface ZynkThemeDefinition {
  id: string;
  name: string;
  isDark: boolean;
  vars: {
    canvas: string;
    surface: string;
    elevated: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    accent: string;
  };
  monacoTokens: {
    comment: string;
    keyword: string;
    string: string;
    number: string;
    function: string;
    type: string;
    variable: string;
    selection: string;
    lineHighlight: string;
  };
}

export const BUILTIN_THEMES: ZynkThemeDefinition[] = [
  {
    id: 'zynk-obsidian',
    name: 'Zynk Obsidian',
    isDark: true,
    vars: {
      canvas: '#090A0D',
      surface: '#0E1015',
      elevated: '#151821',
      border: 'rgba(255, 255, 255, 0.07)',
      textPrimary: '#F3F4F6',
      textSecondary: '#9CA3AF',
      textMuted: '#5B6270',
      accent: '#6366F1',
    },
    monacoTokens: {
      comment: '525866',
      keyword: '818CF8',
      string: '34D399',
      number: 'FBBF24',
      function: '60A5FA',
      type: '38BDF8',
      variable: 'E5E7EB',
      selection: '#6366F138',
      lineHighlight: '#FFFFFF08',
    },
  },
  {
    id: 'zynk-midnight',
    name: 'Zynk Midnight',
    isDark: true,
    vars: {
      canvas: '#0B101B',
      surface: '#101726',
      elevated: '#172033',
      border: 'rgba(148, 163, 184, 0.12)',
      textPrimary: '#F1F5F9',
      textSecondary: '#94A3B8',
      textMuted: '#64748B',
      accent: '#38BDF8',
    },
    monacoTokens: {
      comment: '64748B',
      keyword: '38BDF8',
      string: '4ADE80',
      number: 'F59E0B',
      function: '93C5FD',
      type: '2DD4BF',
      variable: 'F1F5F9',
      selection: '#38BDF833',
      lineHighlight: '#FFFFFF08',
    },
  },
  {
    id: 'zynk-tokyo',
    name: 'Tokyo Night',
    isDark: true,
    vars: {
      canvas: '#1A1B26',
      surface: '#16161E',
      elevated: '#24283B',
      border: 'rgba(169, 177, 214, 0.12)',
      textPrimary: '#C0CAF5',
      textSecondary: '#9AA5CE',
      textMuted: '#565F89',
      accent: '#7AA2F7',
    },
    monacoTokens: {
      comment: '565F89',
      keyword: 'BB9AF7',
      string: '9ECE6A',
      number: 'FF9E64',
      function: '7AA2F7',
      type: '2AC3DE',
      variable: 'C0CAF5',
      selection: '#7AA2F736',
      lineHighlight: '#292E4255',
    },
  },
  {
    id: 'zynk-catppuccin',
    name: 'Catppuccin Mocha',
    isDark: true,
    vars: {
      canvas: '#1E1E2E',
      surface: '#181825',
      elevated: '#313244',
      border: 'rgba(205, 214, 244, 0.1)',
      textPrimary: '#CDD6F4',
      textSecondary: '#A6ADC8',
      textMuted: '#6C7086',
      accent: '#CBA6F7',
    },
    monacoTokens: {
      comment: '6C7086',
      keyword: 'CBA6F7',
      string: 'A6E3A1',
      number: 'FAB387',
      function: '89B4FA',
      type: '94E2D5',
      variable: 'CDD6F4',
      selection: '#CBA6F733',
      lineHighlight: '#FFFFFF09',
    },
  },
  {
    id: 'zynk-nord',
    name: 'Nord Minimal',
    isDark: true,
    vars: {
      canvas: '#242933',
      surface: '#2E3440',
      elevated: '#3B4252',
      border: 'rgba(216, 222, 233, 0.1)',
      textPrimary: '#ECEFF4',
      textSecondary: '#D8DEE9',
      textMuted: '#7B88A1',
      accent: '#88C0D0',
    },
    monacoTokens: {
      comment: '616E88',
      keyword: '81A1C1',
      string: 'A3BE8C',
      number: 'B48EAD',
      function: '88C0D0',
      type: '8FBCBB',
      variable: 'ECEFF4',
      selection: '#88C0D033',
      lineHighlight: '#3B425255',
    },
  },
  {
    id: 'zynk-paper',
    name: 'Zynk Paper',
    isDark: false,
    vars: {
      canvas: '#FFFFFF',
      surface: '#F8F9FA',
      elevated: '#F1F3F5',
      border: 'rgba(0, 0, 0, 0.08)',
      textPrimary: '#111827',
      textSecondary: '#4B5563',
      textMuted: '#9CA3AF',
      accent: '#4F46E5',
    },
    monacoTokens: {
      comment: '9CA3AF',
      keyword: '4F46E5',
      string: '059669',
      number: 'D97706',
      function: '2563EB',
      type: '0284C7',
      variable: '111827',
      selection: '#4F46E524',
      lineHighlight: '#11182708',
    },
  },
];

export function applyThemeCss(theme: ZynkThemeDefinition) {
  const root = document.documentElement;
  root.classList.toggle('dark', theme.isDark);
  root.classList.toggle('light', !theme.isDark);
  root.style.setProperty('--bg-canvas', theme.vars.canvas);
  root.style.setProperty('--bg-surface', theme.vars.surface);
  root.style.setProperty('--bg-elevated', theme.vars.elevated);
  root.style.setProperty('--border-hairline', theme.vars.border);
  root.style.setProperty('--text-primary', theme.vars.textPrimary);
  root.style.setProperty('--text-secondary', theme.vars.textSecondary);
  root.style.setProperty('--text-muted', theme.vars.textMuted);
  root.style.setProperty('--accent', theme.vars.accent);
}

export function parseVsCodeThemeJson(rawJson: string, fallbackName = 'VS Code Custom'): ZynkThemeDefinition {
  const parsed = JSON.parse(rawJson) as {
    name?: string;
    type?: string;
    colors?: Record<string, string>;
  };
  const c = parsed.colors ?? {};
  const isDark = parsed.type !== 'light';
  const bg = c['editor.background'] || (isDark ? '#0D1117' : '#FFFFFF');
  const sb = c['sideBar.background'] || bg;
  const fg = c['editor.foreground'] || (isDark ? '#E6EDF3' : '#111827');
  const accent = c['button.background'] || c['focusBorder'] || '#6366F1';

  return {
    id: `custom-${Date.now()}`,
    name: parsed.name || fallbackName,
    isDark,
    vars: {
      canvas: bg,
      surface: sb,
      elevated: c['editorWidget.background'] || sb,
      border: c['panel.border'] || (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)'),
      textPrimary: fg,
      textSecondary: c['descriptionForeground'] || (isDark ? '#9CA3AF' : '#4B5563'),
      textMuted: isDark ? '#6B7280' : '#9CA3AF',
      accent,
    },
    monacoTokens: {
      comment: isDark ? '6E7681' : '9CA3AF',
      keyword: accent.replace('#', '').slice(0, 6) || '818CF8',
      string: isDark ? '34D399' : '059669',
      number: isDark ? 'FBBF24' : 'D97706',
      function: isDark ? '60A5FA' : '2563EB',
      type: isDark ? '38BDF8' : '0284C7',
      variable: fg.replace('#', '').slice(0, 6) || 'E5E7EB',
      selection: `${accent.slice(0, 7)}33`,
      lineHighlight: isDark ? '#FFFFFF08' : '#00000008',
    },
  };
}
