import { round } from "mathjs";
import type { Vector3 } from "three";
import {
	getCircularSegments,
	getConstantSpeed,
	getSecondsPerLayer,
	getUseSecondsPerLayer,
} from "@/db/appSettingsDbActions";

const calculateDistancePerLevel = async (
	points: Vector3[][],
): Promise<number[]> => {
	const distances: number[] = [];
	const segments = await getCircularSegments();

	for (const level of points) {
		// Scale up to a full revolution when the level has fewer points.
		const fullRevolutionScale = (segments + 1) / level.length;
		let distance = 0;

		for (let i = 1; i < level.length; i++) {
			distance += level[i].distanceTo(level[i - 1]);
		}

		distances.push(distance * fullRevolutionScale);
	}

	return distances;
};

export const calculateFeedratePerLevel = async (points: Vector3[][]) => {
	const [distances, secondsPerLayer, useSecondsPerLayer, constantSpeed] =
		await Promise.all([
			calculateDistancePerLevel(points),
			getSecondsPerLayer(),
			getUseSecondsPerLayer(),
			getConstantSpeed(),
		]);

	// feedrate (mm/min) = layer length (mm) / seconds per layer * 60.
	// Output correction adjusts E, not F (see planExtrusionPerLevel).
	return distances.map((distance) =>
		useSecondsPerLayer
			? round((distance * 60) / secondsPerLayer)
			: constantSpeed,
	);
};
