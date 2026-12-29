import { beforeEach, expect, test, vi } from "vitest";
import * as settingsDb from "@/db/appSettingsDbActions";
import template from "./Settings.html?raw";
import { SettingsForms } from "./SettingsForms";

vi.mock("@/db/appSettingsDbActions");

let root: ShadowRoot;
let forms: SettingsForms;

beforeEach(() => {
	vi.resetAllMocks();
	root = document.createElement("div").attachShadow({ mode: "open" });
	root.innerHTML = template;
	forms = new SettingsForms(root);
});

test("loads persisted settings into inputs, including the checkbox and fan speed", async () => {
	vi.mocked(settingsDb.getStartingCupLayerHeight).mockResolvedValue(2);
	vi.mocked(settingsDb.getLineWidthAdjustment).mockResolvedValue(1.2);
	vi.mocked(settingsDb.getCircularSegments).mockResolvedValue(128);
	vi.mocked(settingsDb.getTestCylinderHeight).mockResolvedValue(50);
	vi.mocked(settingsDb.getTestCylinderInnerDiameter).mockResolvedValue(70);
	vi.mocked(settingsDb.getSecondsPerLayer).mockResolvedValue(12);
	vi.mocked(settingsDb.getEPerRevolution).mockResolvedValue(31.3);
	vi.mocked(settingsDb.getUseSecondsPerLayer).mockResolvedValue(true);
	vi.mocked(settingsDb.getUseOutputCorrection).mockResolvedValue(true);
	vi.mocked(settingsDb.getUseFlowLimit).mockResolvedValue(true);
	vi.mocked(settingsDb.getConstantSpeed).mockResolvedValue(1200);
	vi.mocked(settingsDb.getFanSpeed).mockResolvedValue(65);
	vi.mocked(settingsDb.getCupTransitionSpeed).mockResolvedValue(1000);
	vi.mocked(settingsDb.getCupHeaterHoldTime).mockResolvedValue(30);
	vi.mocked(settingsDb.getCupHeaterTemperatureTolerance).mockResolvedValue(2.5);

	await forms.loadDataIntoForm();

	expect(root.querySelector<HTMLInputElement>("#fanSpeed").value).toBe("65");
	expect(
		root.querySelector<HTMLInputElement>("#circularResolution").value,
	).toBe("128");
	expect(forms.useSecondsPerLayer.checked).toBe(true);
	expect(
		root.querySelector<HTMLInputElement>("#useOutputCorrection").checked,
	).toBe(true);
	expect(root.querySelector<HTMLInputElement>("#useFlowLimit").checked).toBe(
		true,
	);
	expect(
		root.querySelector<HTMLInputElement>("#cupHeaterTemperatureTolerance")
			.value,
	).toBe("2.5");
	expect(
		root.querySelector<HTMLInputElement>("#cupTransitionSpeed").value,
	).toBe("1000");
	expect(root.querySelector<HTMLInputElement>("#cupHeaterHoldTime").value).toBe(
		"30",
	);
});

test("form events save fan speed and checkbox changes", async () => {
	root.querySelector<HTMLInputElement>("#fanSpeed").value = "75";
	root.querySelector<HTMLInputElement>("#cupTransitionSpeed").value = "900";
	root.querySelector<HTMLInputElement>("#cupHeaterHoldTime").value = "45";
	root.querySelector<HTMLInputElement>("#cupHeaterTemperatureTolerance").value =
		"1.5";
	forms.form.dispatchEvent(new Event("submit", { cancelable: true }));
	await vi.waitFor(() =>
		expect(settingsDb.setFanSpeed).toHaveBeenCalledWith(75),
	);

	expect(settingsDb.setCupTransitionSpeed).toHaveBeenCalledWith(900);
	expect(settingsDb.setCupHeaterHoldTime).toHaveBeenCalledWith(45);
	expect(settingsDb.setCupHeaterTemperatureTolerance).toHaveBeenCalledWith(1.5);
	forms.useSecondsPerLayer.checked = true;
	forms.useSecondsPerLayer.dispatchEvent(new Event("change"));
	expect(settingsDb.setUseSecondsPerLayer).toHaveBeenCalledWith(true);
});

test("test cylinder submission saves dimensions and prevents closing the dialog", async () => {
	root.querySelector<HTMLInputElement>("#testCylinderHeight").value = "60";
	root.querySelector<HTMLInputElement>("#testCylinderInnerDiameter").value =
		"72";
	const event = new Event("submit", { cancelable: true });
	forms.testCylinderForm.dispatchEvent(event);

	expect(event.defaultPrevented).toBe(true);
	await vi.waitFor(() => {
		expect(settingsDb.setTestCylinderHeight).toHaveBeenCalledWith(60);
		expect(settingsDb.setTestCylinderInnerDiameter).toHaveBeenCalledWith(72);
	});
});

test("output correction switch saves both enabled and disabled states", () => {
	const input = root.querySelector<HTMLInputElement>("#useOutputCorrection");
	expect(input.checked).toBe(false);
	for (const checked of [true, false]) {
		input.checked = checked;
		input.dispatchEvent(new Event("change"));
		expect(settingsDb.setUseOutputCorrection).toHaveBeenLastCalledWith(checked);
	}
});

test("flow limit switch saves both enabled and disabled states", () => {
	const input = root.querySelector<HTMLInputElement>("#useFlowLimit");
	expect(input.checked).toBe(false);
	for (const checked of [true, false]) {
		input.checked = checked;
		input.dispatchEvent(new Event("change"));
		expect(settingsDb.setUseFlowLimit).toHaveBeenLastCalledWith(checked);
	}
});

test("a number saves as soon as it changes and reports it", async () => {
	vi.mocked(settingsDb.setFanSpeed).mockResolvedValue(1);
	const input = root.querySelector<HTMLInputElement>("#fanSpeed");
	input.value = "80";
	input.dispatchEvent(new Event("change"));

	expect(settingsDb.setFanSpeed).toHaveBeenCalledWith(80);
	await vi.waitFor(() => expect(forms.saveStatus.textContent).toBe("Saved"));
});

test("an invalid number is not saved", () => {
	const input = root.querySelector<HTMLInputElement>("#fanSpeed");
	input.value = "150"; // max is 100
	input.dispatchEvent(new Event("change"));

	expect(settingsDb.setFanSpeed).not.toHaveBeenCalled();
	expect(forms.saveStatus.textContent).toMatch(/^Not saved/);
	expect(forms.saveStatus.classList.contains("error")).toBe(true);
});

test("pressing Enter saves without closing the dialog", () => {
	const event = new Event("submit", { cancelable: true });
	forms.form.dispatchEvent(event);
	expect(event.defaultPrevented).toBe(true);
});
