import type React from 'react';

export type AccentColorId = 'auto' | 'blue' | 'emerald' | 'violet' | 'pink' | 'amber' | 'cyan';

export type WallpaperPresetId =
  | 'none'
  | 'rainy-window'
  | 'tokyo-night'
  | 'cozy-lamp'
  | 'sunset-clouds'
  | 'morning-balcony'
  | 'christmas-eve'
  | 'tet-lanterns'
  | 'custom';

export type SeasonalThemeId = 'off' | 'auto' | 'christmas' | 'tet';
export type ActiveSeason = 'none' | 'christmas' | 'tet';

export interface VisualPreferences {
  accentColor: AccentColorId;
  wallpaperPreset: WallpaperPresetId;
  customWallpaper: string | null;
  glassBlur: number; // 0..28 px
  glassOpacity: number; // 55..96 (%)
  glowCaret: boolean;
  performanceMode?: boolean;
  seasonalTheme?: SeasonalThemeId;
  dsaMode?: boolean;
}

export function resolveActiveSeason(
  pref: SeasonalThemeId | undefined = 'auto',
  now: Date = new Date()
): ActiveSeason {
  if (pref === 'off') return 'none';
  if (pref === 'christmas') return 'christmas';
  if (pref === 'tet') return 'tet';
  const month = now.getMonth() + 1; // 1..12
  const day = now.getDate();
  if (month === 12 && day >= 1 && day <= 28) return 'christmas';
  if ((month === 1 && day >= 15) || (month === 2 && day <= 22)) return 'tet';
  return 'none';
}

export interface AccentPreset {
  id: AccentColorId;
  label: string;
  primary: string;
  secondary: string;
  glow: string;
  activeBg: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'auto',
    label: 'Theo Theme',
    primary: '#3B82F6',
    secondary: '#38BDF8',
    glow: 'rgba(59, 130, 246, 0.36)',
    activeBg: 'rgba(59, 130, 246, 0.18)'
  },
  {
    id: 'blue',
    label: 'Xanh Dương',
    primary: '#3B82F6',
    secondary: '#60A5FA',
    glow: 'rgba(59, 130, 246, 0.42)',
    activeBg: 'rgba(59, 130, 246, 0.2)'
  },
  {
    id: 'cyan',
    label: 'Ngọc Lam',
    primary: '#06B6D4',
    secondary: '#38BDF8',
    glow: 'rgba(6, 182, 212, 0.42)',
    activeBg: 'rgba(6, 182, 212, 0.2)'
  },
  {
    id: 'emerald',
    label: 'Lục Bảo',
    primary: '#10B981',
    secondary: '#34D399',
    glow: 'rgba(16, 185, 129, 0.42)',
    activeBg: 'rgba(16, 185, 129, 0.2)'
  },
  {
    id: 'violet',
    label: 'Tím Neon',
    primary: '#8B5CF6',
    secondary: '#C084FC',
    glow: 'rgba(139, 92, 246, 0.42)',
    activeBg: 'rgba(139, 92, 246, 0.2)'
  },
  {
    id: 'pink',
    label: 'Hồng Sakura',
    primary: '#EC4899',
    secondary: '#F472B6',
    glow: 'rgba(236, 72, 153, 0.42)',
    activeBg: 'rgba(236, 72, 153, 0.2)'
  },
  {
    id: 'amber',
    label: 'Hoàng Hôn',
    primary: '#F59E0B',
    secondary: '#FB923C',
    glow: 'rgba(245, 158, 11, 0.42)',
    activeBg: 'rgba(245, 158, 11, 0.2)'
  }
];

export interface WallpaperPresetItem {
  id: Exclude<WallpaperPresetId, 'custom'>;
  label: string;
  labelEn: string;
  imageUrl?: string;
  background: string;
}

export const WALLPAPER_PRESETS: WallpaperPresetItem[] = [
  {
    id: 'none',
    label: 'Mặc định',
    labelEn: 'Default',
    background: 'none'
  },
  {
    id: 'rainy-window',
    label: 'Mưa Đêm',
    labelEn: 'Rainy Night',
    imageUrl: '/wallpapers/rainy-window.jpg',
    background: 'url("/wallpapers/rainy-window.jpg") center / cover no-repeat'
  },
  {
    id: 'tokyo-night',
    label: 'Phố Tokyo',
    labelEn: 'Tokyo Night',
    imageUrl: '/wallpapers/tokyo-night.jpg',
    background: 'url("/wallpapers/tokyo-night.jpg") center / cover no-repeat'
  },
  {
    id: 'cozy-lamp',
    label: 'Đèn Ấm',
    labelEn: 'Cozy Lamp',
    imageUrl: '/wallpapers/cozy-lamp.jpg',
    background: 'url("/wallpapers/cozy-lamp.jpg") center / cover no-repeat'
  },
  {
    id: 'sunset-clouds',
    label: 'Hoàng Hôn',
    labelEn: 'Sunset Sky',
    imageUrl: '/wallpapers/sunset-clouds.jpg',
    background: 'url("/wallpapers/sunset-clouds.jpg") center / cover no-repeat'
  },
  {
    id: 'morning-balcony',
    label: 'Ban Công',
    labelEn: 'Morning',
    imageUrl: '/wallpapers/morning-balcony.jpg',
    background: 'url("/wallpapers/morning-balcony.jpg") center / cover no-repeat'
  },
  {
    id: 'christmas-eve',
    label: 'Đêm Noel',
    labelEn: 'Christmas',
    imageUrl: '/wallpapers/christmas-eve.jpg',
    background: 'url("/wallpapers/christmas-eve.jpg") center / cover no-repeat'
  },
  {
    id: 'tet-lanterns',
    label: 'Đêm Tết',
    labelEn: 'Lunar New Year',
    imageUrl: '/wallpapers/tet-lanterns.jpg',
    background: 'url("/wallpapers/tet-lanterns.jpg") center / cover no-repeat'
  }
];

const LEGACY_WALLPAPER_MAP: Record<string, WallpaperPresetId> = {
  'aurora-navy': 'rainy-window',
  'deep-ocean': 'tokyo-night',
  'nebula-violet': 'sunset-clouds',
  'emerald-mist': 'cozy-lamp',
  'sunset-dusk': 'sunset-clouds'
};

const STORAGE_KEY = 'codeide_visual_prefs_v1';

export const DEFAULT_VISUAL_PREFS: VisualPreferences = {
  accentColor: 'auto',
  wallpaperPreset: 'none',
  customWallpaper: null,
  glassBlur: 18,
  glassOpacity: 78,
  glowCaret: true,
  performanceMode: false,
  seasonalTheme: 'auto',
  dsaMode: true
};

export function loadVisualPreferences(): VisualPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VISUAL_PREFS;
    const parsed = JSON.parse(raw) as Partial<VisualPreferences>;
    const rawPreset = typeof parsed.wallpaperPreset === 'string' ? parsed.wallpaperPreset : 'none';
    const migratedPreset = (LEGACY_WALLPAPER_MAP[rawPreset] || rawPreset) as WallpaperPresetId;
    return {
      accentColor: parsed.accentColor || 'auto',
      wallpaperPreset: migratedPreset || 'none',
      customWallpaper: typeof parsed.customWallpaper === 'string' ? parsed.customWallpaper : null,
      glassBlur:
        typeof parsed.glassBlur === 'number'
          ? Math.min(28, Math.max(0, parsed.glassBlur))
          : DEFAULT_VISUAL_PREFS.glassBlur,
      glassOpacity:
        typeof parsed.glassOpacity === 'number'
          ? Math.min(96, Math.max(52, parsed.glassOpacity))
          : DEFAULT_VISUAL_PREFS.glassOpacity,
      glowCaret: typeof parsed.glowCaret === 'boolean' ? parsed.glowCaret : true,
      performanceMode: typeof parsed.performanceMode === 'boolean' ? parsed.performanceMode : false,
      seasonalTheme:
        parsed.seasonalTheme === 'off' ||
        parsed.seasonalTheme === 'auto' ||
        parsed.seasonalTheme === 'christmas' ||
        parsed.seasonalTheme === 'tet'
          ? parsed.seasonalTheme
          : 'auto',
      dsaMode: typeof parsed.dsaMode === 'boolean' ? parsed.dsaMode : true
    };
  } catch {
    return DEFAULT_VISUAL_PREFS;
  }
}

export function saveVisualPreferences(prefs: VisualPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Nếu ảnh quá lớn vượt localStorage, lưu cấu hình không kèm customWallpaper
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...prefs, customWallpaper: null, wallpaperPreset: 'rainy-window' })
      );
    } catch {
      // Bỏ qua
    }
  }
}

/**
 * Nén ảnh người dùng chọn từ Album iPhone/iPad về tối đa 1400px JPEG để lưu mượt & không tốn RAM.
 */
export function compressWallpaperFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Không đọc được ảnh nền'));
      img.onload = () => {
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function resolveWallpaperStyle(prefs: VisualPreferences): React.CSSProperties | null {
  if (prefs.wallpaperPreset === 'none') return null;
  if (prefs.wallpaperPreset === 'custom' && prefs.customWallpaper) {
    return {
      backgroundImage: `url("${prefs.customWallpaper}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center'
    };
  }
  const found = WALLPAPER_PRESETS.find((w) => w.id === prefs.wallpaperPreset);
  if (!found || found.background === 'none') return null;
  if (found.imageUrl) {
    return {
      backgroundImage: `url("${found.imageUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center'
    };
  }
  return { background: found.background };
}
