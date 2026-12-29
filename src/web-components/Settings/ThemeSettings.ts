import { getTheme, setTheme, type Theme } from "@/utils/theme";

export class ThemeSettings {
	private select: HTMLSelectElement;

	constructor(shadowRoot: ShadowRoot) {
		this.select = shadowRoot.getElementById("themeSelect") as HTMLSelectElement;
		this.select.addEventListener("change", () =>
			setTheme(this.select.value as Theme),
		);
	}

	load() {
		this.select.value = getTheme();
	}
}
