/** تصميم الواجهة لكل مستخدم: رجالي (أخضر) أو نسائي (توتي) */
export type UiTheme = 'male' | 'female';

const STORAGE_KEY = 'school_ui_theme';

export const getStoredUiTheme = (): UiTheme => {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'female' ? 'female' : 'male';
  } catch {
    return 'male';
  }
};

export const applyUiTheme = (theme: UiTheme) => {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // ignore
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'female' ? '#7a2e57' : '#059669');
};
