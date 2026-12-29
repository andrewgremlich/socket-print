import { Vector3 } from "three";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
	getUseFlowLimit,
	getUseOutputCorrection,
} from "@/db/appSettingsDbActions";
import {
	describeExtrusionPlan,
	formatLevelRanges,
	planExtrusionPerLevel,
} from "./planExtrusion";

vi.mock("@/db/appSettingsDbActions", () => ({
	getCircularSegments: vi.fn().mockResolvedValue(3),
	getSecondsPerLayer: vi.fn().mockResolvedValue(12),
	getConstantSpeed: vi.fn().mockResolvedValue(1200),
	getUseSecondsPerLayer: vi.fn().mockResolvedValue(true),
	getEPerRevolution: vi.fn().mockResolvedValue(31.3),
	getLineWidthAdjustment: vi.fn().mockResolvedValue(1.2),
	getUseOutputCorrection: vi.fn(),
	getUseFlowLimit: vi.fn(),
}));

vi.mock("@/db/formValuesDbActions", () => ({
	getLayerHeight: vi.fn().mockResolvedValue(1),
	getNozzleSize: vi.fn().mockResolvedValue(5),
}));

vi.mock("@/db/materialProfilesDbActions", () => ({
	getActiveMaterialProfileDensity: vi.fn().mockResolvedValue(0.0009),
	getActiveMaterialProfileGramsPerRevolution: vi.fn().mockResolvedValue(0.2),
	getActiveMaterialProfileOutputFactor: vi.fn().mockResolvedValue(1),
}));

// A small level and a large one, by layer path length.
const levelOfLength = (length: number) => [
	new Vector3(0, 0, 0),
	new Vector3(length / 2, 0, 0),
	new Vector3(length, 0, 0),
];
const points = [levelOfLength(200), levelOfLength(700)];

describe("planExtrusionPerLevel", () => {
	beforeEach(() => {
		vi.mocked(getUseOutputCorrection).mockResolvedValue(false);
		vi.mocked(getUseFlowLimit).mockResolvedValue(false);
	});

	test("leaves F and E alone with both options off", async () => {
		const plan = await planExtrusionPerLevel(points);
		expect(plan.eFactors).toEqual([1, 1]);
		expect(plan.flowLimitedLevels).toEqual([]);
	});

	test("output correction never changes F", async () => {
		const plain = await planExtrusionPerLevel(points);
		vi.mocked(getUseOutputCorrection).mockResolvedValue(true);
		const corrected = await planExtrusionPerLevel(points);
		expect(corrected.feedrates).toEqual(plain.feedrates);
	});

	test("flags and slows only the large level", async () => {
		const plain = await planExtrusionPerLevel(points);
		vi.mocked(getUseFlowLimit).mockResolvedValue(true);
		const plan = await planExtrusionPerLevel(points);
		expect(plan.flowLimitedLevels).toEqual([1]);
		expect(plan.feedrates[0]).toBe(plain.feedrates[0]);
		expect(plan.feedrates[1]).toBeLessThan(plain.feedrates[1]);
	});
});

test("formatLevelRanges groups consecutive levels, 1-based", () => {
	expect(formatLevelRanges([0, 1, 2, 5, 7, 8])).toBe("1-3, 6, 8-9");
	expect(formatLevelRanges([])).toBe("");
});

describe("describeExtrusionPlan", () => {
	const base = {
		feedrates: [] as number[],
		eFactors: [] as number[],
		correctOutput: true,
		limitFlow: false,
	};

	test("warns when layers are limited and slowing is off", () => {
		const { notes, warning } = describeExtrusionPlan({
			...base,
			flowLimitedLevels: [4, 5],
		});
		expect(notes).toEqual([
			';customInfo outputCorrection="on"',
			";flow limit: layers 5-6 need more than the extruder's measured output",
		]);
		expect(warning).toContain("2 layers (5-6)");
	});

	test("notes slowed layers without warning", () => {
		const { notes, warning } = describeExtrusionPlan({
			...base,
			limitFlow: true,
			flowLimitedLevels: [0],
		});
		expect(notes[1]).toContain("and were slowed");
		expect(warning).toBeNull();
	});
});
