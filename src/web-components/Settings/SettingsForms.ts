import * as settings from "@/db/appSettingsDbActions";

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

/** Checkboxes, saved as soon as they change. */
const CHECKBOX_FIELDS: Record<string, Field<boolean>> = {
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

const saveNumbers = (
	form: HTMLFormElement,
	fields: Record<string, Field<number>>,
) => {
	const data = new FormData(form);
	return Promise.all(
		Object.entries(fields).map(([name, { set }]) =>
			set(Number(data.get(name))),
		),
	);
};

export class SettingsForms {
	form: HTMLFormElement;
	testCylinderForm: HTMLFormElement;
	useSecondsPerLayer: HTMLInputElement;

	constructor(private shadowRoot: ShadowRoot) {
		this.form = this.#el<HTMLFormElement>("settingsForm");
		this.testCylinderForm = this.#el<HTMLFormElement>("testCylinderSettings");
		this.useSecondsPerLayer = this.#el("useSecondsPerLayer");

		for (const [id, { set }] of Object.entries(CHECKBOX_FIELDS)) {
			this.#el(id).addEventListener("change", (evt) => {
				set((evt.currentTarget as HTMLInputElement).checked);
			});
		}

		this.form.addEventListener("submit", (evt) => this.saveSettings(evt));
		this.testCylinderForm.addEventListener("submit", (evt) =>
			this.saveTestCylinderSettings(evt),
		);
	}

	#el<T extends HTMLElement = HTMLInputElement>(id: string): T | null {
		return this.shadowRoot.getElementById(id) as T | null;
	}

	async saveSettings(e: SubmitEvent) {
		await saveNumbers(e.target as HTMLFormElement, NUMBER_FIELDS);
	}

	async saveTestCylinderSettings(evt: Event) {
		// Keep the dialog open.
		evt.preventDefault();
		await saveNumbers(this.testCylinderForm, TEST_CYLINDER_FIELDS);
	}

	async loadDataIntoForm() {
		const fields: [string, Field<number | boolean>][] = [
			...Object.entries(NUMBER_FIELDS),
			...Object.entries(TEST_CYLINDER_FIELDS),
			...Object.entries(CHECKBOX_FIELDS),
		] as [string, Field<number | boolean>][];

		const values = await Promise.all(fields.map(([, { get }]) => get()));

		fields.forEach(([id], i) => {
			const input = this.#el(id);
			const value = values[i];

			if (!input) {
				console.warn(
					`Input element with id "${id}" not found in settings form.`,
				);
			} else if (input.type === "checkbox") {
				input.checked = Boolean(value);
			} else {
				input.value = value.toString();
			}
		});
	}
}
