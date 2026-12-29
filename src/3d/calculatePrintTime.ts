import { ceil, floor } from "mathjs";
import type { Vector3 } from "three";

/**
 * Sums each level's path length, plus the move from the previous level's end
 * to its start, divided by that level's feedrate (mm/min).
 */
export async function calculatePrintTime(
	levelsOfPoints: Vector3[][],
	feedratePerLevel: number[],
): Promise<string> {
	if (levelsOfPoints.length < 2) {
		return "0m 0s";
	}

	let totalMinutes = 0;

	for (let i = 0; i < levelsOfPoints.length; i++) {
		const level = levelsOfPoints[i];
		const previous = levelsOfPoints[i - 1];
		let distance = 0;

		for (let j = 1; j < level.length; j++) {
			distance += level[j].distanceTo(level[j - 1]);
		}

		if (previous?.length && level.length) {
			distance += level[0].distanceTo(previous[previous.length - 1]);
		}

		if (feedratePerLevel[i] === 0 || distance === 0) {
			console.warn("Layer", i, "has no feedrate or distance, skipping");
			continue;
		}

		totalMinutes += distance / feedratePerLevel[i];
	}

	const totalSeconds = ceil(totalMinutes * 60);
	return `${floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
}
