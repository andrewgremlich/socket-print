import { db } from "./db";
import type {
	CupSize,
	DefaultKeyValueCollectionValues,
	FormValues,
} from "./types";

const formValue = async (name: keyof FormValues) =>
	(await db.formValues.where("name").equals(name).first())?.value;

export const getFormKeyValues = async () => {
	return await db.formValues.toArray();
};

export const setFormValues = async (
	settings: DefaultKeyValueCollectionValues,
) => {
	for (const [name, value] of Object.entries(settings)) {
		await db.formValues.where("name").equals(name).modify({ value });
	}
};

export const getIpAddress = async () =>
	((await formValue("ipAddress")) as string) ?? "";

export const getLockPosition = async () =>
	(await formValue("lockPosition")) as FormValues["lockPosition"];

export const getCupSize = async () => (await formValue("cupSize")) as CupSize;

export const getCupSizeHeight = async () => (await getCupSize()).height;

export const getNozzleSize = async () => Number(await formValue("nozzleSize"));

export const getLayerHeight = async () =>
	Number(await formValue("layerHeight"));

export const saveActiveMaterialProfile = async (
	activeMaterialProfile: string,
) => {
	return await db.formValues
		.where("name")
		.equals("activeMaterialProfile")
		.modify({ value: activeMaterialProfile });
};
