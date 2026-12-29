/**
 * The page theme, stored in localStorage. Importing this module applies the
 * saved theme, so import it near the top of each page's entry point:
 * `import "@/utils/theme";`
 */

export type Theme = "dark" | "light" | "system";

const THEME_STORAGE_KEY = "app-theme";
const DEFAULT_THEME: Theme = "dark";

export function getTheme(): Theme {
	return (localStorage.getItem(THEME_STORAGE_KEY) as Theme) ?? DEFAULT_THEME;
}

export function setTheme(theme: Theme): void {
	localStorage.setItem(THEME_STORAGE_KEY, theme);
	document.documentElement.setAttribute("data-theme", theme);
}

document.documentElement.setAttribute("data-theme", getTheme());
