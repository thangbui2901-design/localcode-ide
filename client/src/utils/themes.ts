export type UiThemeId =
  | 'midnight-indigo'
  | 'tokyo-night'
  | 'catppuccin-mocha'
  | 'cyber-emerald'
  | 'oled-obsidian'
  | 'lavender-light'
  | 'rose-pine-dawn';

export interface ThemeSyntaxPalette {
  foreground: string;
  comment: string;
  keyword: string;
  string: string;
  number: string;
  type: string;
  lineNumber: string;
}

export interface ThemeDefinition {
  id: UiThemeId;
  name: string;
  shortName: string;
  mode: 'dark' | 'light';
  canvasBg: string;
  bgSwatch: string;
  accentSwatch: string;
  monacoTheme: string;
  syntax: ThemeSyntaxPalette;
}

export const UI_THEMES: ThemeDefinition[] = [
  {
    id: 'midnight-indigo',
    name: 'Midnight Navy',
    shortName: 'Midnight',
    mode: 'dark',
    canvasBg: '#060913',
    bgSwatch: '#0F1629',
    accentSwatch: '#3B82F6',
    monacoTheme: 'vs-dark-modern',
    syntax: {
      foreground: '#ECEAF8',
      comment: '6E7191',
      keyword: 'A78BFA',
      string: '5EEAD4',
      number: 'F472B6',
      type: '38BDF8',
      lineNumber: '#5C5F7A'
    }
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    shortName: 'Tokyo Night',
    mode: 'dark',
    canvasBg: '#13141E',
    bgSwatch: '#1A1B26',
    accentSwatch: '#7AA2F7',
    monacoTheme: 'vs-dark-modern',
    syntax: {
      foreground: '#C0CAF5',
      comment: '565F89',
      keyword: 'BB9AF7',
      string: '9ECE6A',
      number: 'FF9E64',
      type: '2AC3DE',
      lineNumber: '#3B4261'
    }
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    shortName: 'Catppuccin',
    mode: 'dark',
    canvasBg: '#161622',
    bgSwatch: '#1E1E2E',
    accentSwatch: '#CBA6F7',
    monacoTheme: 'vs-dark-modern',
    syntax: {
      foreground: '#CDD6F4',
      comment: '6C7086',
      keyword: 'CBA6F7',
      string: 'A6E3A1',
      number: 'FAB387',
      type: '89DCEB',
      lineNumber: '#585B70'
    }
  },
  {
    id: 'cyber-emerald',
    name: 'Cyber Emerald',
    shortName: 'Emerald',
    mode: 'dark',
    canvasBg: '#060D0B',
    bgSwatch: '#0C1714',
    accentSwatch: '#10B981',
    monacoTheme: 'vs-dark-modern',
    syntax: {
      foreground: '#E6F7F1',
      comment: '5B7D72',
      keyword: '34D399',
      string: '67E8F9',
      number: 'FBBF24',
      type: '38BDF8',
      lineNumber: '#3E5E54'
    }
  },
  {
    id: 'oled-obsidian',
    name: 'OLED Obsidian',
    shortName: 'OLED Black',
    mode: 'dark',
    canvasBg: '#000000',
    bgSwatch: '#0D0E13',
    accentSwatch: '#38BDF8',
    monacoTheme: 'vs-dark-modern',
    syntax: {
      foreground: '#F4F4F6',
      comment: '6B7280',
      keyword: 'C084FC',
      string: '34D399',
      number: 'FB7185',
      type: '38BDF8',
      lineNumber: '#525866'
    }
  },
  {
    id: 'lavender-light',
    name: 'Lavender Daylight',
    shortName: 'Daylight',
    mode: 'light',
    canvasBg: '#EEF1F8',
    bgSwatch: '#FFFFFF',
    accentSwatch: '#6D4AFF',
    monacoTheme: 'code-ide-light',
    syntax: {
      foreground: '#17162B',
      comment: '8C89A6',
      keyword: '6D4AFF',
      string: '0D9488',
      number: 'DB2777',
      type: '0284C7',
      lineNumber: '#9E9BB8'
    }
  },
  {
    id: 'rose-pine-dawn',
    name: 'Rosé Pine Dawn',
    shortName: 'Rosé Dawn',
    mode: 'light',
    canvasBg: '#F2E9E1',
    bgSwatch: '#FAF4ED',
    accentSwatch: '#D7827E',
    monacoTheme: 'code-ide-light',
    syntax: {
      foreground: '#575279',
      comment: '9893A5',
      keyword: '286983',
      string: 'EA9D34',
      number: 'B4637A',
      type: '907AA9',
      lineNumber: '#9893A5'
    }
  }
];

export function getThemeById(id: string | null | undefined): ThemeDefinition {
  return UI_THEMES.find((t) => t.id === id) || UI_THEMES[0];
}
