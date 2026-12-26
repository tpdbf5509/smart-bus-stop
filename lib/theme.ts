export type Theme = "dark" | "light";

const KEY = "all-ai:theme";
const CHANGED = "all-ai:theme-changed";

export function onThemeChange(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
}

export const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  window.dispatchEvent(new Event(CHANGED));
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // 저장하지 못해도 이번 화면에는 적용됩니다.
  }
}

export function restoreTheme() {
  if (localStorage.getItem(KEY) === "light") applyTheme("light");
}
