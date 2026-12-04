import { Dexie } from "dexie";
import type { Entities } from "./types";

export const db = new Dexie("ProvelPrintDatabase") as Dexie & Entities;

db.version(22).stores({
	formValues: "++id, name, value",
	appSettings: "++id, name, value",
	materialProfiles:
		"++id, name, nozzleTemp, cupTemp, shrinkFactor, outputFactor, secondsPerLayer",
	savedFiles: "++id, name, file, type",
});

// v23: drop the misleading secondsPerLayer index — that field is not part of
// MaterialProfile. Schema is otherwise unchanged.
db.version(23).stores({
	materialProfiles:
		"++id, name, nozzleTemp, cupTemp, shrinkFactor, outputFactor",
});

// v24: only 3 mm and 5 mm nozzles are supported. Reset any other stored
// nozzle size (4, 6, or 7 mm from earlier versions) to the 5 mm default.
db.version(24)
	.stores({})
	.upgrade((tx) =>
		tx
			.table("formValues")
			.where("name")
			.equals("nozzleSize")
			.modify((record) => {
				if (![3, 5].includes(Number(record.value))) {
					record.value = 5;
				}
			}),
	);

export const deleteDb = async () => {
	db.close();
	await Dexie.delete("ProvelPrintDatabase");
};
