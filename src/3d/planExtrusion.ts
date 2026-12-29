import type { Vector3 } from "three";
import {
	getEPerRevolution,
	getLineWidthAdjustment,
	getUseFlowLimit,
	getUseOutputCorrection,
} from "@/db/appSettingsDbActions";
import { getLayerHeight, getNozzleSize } from "@/db/formValuesDbActions";
import {
	getActiveMaterialProfileDensity,
	getActiveMaterialProfileGramsPerRevolution,
	getActiveMaterialProfileOutputFactor,
} from "@/db/materialProfilesDbActions";
import { getExtrusionCalculation } from "@/utils/getExtrusionCalculation";
import { planLayer } from "@/utils/outputCorrection";
import { calculateFeedratePerLevel } from "./calculateDistancePerLevel";

export interface ExtrusionPlan {
	feedrates: number[]; // motion F per level
	eFactors: number[]; // E multiplier per level
	flowLimitedLevels: number[]; // 0-based levels over extruder output
	correctOutput: boolean;
	limitFlow: boolean;
}

/**
 * Per-level motion feedrates and E multipliers. With both experimental
 * settings off this is the plain feedrate calculation with E unchanged.
 */
export const planExtrusionPerLevel = async (
	points: Vector3[][],
): Promise<ExtrusionPlan> => {
	const [
		feedrates,
		correctOutput,
		limitFlow,
		layerHeight,
		nozzleSize,
		lineWidthAdjustment,
		gramsPerRevolution,
		density,
		ePerRevolution,
		outputFactor,
	] = await Promise.all([
		calculateFeedratePerLevel(points),
		getUseOutputCorrection(),
		getUseFlowLimit(),
		getLayerHeight(),
		getNozzleSize(),
		getLineWidthAdjustment(),
		getActiveMaterialProfileGramsPerRevolution(),
		getActiveMaterialProfileDensity(),
		getEPerRevolution(),
		getActiveMaterialProfileOutputFactor(),
	]);

	if (!correctOutput && !limitFlow) {
		return {
			feedrates,
			eFactors: feedrates.map(() => 1),
			flowLimitedLevels: [],
			correctOutput,
			limitFlow,
		};
	}

	// E per mm is the same for every level (fixed layer height and line
	// width), so screw revolutions per mm of travel is one number.
	const ePerMm = getExtrusionCalculation({
		distance: 1,
		layerHeight,
		lineWidth: nozzleSize * lineWidthAdjustment,
		gramsPerRevolution,
		density,
		ePerRevolution,
		outputFactor,
	});
	const revsPerMm = ePerMm / ePerRevolution;

	const plans = feedrates.map((feedrate) =>
		planLayer(feedrate, revsPerMm, { correctOutput, limitFlow }),
	);

	return {
		feedrates: plans.map((plan) => plan.feedrate),
		eFactors: plans.map((plan) => plan.eFactor),
		flowLimitedLevels: plans.flatMap((plan, i) =>
			plan.flowLimited ? [i] : [],
		),
		correctOutput,
		limitFlow,
	};
};

/**
 * G-code header comments for a plan, plus a warning for the operator when
 * layers will underextrude and slowing is off.
 */
export const describeExtrusionPlan = (
	plan: ExtrusionPlan,
): { notes: string[]; warning: string | null } => {
	const limited = plan.flowLimitedLevels;
	const ranges = formatLevelRanges(limited);
	const notes: string[] = [];

	if (plan.correctOutput) notes.push(';customInfo outputCorrection="on"');
	if (limited.length) {
		notes.push(
			`;flow limit: layers ${ranges} need more than the extruder's measured output${plan.limitFlow ? " and were slowed" : ""}`,
		);
	}

	const warning =
		limited.length && !plan.limitFlow
			? `${limited.length} layers (${ranges}) need more material per minute than the extruder's measured output and will likely underextrude. Turn on "Slow Layers Over Extruder Output" in Settings to lengthen them.`
			: null;

	return { notes, warning };
};

/** Groups 0-based levels into 1-based ranges, e.g. "12-40, 44". */
export const formatLevelRanges = (levels: number[]): string => {
	const ranges: string[] = [];
	let start: number | undefined;
	let previous: number | undefined;

	for (const level of [...levels, Number.NaN]) {
		if (previous !== undefined && level === previous + 1) {
			previous = level;
			continue;
		}
		if (start !== undefined) {
			ranges.push(
				start === previous ? `${start + 1}` : `${start + 1}-${previous + 1}`,
			);
		}
		start = level;
		previous = level;
	}

	return ranges.join(", ");
};
