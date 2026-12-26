export type Theme = "dark" | "light";

const KEY = "all-ai:theme";

export const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(KEY, theme);
}

export function restoreTheme() {
  if (localStorage.getItem(KEY) === "light") document.documentElement.dataset.theme = "light";
}
