import * as settings from "@/db/appSettingsDbActions";
import { errorMessage } from "@/utils/errorMessage";

type Field<T> = {
	get: () => Promise<T>;
	set: (value: T) => Promise<unknown>;
};

/** Numeric inputs of the main settings form, keyed by input id/name. */
const NUMBER_FIELDS: Record<string, Field<number>> = {
	startingCupLayerHeight: {
		get: settings.getStartingCupLayerHeight,
		set: settings.setStartingCupLayerHeight,
	},
	lineWidthAdjustment: {
		get: settings.getLineWidthAdjustment,
		set: settings.setLineWidthAdjustment,
	},
	circularResolution: {
		get: settings.getCircularSegments,
		set: settings.setCircularSegments,
	},
	secondsPerLayer: {
		get: settings.getSecondsPerLayer,
		set: settings.setSecondsPerLayer,
	},
	constantSpeed: {
		get: settings.getConstantSpeed,
		set: settings.setConstantSpeed,
	},
	ePerRevolution: {
		get: settings.getEPerRevolution,
		set: settings.setEPerRevolution,
	},
	fanSpeed: { get: settings.getFanSpeed, set: settings.setFanSpeed },
	cupTransitionSpeed: {
		get: settings.getCupTransitionSpeed,
		set: settings.setCupTransitionSpeed,
	},
	cupHeaterHoldTime: {
		get: settings.getCupHeaterHoldTime,
		set: settings.setCupHeaterHoldTime,
	},
	cupHeaterTemperatureTolerance: {
		get: settings.getCupHeaterTemperatureTolerance,
		set: settings.setCupHeaterTemperatureTolerance,
	},
};

/** Inputs of the test cylinder form. */
const TEST_CYLINDER_FIELDS: Record<string, Field<number>> = {
	testCylinderHeight: {
		get: settings.getTestCylinderHeight,
		set: settings.setTestCylinderHeight,
	},
	testCylinderInnerDiameter: {
		get: settings.getTestCylinderInnerDiameter,
		set: settings.setTestCylinderInnerDiameter,
	},
};

/**
 * Checkboxes and the layer speed radio, saved as soon as they change.
 * The "useSecondsPerLayer" radio's partner is "useConstantSpeed".
 */
const TOGGLE_FIELDS: Record<string, Field<boolean>> = {
	useSecondsPerLayer: {
		get: settings.getUseSecondsPerLayer,
		set: settings.setUseSecondsPerLayer,
	},
	useOutputCorrection: {
		get: settings.getUseOutputCorrection,
		set: settings.setUseOutputCorrection,
	},
	useFlowLimit: {
		get: settings.getUseFlowLimit,
		set: settings.setUseFlowLimit,
	},
};

const SAVED_MESSAGE_MS = 2000;
const IDLE_MESSAGE = "Changes save automatically";

/**
 * Every setting saves as soon as it changes: numbers when the input is left
 * or Enter is pressed, toggles when flipped. Invalid numbers are not saved.
 */
export class SettingsForms {
	form: HTMLFormElement;
	testCylinderForm: HTMLFormElement;
	useSecondsPerLayer: HTMLInputElement;
	useConstantSpeed: HTMLInputElement;
	saveStatus: HTMLElement;
	#statusTimer: ReturnType<typeof setTimeout> | undefined;

	constructor(private shadowRoot: ShadowRoot) {
		this.form = this.#el<HTMLFormElement>("settingsForm");
		this.testCylinderForm = this.#el<HTMLFormElement>("testCylinderSettings");
		this.useSecondsPerLayer = this.#el("useSecondsPerLayer");
		this.useConstantSpeed = this.#el("useConstantSpeed");
		this.saveStatus = this.#el("settingsSaveStatus");

		for (const [id, field] of Object.entries({
			...NUMBER_FIELDS,
			...TEST_CYLINDER_FIELDS,
		})) {
			const input = this.#el(id);
			input.addEventListener("change", () => this.#saveNumber(input, field));
		}

		for (const [id, { set }] of Object.entries(TOGGLE_FIELDS)) {
			if (id === "useSecondsPerLayer") continue;
			this.#el(id).addEventListener("change", (evt) => {
				this.#report(set((evt.currentTarget as HTMLInputElement).checked));
			});
		}

		// A radio only fires change when it becomes checked, so listen to both.
		for (const radio of [this.useSecondsPerLayer, this.useConstantSpeed]) {
			radio.addEventListener("change", () => {
				this.#report(
					settings.setUseSecondsPerLayer(this.useSecondsPerLayer.checked),
				);
				this.#showSpeedField();
			});
		}

		// Enter in a field submits its form: save everything, keep the dialog open.
		this.form.addEventListener("submit", (evt) => this.saveSettings(evt));
		this.testCylinderForm.addEventListener("submit", (evt) =>
			this.saveTestCylinderSettings(evt),
		);
	}

	#el<T extends HTMLElement = HTMLInputElement>(id: string): T | null {
		return this.shadowRoot.getElementById(id) as T | null;
	}

	/** Shows only the speed input that applies to the selected mode. */
	#showSpeedField() {
		const bySeconds = this.useSecondsPerLayer.checked;
		this.#el("secondsPerLayerField").hidden = !bySeconds;
		this.#el("constantSpeedField").hidden = bySeconds;
	}

	#setStatus(message: string, isError = false) {
		clearTimeout(this.#statusTimer);
		this.saveStatus.textContent = message;
		this.saveStatus.classList.toggle("error", isError);
	}

	/** Shows "Saved" once `saving` resolves, then returns to the idle hint. */
	async #report(saving: Promise<unknown>) {
		try {
			await saving;
			this.#setStatus("Saved");
			this.#statusTimer = setTimeout(
				() => this.#setStatus(IDLE_MESSAGE),
				SAVED_MESSAGE_MS,
			);
		} catch (error) {
			this.#setStatus(`Could not save: ${errorMessage(error)}`, true);
		}
	}

	#saveNumber(input: HTMLInputElement, { set }: Field<number>) {
		if (!input.checkValidity()) {
			this.#setStatus(`Not saved: ${input.validationMessage}`, true);
			return Promise.resolve();
		}
		return this.#report(set(Number(input.value)));
	}

	#saveAll(fields: Record<string, Field<number>>) {
		return Promise.all(
			Object.entries(fields).map(([id, field]) =>
				this.#saveNumber(this.#el(id), field),
			),
		);
	}

	async saveSettings(evt: Event) {
		evt.preventDefault();
		await this.#saveAll(NUMBER_FIELDS);
	}

	async saveTestCylinderSettings(evt: Event) {
		evt.preventDefault();
		await this.#saveAll(TEST_CYLINDER_FIELDS);
	}

	async loadDataIntoForm() {
		const fields: [string, Field<number | boolean>][] = [
			...Object.entries(NUMBER_FIELDS),
			...Object.entries(TEST_CYLINDER_FIELDS),
			...Object.entries(TOGGLE_FIELDS),
		] as [string, Field<number | boolean>][];

		const values = await Promise.all(fields.map(([, { get }]) => get()));

		fields.forEach(([id], i) => {
			const input = this.#el(id);
			const value = values[i];

			if (!input) {
				console.warn(
					`Input element with id "${id}" not found in settings form.`,
				);
			} else if (input.type === "checkbox" || input.type === "radio") {
				input.checked = Boolean(value);
			} else {
				input.value = value.toString();
			}
		});

		this.useConstantSpeed.checked = !this.useSecondsPerLayer.checked;
		this.#showSpeedField();
		this.#setStatus(IDLE_MESSAGE);
	}
}
