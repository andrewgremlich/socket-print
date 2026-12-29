/**
 * Extruder output (non-linearity) model.
 *
 * The screw delivers fewer grams per revolution as it turns faster, so the
 * E value the slicer computes from a fixed grams-per-revolution under-delivers
 * at high screw speeds. This module models that from bench measurements.
 *
 * Two uses:
 * - Output correction: keep the motion feedrate (F, and so seconds per layer)
 *   and scale E so the screw turns at the speed that actually delivers the
 *   grams per minute the layer needs.
 * - Flow limit: detect layers that need more grams per minute than the
 *   extruder can deliver at any measured speed, and optionally slow them.
 *
 * Note on F: in a print move (G1 X Y Z E F) F is the toolhead speed, not the
 * screw speed. Screw RPM = F * (E per mm of travel) / (E per revolution).
 * The calibration table is keyed by screw RPM for that reason.
 */

export interface CalibrationPoint {
	rpm: number; // screw speed
	gramsPerRev: number; // measured output at that speed
}

/**
 * Bench data from the client's extrusion test (E-only moves, 10 revolutions
 * per sample), taken before the barrel heater was replaced. Replace with
 * new measurements once the new heater is tuned and re-tested.
 *
 * TODO: make this table editable in Settings (stored in appSettings, with
 * this as the default) so new bench data can be entered without a release.
 * The functions below already take the table as a parameter.
 */
const CALIBRATION: CalibrationPoint[] = [
	{ rpm: 40, gramsPerRev: 0.19 },
	{ rpm: 50, gramsPerRev: 0.13 },
	{ rpm: 60, gramsPerRev: 0.11 },
	{ rpm: 70, gramsPerRev: 0.09 },
	{ rpm: 80, gramsPerRev: 0.09 },
	{ rpm: 90, gramsPerRev: 0.08 },
];

/**
 * Screw speed at which the material profile's grams per revolution is taken
 * to be accurate (the client's chosen "0" point, 50 RPM).
 */
const REFERENCE_RPM = 50;

const SCAN_STEP_RPM = 0.05;
const EPSILON = 1e-9;

const sorted = (calibration: CalibrationPoint[]) =>
	[...calibration].sort((a, b) => a.rpm - b.rpm);

/**
 * Grams per revolution at a screw speed. Linear between measurements; below
 * the slowest measurement it is held constant. Above the fastest it is also
 * held, but callers never plan a screw speed there (see solveScrewRpm).
 */
export const gramsPerRevAtRpm = (
	rpm: number,
	calibration: CalibrationPoint[] = CALIBRATION,
): number => {
	const points = sorted(calibration);
	const first = points[0];
	const last = points[points.length - 1];
	if (rpm <= first.rpm) return first.gramsPerRev;
	if (rpm >= last.rpm) return last.gramsPerRev;

	for (let i = 0; i < points.length - 1; i++) {
		const a = points[i];
		const b = points[i + 1];
		if (rpm >= a.rpm && rpm <= b.rpm) {
			const t = (rpm - a.rpm) / (b.rpm - a.rpm);
			return a.gramsPerRev + t * (b.gramsPerRev - a.gramsPerRev);
		}
	}
	throw new Error(`Unreachable: rpm=${rpm}`);
};

/** Grams per minute delivered at a screw speed. */
export const outputAtRpm = (
	rpm: number,
	calibration: CalibrationPoint[] = CALIBRATION,
): number => rpm * gramsPerRevAtRpm(rpm, calibration);

/** The most grams per minute the extruder delivers within the measured range. */
export const peakOutput = (
	calibration: CalibrationPoint[] = CALIBRATION,
): { rpm: number; gramsPerMinute: number } => {
	const points = sorted(calibration);
	const last = points[points.length - 1].rpm;
	let best = { rpm: points[0].rpm, gramsPerMinute: 0 };

	for (let rpm = points[0].rpm; rpm <= last + EPSILON; rpm += SCAN_STEP_RPM) {
		const gramsPerMinute = outputAtRpm(rpm, calibration);
		if (gramsPerMinute > best.gramsPerMinute + EPSILON) {
			best = { rpm, gramsPerMinute };
		}
	}
	return best;
};

/**
 * The slowest screw speed that delivers `gramsPerMinute`, or null when no
 * measured speed can. The slowest root is chosen because output is not
 * monotonic in the measured data; the slowest root moves smoothly as the
 * target changes, so layer-to-layer screw speed does not jump.
 */
export const solveScrewRpm = (
	gramsPerMinute: number,
	calibration: CalibrationPoint[] = CALIBRATION,
): number | null => {
	if (gramsPerMinute <= 0) return 0;

	const points = sorted(calibration);
	const first = points[0];
	const last = points[points.length - 1];

	// Below the slowest measurement grams/rev is constant, so output is linear.
	if (gramsPerMinute <= first.rpm * first.gramsPerRev + EPSILON) {
		return gramsPerMinute / first.gramsPerRev;
	}

	let previous = first.rpm;
	for (
		let rpm = first.rpm + SCAN_STEP_RPM;
		rpm <= last.rpm + EPSILON;
		rpm += SCAN_STEP_RPM
	) {
		if (outputAtRpm(rpm, calibration) >= gramsPerMinute) {
			// Bisect within the step for a precise crossing.
			let lo = previous;
			let hi = rpm;
			for (let i = 0; i < 30; i++) {
				const mid = (lo + hi) / 2;
				if (outputAtRpm(mid, calibration) >= gramsPerMinute) hi = mid;
				else lo = mid;
			}
			return hi;
		}
		previous = rpm;
	}
	return null;
};

export interface LayerPlan {
	feedrate: number; // motion F for the layer
	eFactor: number; // multiplier on the nominal E values
	flowLimited: boolean; // layer needs more than the extruder can deliver
}

export interface PlanOptions {
	correctOutput: boolean;
	limitFlow: boolean;
	calibration?: CalibrationPoint[];
}

/**
 * Plans one layer.
 *
 * @param feedrate the motion F computed for the layer (seconds per layer or
 *   constant speed)
 * @param revsPerMm nominal screw revolutions per mm of travel, from the E
 *   calculation (E per mm / E per revolution)
 */
export const planLayer = (
	feedrate: number,
	revsPerMm: number,
	{ correctOutput, limitFlow, calibration = CALIBRATION }: PlanOptions,
): LayerPlan => {
	if (feedrate <= 0 || revsPerMm <= 0) {
		return { feedrate, eFactor: 1, flowLimited: false };
	}

	// The profile's grams/rev is taken as accurate at the reference speed, so
	// the slicer intends this many grams per minute (in calibration units).
	const referenceGramsPerRev = gramsPerRevAtRpm(REFERENCE_RPM, calibration);
	const targetFor = (f: number) => f * revsPerMm * referenceGramsPerRev;

	const peak = peakOutput(calibration);
	const flowLimited = targetFor(feedrate) > peak.gramsPerMinute + EPSILON;

	let plannedFeedrate = feedrate;
	if (flowLimited && limitFlow) {
		// Floor so the slowed layer never asks for more than the peak.
		plannedFeedrate = Math.floor(
			(feedrate * peak.gramsPerMinute) / targetFor(feedrate),
		);
	}

	if (!correctOutput) {
		return { feedrate: plannedFeedrate, eFactor: 1, flowLimited };
	}

	const nominalRpm = plannedFeedrate * revsPerMm;
	// No speed reaches the target: run at the speed of peak output, the
	// closest the extruder can get.
	const rpm =
		solveScrewRpm(targetFor(plannedFeedrate), calibration) ?? peak.rpm;

	return { feedrate: plannedFeedrate, eFactor: rpm / nominalRpm, flowLimited };
};
