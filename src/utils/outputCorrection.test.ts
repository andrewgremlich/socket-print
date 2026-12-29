import { describe, expect, test } from "vitest";
import {
	type CalibrationPoint,
	gramsPerRevAtRpm,
	outputAtRpm,
	peakOutput,
	planLayer,
	solveScrewRpm,
} from "./outputCorrection";

// An extruder whose output rises with speed, the shape we hope the new
// heater gives: 6 g/min at 40 RPM up to 9 g/min at 90 RPM.
const RISING: CalibrationPoint[] = [
	{ rpm: 40, gramsPerRev: 0.15 },
	{ rpm: 50, gramsPerRev: 0.13 },
	{ rpm: 90, gramsPerRev: 0.1 },
];

describe("gramsPerRevAtRpm", () => {
	test("interpolates between measurements", () => {
		expect(gramsPerRevAtRpm(45)).toBeCloseTo(0.16);
	});

	test("holds the end values outside the measured range", () => {
		expect(gramsPerRevAtRpm(20)).toBe(0.19);
		expect(gramsPerRevAtRpm(120)).toBe(0.08);
	});
});

describe("peakOutput", () => {
	test("finds 7.6 g/min at 40 RPM in the current bench data", () => {
		const peak = peakOutput();
		expect(peak.rpm).toBeCloseTo(40);
		expect(peak.gramsPerMinute).toBeCloseTo(7.6);
	});
});

describe("solveScrewRpm", () => {
	test("returns the speed that delivers the target", () => {
		const rpm = solveScrewRpm(7, RISING);
		expect(outputAtRpm(rpm, RISING)).toBeCloseTo(7, 4);
	});

	test("returns null when no measured speed delivers the target", () => {
		expect(solveScrewRpm(20)).toBeNull();
	});

	test("reproduces the client's 0.68 factor at 40 RPM", () => {
		// 40 RPM nominal at the 50 RPM reference (0.13 g/rev) is 5.2 g/min.
		expect(solveScrewRpm(40 * 0.13) / 40).toBeCloseTo(0.68, 2);
	});
});

describe("planLayer", () => {
	// 0.027 revs/mm: F 1852 is 50 RPM nominal.
	const revsPerMm = 0.027;

	test("changes nothing with both options off", () => {
		expect(
			planLayer(1500, revsPerMm, { correctOutput: false, limitFlow: false }),
		).toEqual({ feedrate: 1500, eFactor: 1, flowLimited: false });
	});

	test("keeps F and raises E when the screw runs faster than reference", () => {
		const plan = planLayer(2500, revsPerMm, {
			correctOutput: true,
			limitFlow: false,
			calibration: RISING,
		});
		expect(plan.feedrate).toBe(2500);
		expect(plan.eFactor).toBeGreaterThan(1);
		expect(plan.flowLimited).toBe(false);
		// The planned screw speed delivers what the layer needs.
		const nominalRpm = 2500 * revsPerMm;
		expect(outputAtRpm(nominalRpm * plan.eFactor, RISING)).toBeCloseTo(
			nominalRpm * 0.13,
			3,
		);
	});

	test("factor is 1 at the reference speed", () => {
		const plan = planLayer(50 / revsPerMm, revsPerMm, {
			correctOutput: true,
			limitFlow: false,
			calibration: RISING,
		});
		expect(plan.eFactor).toBeCloseTo(1, 3);
	});

	test("flags layers over peak output and runs the screw at peak", () => {
		// 80 RPM nominal at 0.13 g/rev is 10.4 g/min, over the 7.6 peak.
		const plan = planLayer(2963, revsPerMm, {
			correctOutput: true,
			limitFlow: false,
		});
		expect(plan.flowLimited).toBe(true);
		expect(plan.feedrate).toBe(2963);
		expect(plan.feedrate * revsPerMm * plan.eFactor).toBeCloseTo(40, 0);
	});

	test("slows flagged layers to what the extruder can deliver", () => {
		const feedrate = 3000;
		const plan = planLayer(feedrate, revsPerMm, {
			correctOutput: false,
			limitFlow: true,
		});
		expect(plan.flowLimited).toBe(true);
		expect(plan.eFactor).toBe(1);
		// Needed grams per minute after slowing is within the 7.6 peak.
		expect(plan.feedrate * revsPerMm * 0.13).toBeLessThanOrEqual(7.6);
		expect(plan.feedrate).toBeLessThan(feedrate);
	});

	test("does not slow layers within the extruder's output", () => {
		const plan = planLayer(1500, revsPerMm, {
			correctOutput: false,
			limitFlow: true,
		});
		expect(plan).toEqual({ feedrate: 1500, eFactor: 1, flowLimited: false });
	});
});
