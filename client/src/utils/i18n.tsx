import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type UiLanguage = 'vi' | 'en';

const STORAGE_KEY = 'codeide_ui_lang';

export function getStoredUiLanguage(): UiLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'vi') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'vi';
}

interface I18nContextValue {
  lang: UiLanguage;
  isEn: boolean;
  setLang: (next: UiLanguage) => void;
  /** Chọn chuỗi trực tiếp theo ngôn ngữ hiện tại (an toàn tuyệt đối, không lo thiếu key) */
  pick: <T = string>(vi: T, en: T) => T;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'vi',
  isEn: false,
  setLang: () => {},
  pick: (vi) => vi
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<UiLanguage>(() => getStoredUiLanguage());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = useCallback((next: UiLanguage) => {
    setLangState(next);
  }, []);

  const pick = useCallback(
    <T = string,>(vi: T, en: T): T => (lang === 'en' ? en : vi),
    [lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      isEn: lang === 'en',
      setLang,
      pick
    }),
    [lang, setLang, pick]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
